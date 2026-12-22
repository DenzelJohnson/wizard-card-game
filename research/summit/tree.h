// Candidate 7. Online planning in an abstract information tree. The rollout
// hand is used by the simulator, never by the function that keys the tree.
struct EdgeValue {
  int visits;
  double total, squares;
  void observe(double d) {
    visits++;
    total += d;
    squares += d * d;
  }
  double estimate(double prior, int strength) const {
    if (!visits)
      return prior;
    double avg = total / visits;
    double noise = sqrt(max(0., squares / visits - avg * avg) / visits);
    return (total + strength * prior - 0.46 * noise * visits) /
           (visits + strength);
  }
};
struct Node {
  Bits id;
  int stamp;
  EdgeValue delta[7];
};
static Node forest[16384];
static int searchNumber;
Node &lookup(Bits id) {
  U index = U((id * 11400714819323198485ull) >> 50);
  while (forest[index].stamp == searchNumber && forest[index].id != id)
    index = (index + 1) & 16383;
  Node &n = forest[index];
  if (n.stamp != searchNumber) {
    n = {};
    n.id = id;
    n.stamp = searchNumber;
  }
  return n;
}
// Masks index the current player's fixed original cards. A slot always
// refers to the same card in every world sharing this node.
struct PublicDecision {
  Bits general, detailed;
  void read(const Hand &own, const Hand &left, const Public &p,
            const Actions &a, int me, int top) {
    int held = 0, allowed = 0, winning = 0;
    int j = 0;
    for (int i = 0; i < own.n; i++) {
      if (j < left.n && own.c[i] == left.c[j]) {
        held |= 1 << i;
        j++;
      }
      for (int k = 0; k < a.n; k++)
        if (a.m[k] == own.c[i]) {
          allowed |= 1 << i;
          if (p.beats(own.c[i]))
            winning |= 1 << i;
        }
    }
    int need = p.bids[me] - p.won[me];
    general = held | (allowed << 7) | (winning << 14) | (top << 21) |
              ((need + 7) << 24) | (p.pos << 28);
    detailed = general | (1ull << 30) | (Bits(p.led + 1) << 31);
    int k = 34;
    for (int other = 0; other < 4; other++)
      if (other != me) {
        int d = p.bids[other] - p.won[other];
        detailed |= Bits(min(2, max(-1, d)) + 1) << k;
        k += 2;
      }
    if (p.pos)
      detailed |= Bits(p.taker) << 40;
    detailed |=
        Bits(p.top == W ? 2 : p.top >= 0 && p.top < J && suit(p.top) == p.t)
        << 42;
  }
};

// Only earlier worlds may affect the choice on this visit. After backing up
// a full continuation, compare the other card on this very same world and
// update the response for later simulations. The root never sees an
// after-the-fact best of several lines on a private deal.
double planNext(Public p, World w, const Hand &own, const Objective &goal,
                int depth, Objective::Metrics *metrics) {
  const int me = goal.me;
  while (p.played < p.size && p.seat() != me) {
    int s = p.seat(), c = act(p, w, s);
    w.hands[s].remove(c);
    p.step(c);
  }
  // Report only the selected continuation. The comparison rollouts below
  // update tree estimates but must never replace the observed outcome.
  if (p.played == p.size)
    return goal.payoff(p, metrics);
  auto &h = w.hands[me];
  Actions a;
  a.legal(h, p);
  if (a.n == 1) {
    if (h.n < 3)
      return roll(p, w, goal, a.m[0], false, metrics);
    h.remove(a.m[0]);
    p.step(a.m[0]);
    return planNext(p, w, own, goal, depth, metrics);
  }
  ownPlay.score(a, h, p, me, false);
  const int guide = a.best();
  if (depth >= 3)
    return roll(p, w, goal, a.m[guide], false, metrics);
  PublicDecision info;
  info.read(own, h, p, a, me, guide);
  Node &coarse = lookup(info.general), &fine = lookup(info.detailed);
  int selected = guide, second = guide == 0 ? 1 : 0;
  double high = 0;
  for (int k = 0; k < a.n; k++)
    if (k != guide) {
      if (a.v[k] > a.v[second])
        second = k;
      double gap = a.v[guide] - a.v[k];
      double prior = -min(9., .75 + 2.8 * gap);
      double estimate = coarse.delta[k].estimate(prior, 12);
      estimate = fine.delta[k].estimate(estimate, 10);
      if (estimate > high) {
        selected = k;
        high = estimate;
      }
    }
  World path = w;
  Public next = p;
  next.step(a.m[selected]);
  path.hands[me].remove(a.m[selected]);
  double earned = planNext(next, path, own, goal, depth + 1, metrics);
  if (h.n <= 3 || a.v[guide] - a.v[second] < 1.7 || selected != guide ||
      p.round == 13) {
    double base =
        selected == guide ? earned : roll(p, w, goal, a.m[guide], false);
    for (int k = 0; k < a.n; k++) {
      if (k == guide || (h.n > 3 && k != selected && k != second))
        continue;
      double alt = selected == k ? earned : roll(p, w, goal, a.m[k], false);
      coarse.delta[k].observe(alt - base);
      fine.delta[k].observe(alt - base);
    }
  }
  return earned;
}

double treeValue(Public p, World w, const Hand &own, int action, bool bid,
                 const Objective &obj, Objective::Metrics *metrics = nullptr) {
  if (bid) {
    for (int s = 0; s < 4; s++)
      p.bids[s] = w.bids[s];
    p.bids[obj.me] = action;
  } else {
    w.hands[obj.me].remove(action);
    p.step(action);
  }
  return planNext(p, w, own, obj, 0, metrics);
}

// Candidate 4. Reuse the frozen card simulator, public trace, sampler and
// neutral priors. The only exported decision is the new planner below.
#define choose previous_choice
#include "../ascent/engine.cpp"
#undef choose

// Estimate the benefit of departing from the rollout policy on the NEXT
// decision, conditioned on what will be visible at that time. Learn the
// choice on one half of the simulated worlds, score it on the other half.
// There is never a separate best reply picked with each hidden deal in view.
struct Fold {
  int n;
  double delta, squares;
  void add(double d) {
    n++;
    delta += d;
    squares += d * d;
  }
  double test(const Fold &other) const {
    if (n < 5 || !other.n || delta <= 0)
      return 0;
    double mean = delta / n;
    double variance = max(0., squares / n - mean * mean);
    if (mean < .55 * sqrt(variance / n))
      return 0;
    return other.delta * (n / (n + 6.));
  }
};
struct Bucket {
  int stamp;
  U key;
  Fold halves[2];
};
static Bucket table[8192];
static int touched[B];
struct Plan {
  int stamp, used;
  void start(int id) {
    stamp = id;
    used = 0;
  }
  void add(U key, int fold, double difference) {
    U i = (key * 2654435761u) >> 19;
    while (table[i].stamp == stamp && table[i].key != key)
      i = (i + 1) & 8191;
    auto &slot = table[i];
    if (slot.stamp != stamp) {
      slot = {};
      slot.stamp = stamp;
      slot.key = key;
      touched[used++] = i;
    }
    slot.halves[fold].add(difference);
  }
  double value() const {
    double gain = 0;
    for (int i = 0; i < used; i++) {
      const auto &f = table[touched[i]].halves;
      gain += f[0].test(f[1]) + f[1].test(f[0]);
    }
    return gain;
  }
};
static World worlds[B];
static int generation;
// Only the visible card ranks, suits, position, trick target and bids
// determine the public situation in which changing our next action pays.
U situation(const Public &p, int me, int first, int second) {
  int need = max(0, p.bids[me] - p.won[me]);
  int balance = p.played - p.size;
  for (int s = 0; s < 4; s++)
    balance += p.bids[s] - p.won[s];
  U key = first * 54 + second;
  key = key * 8 + need;
  key = key * 3 + ((balance > 0) - (balance < 0) + 1);
  key = key * 4 + p.pos;
  key = key * 6 + (p.led + 1);
  key = key * 4 + (p.top == W                ? 3
                   : p.top < 0 || p.top == J ? 0
                   : suit(p.top) == p.t      ? 2
                                             : 1);
  return key * 4 + 2 * p.beats(first) + p.beats(second);
}
int act(const Public &p, World &w, int s) {
  Hand &h = w.hands[s];
  if (h.n == 1)
    return h.c[0];
  Actions a;
  a.legal(h, p);
  if (a.n == 1)
    return a.m[0];
  if (RNG{w.salt[s] ^ U(p.played + 1) * 0x9e3779b9u}.unit() < w.explore[s]) {
    RNG r{w.salt[s] + U(p.played) * 0x85ebca6bu};
    return a.m[r.below(a.n)];
  }
  int style = w.styles[s];
  if (style != neural && style != learned)
    return simple(a, p, s, style);
  (style == neural ? actor : self).score(a, h, p, s, false);
  return a.m[a.best()];
}

double evaluate(Public p, World w, const Objective &obj, int action,
                bool bidding, Plan &plan, int fold) {
  int me = obj.me;
  if (bidding) {
    for (int s = 0; s < 4; s++)
      p.bids[s] = w.bids[s];
    p.bids[me] = action;
  } else {
    w.hands[me].remove(action);
    p.step(action);
  }
  while (p.played < p.size && p.seat() != me) {
    int s = p.seat(), c = act(p, w, s);
    w.hands[s].remove(c);
    p.step(c);
  }
  if (p.played == p.size)
    return obj.payoff(p);
  Actions legal;
  Hand &h = w.hands[me];
  legal.legal(h, p);
  if (legal.n == 1)
    return roll(p, w, obj, legal.m[0], false);
  self.score(legal, h, p, me, false);
  int top = legal.best(), next = top == 0 ? 1 : 0;
  for (int i = 0; i < legal.n; i++)
    if (i != top && legal.v[i] > legal.v[next])
      next = i;
  int first = legal.m[top], second = legal.m[next];
  double v = roll(p, w, obj, first, false);
  if (h.n <= 3 || legal.v[top] - legal.v[next] < 2.25 || p.round == 13) {
    double alternative = roll(p, w, obj, second, false);
    plan.add(situation(p, me, first, second), fold, alternative - v);
  }
  return v;
}

// Estimate future score spread from the sizes of the hands still to come.
// Reduce the influence of previous misses when very little has been shown.
void calibrate(Objective &obj, const Public &p, Profile *players) {
  if (p.round == 13)
    return;
  int remaining = 13 - p.round;
  double variance = 0;
  for (int r = p.round + 1; r <= 13; r++) {
    int cards = 1 + __builtin_abs(7 - r);
    variance += 76 + 36 * cards;
  }
  obj.scale = sqrt(variance);
  double denom = 0;
  for (int s = 0; s < 4; s++) {
    const auto &pr = players[s];
    double deviation = (pr.off - .16 * pr.turns) / (pr.turns + 4.);
    double unusual =
        (pr.disagree - .15 * pr.opportunities) / (pr.opportunities + 8.);
    double weight = (pr.turns + 1.) / (pr.turns + 4.);
    double loss =
        .58 * pr.deficit() + weight * max(-2., 18 * deviation + 11 * unusual);
    obj.adjusted[s] =
        p.scores[s] - (s == obj.me ? 0 : remaining * min(15., max(-1., loss)));
    denom += fast_exp((obj.adjusted[s] - p.scores[obj.me]) / obj.scale);
  }
  double win = 1 / denom;
  obj.factor = obj.scale / max(.012, win * (1 - win));
}
#ifdef TREE
#include "tree.h"
#endif
#ifdef CONTRACT
#include "contract.h"
#elif defined(INFERENCE)
#include "inference.h"
#endif
extern "C" int choose() {
#if defined(CONTRACT) || defined(INFERENCE)
#ifdef INFERENCE
  Belief preferences[4];
#else
  Preferences preferences[4];
#endif
  for (auto &model : preferences)
    model.reset();
#endif
  // Discard all previous scratch state, even on repeated calls in one game.
  for (auto &v : table)
    v.stamp = 0;
  generation = 0;
  bool bid = io[0] == 0;
  int me = io[1], base = io[3];
  RNG rand{U(io[2]) ? U(io[2]) : 1};
  Profile seats[4];
  for (auto &r : seats)
    r.reset();
  for (int i = 1; i <= io[4]; i++) {
    trace.parse(io + 8 + 52 * i);
    for (int s = 0; s < 4; s++)
      if (s != me) {
        seats[s].observe(trace, s);
#if defined(CONTRACT) || defined(INFERENCE)
        preferences[s].update(trace, s);
#endif
      }
  }
  for (auto &r : seats)
    r.fit();
  const int *in = io + 8;
  trace.parse(in);
  const Public &p = trace.now;
  Hand own{};
  for (int i = 0; i < in[42]; i++)
    own.add(in[43 + i]);
  if (!bid && p.seat() != me)
    __builtin_trap();
  Actions actions;
  if (!bid)
    actions.legal(own, p);
  (bid ? ownBid : ownPlay).score(actions, own, p, me, bid);
  int fav = actions.best();
  Objective obj;
  obj.init(p, me, seats);
#ifndef TREE
  calibrate(obj, p, seats);
#endif
#ifdef CONTRACT
  Values estimates;
  if (bid)
    estimates.read(p, own, me);
  if (p.round < 13) {
    // Account for persistent costly choices, while shrinking the adjustment
    // toward zero on very short histories.
    double denom = 0;
    for (int s = 0; s < 4; s++) {
      auto &pr = preferences[s];
      if (s != me) {
        double deviation =
            (pr.excess - 2.5 * pr.observations) / (6 + pr.observations);
        obj.adjusted[s] -= (13 - p.round) * max(-1.5, min(5., deviation));
      }
      denom += fast_exp((obj.adjusted[s] - obj.adjusted[me]) / obj.scale);
    }
    double win = 1 / denom;
    obj.factor = obj.scale / max(.012, win * (1 - win));
  }
#endif
  Deck deck;
  deck.fill(trace, own);
#ifdef TREE
  int count = min(B, base * (bid ? 8 : 7) * (p.round == 13 ? 2 : 1));
#else
  int count = min(B, base * (bid ? 12 : 10) * (p.round == 13 ? 2 : 1));
#endif
  int a = (me + 1) & 3, b = (me + 2) & 3, c = (me + 3) & 3;
  if (!bid)
    for (int s = 0; s < 4; s++)
      if (s != me)
        deck.prepare(trace, seats[s], s, rand, min(B, 3 * count));
#if defined(CONTRACT) || defined(INFERENCE)
  if (!bid)
    for (int s = 0; s < 4; s++)
      if (s != me)
        preferences[s].condition(trace, seats[s], s);
#endif
  double sums[8] = {};
  int done = 0;
  for (int i = 0; i < count; i++) {
    World w{};
    w.hands[me] = own;
    if (bid) {
      // All opponent bids are generated before evaluating any of our bids.
      int remaining = deck.size;
      for (int s = 0; s < 4; s++)
        if (s != me) {
          Hand &h = w.hands[s];
          for (int j = 0; j < p.size; j++) {
            int k = rand.below(remaining), v = deck.cards[k];
            h.add(v);
            deck.cards[k] = deck.cards[--remaining];
            deck.cards[remaining] = v;
          }
          if (p.up == W && s == (p.opening + 3) % 4 && !h.has(p.t) &&
              rand.unit() > .28) {
            remaining = -1;
            break;
          }
#if defined(CONTRACT) || defined(INFERENCE)
          w.bids[s] = preferences[s].bid(p, h, s, seats[s], rand);
#else
          w.bids[s] = seats[s].bid(forecast(p, h, s), p.size, rand);
#endif
        }
      if (remaining < 0) {
        --i;
        continue;
      }
    } else {
      bool found = false;
      for (int tries = 0; tries < 1024; tries++) {
        auto &x = banks[a].sample(rand);
        auto &y = banks[b].sample(rand);
        if (x.used & y.used)
          continue;
        auto &z = banks[c].sample(rand);
        if ((x.used | y.used) & z.used)
          continue;
        w.styles[a] = x.post.draw(rand);
        w.styles[b] = y.post.draw(rand);
        w.styles[c] = z.post.draw(rand);
        w.hands[a] = x.h;
        w.hands[b] = y.h;
        w.hands[c] = z.h;
        found = true;
        break;
      }
      if (!found)
        break;
    }
    for (int s = 0; s < 4; s++)
      if (s != me) {
        if (bid)
          w.styles[s] = seats[s].mix.draw(rand);
        w.explore[s] = max(.015, seats[s].noise - .34);
        w.salt[s] = rand.next();
      }
    worlds[done++] = w;
  }
#ifdef TREE
#ifdef MOVE_ANALYSIS
  SearchReport report;
  // This planner visits all deals for one action before the next action.
  // Match each alternative to the same deals when estimating uncertainty.
  static double values[8][B];
#endif
  for (auto &node : forest)
    node.stamp = 0;
  for (int k = 0; k < actions.n; k++) {
    searchNumber = k + 1;
    for (int i = 0; i < done; i++) {
#ifdef MOVE_ANALYSIS
      Objective::Metrics metrics;
      values[k][i] = treeValue(p, worlds[i], own, actions.m[k], bid, obj, &metrics);
      sums[k] += values[k][i];
      report.observe(k, metrics);
      for (int j = 0; j < k; j++)
        report.compare(k, j, values[k][i] - values[j][i]);
#else
      sums[k] += treeValue(p, worlds[i], own, actions.m[k], bid, obj);
#endif
    }
  }
#else
  // Use identical worlds for every root action. Limit the effect of noisy
  // alternatives with independent, out-of-sample estimates of future gain.
  for (int k = 0; k < actions.n; k++) {

    Plan plan;
    plan.start(++generation);
    for (int i = 0; i < done; i++)
      sums[k] += evaluate(p, worlds[i], obj, actions.m[k], bid, plan, i % 2);
    sums[k] += .9 * plan.value();
  }
#endif
  double high = -1e20;
  int best = fav;
  if (done)
    for (int i = 0; i < actions.n; i++) {
      double bonus = p.round == 13 ? 0 : bid ? 1.1 : .45;
      double value =
          sums[i] / done +
          bonus *
              (fast_exp((actions.v[i] - actions.v[fav]) / (bid ? 6. : 1.)) - 1);
#ifdef CONTRACT
      // The empirical bid prior fades away as the remaining game shortens.
      // On hand 13 only simulated relative finish matters.
      if (bid && p.round < 13) {
        double influence = .28 * min(1., (13 - p.round) / 4.);
        value += influence * (estimates.value[i] + 5 * estimates.p[i]);
      }
#endif
#ifdef MOVE_ANALYSIS
      analysisRows[i][1] = value;
#endif
      if (value > high || (value == high && i == fav)) {
        high = value;
        best = i;
      }
    }
#ifdef MOVE_ANALYSIS
  report.finish(actions, sums, done, best);
#endif
  valueOfBid = high;
  return actions.m[best];
}

// Candidate 6. Train an action preference model from the current score
// sheet. Every parameter starts from the same prior at each fresh decision.
#define choose old_search
#include "../ascent/engine.cpp"
#undef choose
struct Features {
  double x[10];
  void build(const Public &p, const Hand &h, int c, int seat, bool base,
             bool own) {
    int need = p.bids[seat] - p.won[seat];
    bool win = p.beats(c), lead = !p.pos;
    double rank = power(c, p.t) / 30.;
    x[0] = base;
    x[1] = own;
    x[2] = win && !lead;
    x[3] = rank;
    x[4] = win ? rank : 0;
    x[5] = c == W;
    x[6] = c == J;
    x[7] = c < J && suit(c) == p.t;
    x[8] = (need >= h.n || need <= 0) && win;
    x[9] = (p.pos == 3 && win);
  }
};

struct Reader {
  double coef[4][10], surprise, opportunities, errors, bidGap, observed;
  void reset() {
    *this = {};
    // Regularization toward general policies learned in self-play.
    for (auto &row : coef) {
      row[0] = 1.2;
      row[1] = 1.05;
    }
  }
  // Observer's estimate of a distribution over legal actions. No other
  // player's private cards or identity enter these features.
  double predict(const Public &p, const Hand &h, Actions &a, int observedCard,
                 bool update) {
    const int s = p.seat(), need = p.bids[s] - p.won[s];
    int context = 2 * (need > 0) + (!p.pos);
    double *w = coef[context];
    actor.score(a, h, p, s, false);
    int base = a.best();
    self.score(a, h, p, s, false);
    int own = a.best();
    Features f[8];
    double scores[8], peak = -1e30;
    int truth = -1;
    for (int i = 0; i < a.n; i++) {
      f[i].build(p, h, a.m[i], s, base == i, own == i);
      double z = 0;
      for (int j = 0; j < 10; j++)
        z += f[i].x[j] * w[j];
      scores[i] = z;
      peak = max(peak, z);
      if (a.m[i] == observedCard)
        truth = i;
    }
    double total = 0;
    for (int i = 0; i < a.n; i++)
      total += scores[i] = fast_exp(scores[i] - peak);
    for (int i = 0; i < a.n; i++)
      a.v[i] = scores[i] / total;
    if (observedCard < 0)
      return 1;
    if (truth < 0)
      return 0;
    if (update) {
      const double lr = .48;
      for (int j = 0; j < 10; j++) {
        double grad = f[truth].x[j];
        for (int i = 0; i < a.n; i++)
          grad -= a.v[i] * f[i].x[j];
        w[j] += lr * grad;
      }
      opportunities++;
      surprise += truth != base && truth != own;
    }
    return .12 / a.n + .88 * a.v[truth];
  }
  void learn(const Trace &r, int s) {
    Hand h = r.initial(s, {});
    int bid = r.start.bids[s];
    bidGap += min(2, __builtin_abs(bid - forecast(r.start, h, s)));
    errors += min(2, __builtin_abs(bid - r.now.won[s]));
    observed++;
    for (int i = 0; i < r.shown[s].n; i++) {
      auto &p = r.before[r.indices[s][i]];
      Actions a;
      a.legal(h, p);
      int card = r.shown[s].c[i];
      if (a.n > 1)
        predict(p, h, a, card, true);
      h.remove(card);
    }
  }
  double weakness() const {
    // Use errors and evidence from choices, with shrinkage. A few lucky or
    // unlucky deals alone should not establish a strong or weak rival.
    double loss = (errors - .38 * observed) / (6 + observed);
    double bids = (bidGap - .16 * observed) / (5 + observed);
    double play = (surprise - .15 * opportunities) / (9 + opportunities);
    return min(16., max(-2., 14 * loss + 14 * bids + 22 * play));
  }
  void reweight(const Trace &r, int s, const Profile &pr) {
    Bank &bank = banks[s];
    double previous = 0;
    bank.total = 0;
    for (int i = 0; i < bank.count; i++) {
      Proposal &row = bank.rows[i];
      Hand h = r.initial(s, row.h);
      double mass = row.cdf - previous;
      previous = row.cdf;
      double trainedLikelihood = 1, originalLikelihood = 1;
      Posterior original = pr.mix;
      for (int j = 0; j < r.shown[s].n; j++) {
        auto &p = r.before[r.indices[s][j]];
        int card = r.shown[s].c[j];
        Actions a;
        a.legal(h, p);
        if (a.n > 1) {
          originalLikelihood *= original.update(a, p, h, s, card, pr.noise);
          trainedLikelihood *= predict(p, h, a, card, false);
        }
        h.remove(card);
      }
      // Retain uncertainty about departures from the learned style.
      bank.total += mass * (.22 + .78 * trainedLikelihood / originalLikelihood);
      row.cdf = bank.total;
    }
  }
};
static Reader seatsModel[4];

struct Finish {
  int me, round;
  double scores[4], sd[4], scale, baseline;
  // Approximate the probability we beat all three with a common random
  // future score for our seat. A shared draw preserves correlation.
  static double cdf(double x) {
    if (x > 6)
      return 1;
    if (x < -6)
      return 0;
    return 1. / (1. + fast_exp(-1.5976 * x - .070565992 * x * x * x));
  }
  double share(const double *t) const {
    static const double nodes[5] = {0, 1.35562618, -1.35562618, 2.85697001,
                                    -2.85697001};
    static const double weights[5] = {.53333333, .22207592, .22207592,
                                      .01125741, .01125741};
    double total = 0;
    for (int i = 0; i < 5; i++) {
      double future = t[me] + sd[me] * nodes[i], prob = weights[i];
      for (int s = 0; s < 4; s++)
        if (s != me)
          prob *= cdf((future - t[s]) / sd[s]);
      total += prob;
    }
    return total;
  }
  void setup(const Public &p, int player) {
    me = player;
    round = p.round;
    double variance = 0;
    for (int i = round + 1; i <= 13; i++)
      variance += 162 + 62 * (1 + __builtin_abs(7 - i));
    for (int s = 0; s < 4; s++) {
      const double loss = s == me ? 0 : seatsModel[s].weakness();
      scores[s] = p.scores[s] - (13 - round) * loss;
      sd[s] = sqrt(max(1., variance)) * (1 + .008 * loss);
    }
    baseline = share(scores);
    scale = .66 * sd[me] / max(.024, baseline * (1 - baseline));
  }
  double value(const Public &p) const {
    double t[4], high = -1e12, mean = 0;
    for (int i = 0; i < 4; i++) {
      t[i] = scores[i] + points(p.bids[i], p.won[i]);
      if (i != me) {
        high = max(high, t[i]);
        mean += t[i] / 3;
      }
    }
    double margin = t[me] - .80 * high - .20 * mean;
    if (round == 13) {
      int ties = 1;
      for (int s = 0; s < 4; s++)
        if (s != me && t[s] == t[me])
          ties++;
      return (t[me] >= high ? 100. / ties : 0) + margin * .00001;
    }
    return (share(t) - baseline) * scale + .14 * margin;
  }
};

int counterMove(const Public &p, const Hand &h, int me, U salt) {
  if (h.n == 1)
    return h.c[0];
  Actions a;
  a.legal(h, p);
  if (a.n == 1)
    return a.m[0];
  int s = p.seat();
  if (s == me) {
    self.score(a, h, p, s, false);
    return a.m[a.best()];
  }
  auto &profile = seatsModel[s];
  RNG r{salt ^ (U(p.played + 1) * 0x9e3779b9u)};
  profile.predict(p, h, a, -1, false);
  if (r.unit() >
      .29 + .38 * (profile.surprise + 1) / (profile.opportunities + 6))
    return a.m[a.best()];
  double u = r.unit();
  for (int i = 0; i < a.n; i++)
    if ((u -= a.v[i]) <= 0)
      return a.m[i];
  return a.m[a.n - 1];
}
double respond(Public p, World w, int move, bool bidding,
               const Finish &objective) {
  int me = objective.me;
  if (bidding) {
    for (int i = 0; i < 4; i++)
      p.bids[i] = w.bids[i];
    p.bids[me] = move;
  } else {
    w.hands[me].remove(move);
    p.step(move);
  }
  while (p.played < p.size) {
    int s = p.seat();
    int card = counterMove(p, w.hands[s], me, w.salt[s]);
    w.hands[s].remove(card);
    p.step(card);
  }
  return objective.value(p);
}
extern "C" int choose() {
  bool bid = io[0] == 0;
  int me = io[1], base = io[3];
  RNG rand{U(io[2]) ? U(io[2]) : 1};
  Profile seats[4];
  for (auto &model : seatsModel)
    model.reset();
  for (auto &r : seats)
    r.reset();
  for (int i = 1; i <= io[4]; i++) {
    trace.parse(io + 8 + 52 * i);
    for (int s = 0; s < 4; s++)
      if (s != me) {
        seats[s].observe(trace, s);
        seatsModel[s].learn(trace, s);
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
  (bid ? bidder : self).score(actions, own, p, me, bid);
  int fav = actions.best();
  Finish obj;
  obj.setup(p, me);
  Deck deck;
  deck.fill(trace, own);
  int count = min(B, base * (bid ? 9 : 7) * (p.round == 13 ? 2 : 1));
  int a = (me + 1) & 3, b = (me + 2) & 3, c = (me + 3) & 3;
  if (!bid)
    for (int s = 0; s < 4; s++)
      if (s != me)
        deck.prepare(trace, seats[s], s, rand, min(B, 3 * count));
  if (!bid && p.played + p.pos)
    for (int s = 0; s < 4; s++)
      if (s != me && trace.shown[s].n)
        seatsModel[s].reweight(trace, s, seats[s]);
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
          w.bids[s] = seats[s].bid(forecast(p, h, s), p.size, rand);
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
      w.salt[s] = rand.next();
    for (int k = 0; k < actions.n; k++)
      sums[k] += respond(p, w, actions.m[k], bid, obj);
    done++;
  }
  double high = -1e20;
  int best = fav;
  if (done)
    for (int i = 0; i < actions.n; i++) {
      double bonus = p.round == 13 ? 0 : bid ? 1.1 : .45;
      double value =
          sums[i] / done +
          bonus *
              (fast_exp((actions.v[i] - actions.v[fav]) / (bid ? 6. : 1.)) - 1);
      if (value > high || (value == high && i == fav)) {
        high = value;
        best = i;
      }
    }
  valueOfBid = high;
  return actions.m[best];
}

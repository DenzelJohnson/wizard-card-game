// Candidate 5. A shared representation has two readouts, contract hit logit
// and score in tens of points. All bidding features precede the reveal.
static float trained[2144];
static Network hit, reward;
extern "C" float *parameters() { return trained; }
extern "C" void fitHeads() {
  hit.load(trained);
  reward = hit;
  for (int i = 0; i < 32; i++)
    reward.out[i / 4][i % 4] = trained[2112 + i];
}
struct Values {
  int n;
  double p[8], value[8];
  void read(const Public &start, const Hand &hand, int seat) {
    Actions a, b;
    hit.score(a, hand, start, seat, true);
    reward.score(b, hand, start, seat, true);
    n = a.n;
    for (int i = 0; i < n; i++) {
      p[i] = 1. / (1. + fast_exp(-a.v[i]));
      value[i] = 10 * b.v[i];
    }
  }
};

// Four possible risk preferences, not player identities. The evidence for
// each comes exclusively from this game's already completed hands.
struct Preferences {
  double mass[4], excess, observations;
  void reset() {
    *this = {};
    mass[0] = .50;
    mass[1] = .2;
    mass[2] = .15;
    mass[3] = .15;
  }
  void distribution(const Values &v, int type, double *out) const {
    double hi = -1e8;
    for (int b = 0; b < v.n; b++) {
      double x = v.value[b];
      if (type == 1)
        x = 40 * v.p[b];
      if (type == 2)
        x += 8 * b;
      if (type == 3)
        x -= 8 * b;
      out[b] = x;
      hi = max(hi, x);
    }
    double z = 0;
    for (int b = 0; b < v.n; b++)
      z += out[b] = fast_exp((out[b] - hi) / 3.5);
    for (int b = 0; b < v.n; b++)
      out[b] = .94 * out[b] / z + .06 / v.n;
  }
  void update(const Trace &r, int s) {
    int b = r.start.bids[s];
    if (r.start.size == 1)
      return;
    Values v;
    v.read(r.start, r.initial(s, {}), s);
    double z = 0, hi = v.value[0];
    for (int i = 1; i < v.n; i++)
      hi = max(hi, v.value[i]);
    observations++;
    excess += min(24., hi - v.value[b]);
    for (int t = 0; t < 4; t++) {
      double weights[8];
      distribution(v, t, weights);
      z += mass[t] *= .10 + .90 * weights[b];
    }
    for (double &x : mass)
      x = .96 * x / z + .01;
  }
  void predict(const Public &start, const Hand &h, int s, double *out) const {
    Values v;
    v.read(start, h, s);
    for (int i = 0; i < v.n; i++)
      out[i] = 0;
    for (int t = 0; t < 4; t++) {
      double weights[8];
      distribution(v, t, weights);
      for (int b = 0; b < v.n; b++)
        out[b] += mass[t] * weights[b];
    }
  }
  int bid(const Public &start, const Hand &h, int s, const Profile &prior,
          RNG &rand) const {
    if (rand.unit() < .48)
      return prior.bid(forecast(start, h, s), h.n, rand);
    double prob[8];
    predict(start, h, s, prob);
    double roll = rand.unit();
    for (int i = 0; i < h.n; i++)
      if ((roll -= prob[i]) <= 0)
        return i;
    return h.n;
  }
  void condition(const Trace &r, const Profile &prior, int s) const {
    // Replace part of the rough bid prior while keeping the original
    // posterior for observed plays, voids and trump preference.
    Bank &b = banks[s];
    double old = 0;
    b.total = 0;
    for (int i = 0; i < b.count; i++) {
      Proposal &row = b.rows[i];
      Hand h = r.initial(s, row.h);
      const int guess = forecast(r.start, h, s), actual = r.start.bids[s];
      double rough = .009, prob[8];
      predict(r.start, h, s, prob);
      for (int j = 0; j < 5; j++)
        if (min(h.n, max(0, guess + j - 2)) == actual)
          rough += prior.drift[j];
      double weight = row.cdf - old;
      old = row.cdf;
      b.total += weight * (.48 + .52 * prob[actual] / rough);
      row.cdf = b.total;
    }
  }
};

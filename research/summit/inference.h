// Learn a distribution over each stranger's bidding behavior from scratch.
// Scores for every possible bid use the pre-reveal observation.
#ifdef PAIRED
static float forecastRaw[3 * 2112];
#else
static float forecastRaw[2112];
#endif
static Network searchBid;
extern "C" int forecastSize() { return sizeof(forecastRaw) / sizeof(float); }
extern "C" float *parameters() { return forecastRaw; }
extern "C" void fitHeads() {
  searchBid.load(forecastRaw);
#ifdef PAIRED
  ownBid.load(forecastRaw + 2112);
  ownPlay.load(forecastRaw + 4224);
#endif
}

struct Belief {
  // Typical, two risk tilts, two frequent errors and an erratic alternative.
  static constexpr int variants = 6;
  double mass[variants];
  void reset() {
    mass[0] = .50;
    mass[1] = mass[2] = .15;
    mass[3] = mass[4] = .075;
    mass[5] = .05;
  }
  void predict(const Public &p, const Hand &h, int s, double prob[][8]) const {
    Actions bids;
    searchBid.score(bids, h, p, s, true);
    for (int t = 0; t < 3; t++) {
      double tilt = t == 0 ? 0 : t == 1 ? -1.75 : 1.75;
      double highest = -1e10, total = 0;
      for (int b = 0; b <= h.n; b++) {
        prob[t][b] = bids.v[b] + tilt * b;
        highest = max(highest, prob[t][b]);
      }
      for (int b = 0; b <= h.n; b++)
        total += (prob[t][b] = fast_exp(prob[t][b] - highest));
      for (int b = 0; b <= h.n; b++)
        prob[t][b] /= total;
    }
    for (int b = 0; b <= h.n; b++) {
      prob[3][b] = prob[4][b] = .35 * prob[0][b];
      prob[5][b] = 1. / (h.n + 1);
    }
    for (int b = 0; b <= h.n; b++) {
      prob[3][max(0, b - 1)] += .65 * prob[0][b];
      prob[4][min(h.n, b + 1)] += .65 * prob[0][b];
    }
  }
  void update(const Trace &r, int s) {
    if (r.start.size == 1)
      return;
    double prob[variants][8];
    predict(r.start, r.initial(s, {}), s, prob);
    // Dampen the influence of a single surprising hand.
    double total = 0;
    for (int t = 0; t < variants; t++) {
      mass[t] *= .055 + .945 * prob[t][r.start.bids[s]];
      total += mass[t];
    }
    for (double &x : mass)
      x = .97 * x / total + .03 / variants;
  }
  double probability(const Public &p, const Hand &h, int s, int b) const {
    double prob[variants][8];
    predict(p, h, s, prob);
    double value = 0;
    for (int t = 0; t < variants; t++)
      value += mass[t] * prob[t][b];
    return value;
  }
  static constexpr double original = .22;
  int bid(const Public &p, const Hand &h, int s, const Profile &prior,
          RNG &rand) const {
    if (rand.unit() < original)
      return prior.bid(forecast(p, h, s), h.n, rand);
    double prob[variants][8];
    predict(p, h, s, prob);
    double u = rand.unit();
    for (int b = 0; b < h.n; b++) {
      for (int t = 0; t < variants; t++)
        u -= mass[t] * prob[t][b];
      if (u <= 0)
        return b;
    }
    return h.n;
  }
  // Replace only the bid term. In particular do not count the revealed
  // bid twice or change the likelihood assigned to the cards played.
  void condition(const Trace &r, const Profile &prior, int s) const {
    Bank &bank = banks[s];
    const int actual = r.start.bids[s];
    double before = 0;
    bank.total = 0;
    for (int j = 0; j < bank.count; j++) {
      Proposal &row = bank.rows[j];
      Hand h = r.initial(s, row.h);
      int pred = forecast(r.start, h, s);
      double rough = .009;
      for (int i = 0; i < 5; i++)
        if (min(h.n, max(0, pred + i - 2)) == actual)
          rough += prior.drift[i];
      double revised = .009 + probability(r.start, h, s, actual);
      double factor = original + (1. - original) * revised / rough;
      bank.total += factor * (row.cdf - before);
      before = row.cdf;
      row.cdf = bank.total;
    }
  }
};

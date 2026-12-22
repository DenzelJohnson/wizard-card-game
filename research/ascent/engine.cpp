// Portable rollout simulator for 7 -> 1 -> 7. The caller supplies only an
// observation and a separate random stream. Every match starts without labels.
using U = unsigned;
using Bits = unsigned long long;
constexpr int J = 52, W = 53;
constexpr int neural = 0, spend = 1, conserve = 2, attack = 3, hold = 4,
              learned = 5, styles = 6;
constexpr int B = 2048;
extern "C" __attribute__((import_module("env"), import_name("exp"))) double
fast_exp(double);
extern "C" __attribute__((import_module("env"), import_name("tanh"))) double
tanh(double);
extern "C" double sqrt(double);
static int io[1024];
static float raw[3 * 2112];
extern "C" int *frame() { return io; }
extern "C" float *weights() { return raw; }
template <typename T> inline T max(T a, T b) { return a > b ? a : b; }
template <typename T> inline T min(T a, T b) { return a < b ? a : b; }
inline int suit(int c) { return c / 13; }
inline int power(int c, int t) {
  return c == W ? 30 : c == J ? -1 : c % 13 + 13 * (suit(c) == t);
}
inline int points(int b, int w) {
  return b == w ? 20 + b * 10 : -10 * __builtin_abs(b - w);
}
struct RNG {
  U state;
  inline U next() {
    U v = state;
    v ^= v << 13;
    v ^= v >> 17;
    v ^= v << 5;
    return state = v;
  }
  inline int below(int n) { return (int)((Bits(next()) * n) >> 32); }
  inline double unit() { return next() * (1. / 4294967296.); }
};
struct Hand {
  int n, c[8];
  void add(int v) {
    int i = n++;
    while (i && c[i - 1] > v) {
      c[i] = c[i - 1];
      i--;
    }
    c[i] = v;
  }
  bool has(int s) const {
    for (int i = 0; i < n; i++)
      if (suit(c[i]) == s)
        return true;
    return false;
  }
  void remove(int v) {
    int i = 0;
    while (i < n && c[i] != v)
      i++;
    if (i == n)
      __builtin_trap();
    --n;
    for (; i < n; i++)
      c[i] = c[i + 1];
  }
};

struct Public {
  int size, t, up, round, opening;
  int scores[4], bids[4], won[4], mask[4];
  float ahead[4];
  int pos, leader, taker, led, top, played, wizards;
  Bits seen;
  void start() {
    for (int i = 0; i < 4; i++) {
      int other = -2000;
      for (int j = 0; j < 4; j++)
        if (i != j)
          other = max(other, scores[j]);
      ahead[i] = (float)tanh((scores[i] - other) / 80.);
    }
    leader = opening;
    top = led = -1;
    seen = 1ull << up;
    wizards = up == W;
  }
  inline int seat() const { return (leader + pos) & 3; }
  inline bool beats(int c) const {
    if (top == W)
      return false;
    if (c == W || top < 0)
      return true;
    if (c == J)
      return false;
    return top == J || (suit(c) == suit(top) ? c > top : suit(c) == t);
  }
  void step(int c) {
    int s = seat();
    if (led < 0 && top != W && c < J)
      led = suit(c);
    if (led >= 0 && c < J && suit(c) != led)
      mask[s] |= 1 << led;
    if (beats(c)) {
      top = c;
      taker = s;
    }
    seen |= 1ull << c;
    wizards += c == W;
    if (++pos == 4) {
      won[taker]++;
      played++;
      leader = taker;
      pos = 0;
      top = led = -1;
    }
  }
};
struct Actions {
  int n, m[8];
  float v[8];
  inline void legal(const Hand &h, const Public &p) {
    n = 0;
    bool must = p.led >= 0 && h.has(p.led);
    for (int j = 0; j < h.n; j++) {
      int c = h.c[j];
      if (j && h.c[j - 1] == c)
        continue;
      if (c >= J || !must || suit(c) == p.led)
        m[n++] = c;
    }
  }
  inline int best() const {
    int k = 0;
    for (int i = 1; i < n; i++)
      if (v[i] > v[k])
        k = i;
    return k;
  }
};
using Vec = float __attribute__((vector_size(16)));
struct Network {
  Vec w[64][8], bias[8], out[8];
  void load(const float *src) {
    for (int i = 0; i < 32; i++) {
      bias[i / 4][i % 4] = src[2048 + i];
      out[i / 4][i % 4] = src[2080 + i];
      for (int j = 0; j < 64; j++)
        w[j][i / 4][i % 4] = src[i * 64 + j];
    }
  }
  inline void add(Vec *z, int k, float x) const {
    if (x == 0)
      return;
    for (int j = 0; j < 8; j++)
      z[j] += w[k][j] * x;
  }
  inline float result(Vec *z) const {
    Vec v = {};
    for (int i = 0; i < 8; i++)
      v += (z[i] > 0 ? z[i] : Vec{}) * out[i];
    return (v[0] + v[1]) + (v[2] + v[3]);
  }
  // Port of features.ts using the acting player's own cards and public facts.
  void score(Actions &a, const Hand &h, const Public &p, int s,
             bool bidding) const {
    int n = h.n, t = p.t, pos = (s - p.leader + 4) % 4;
    int lengths[6] = {}, highs[6] = {-1, -1, -1, -1, -1, -1};
    int low = 13, aces = 0, kings = 0, high = 0, ranks = 0, peak = -1, tr = 0,
        ts = 0;
    Bits known = p.seen;
    for (int i = 0; i < n; i++) {
      int c = h.c[i], f = suit(c), r = c % 13;
      if (c >= J) {
        lengths[c == J ? 4 : 5]++;
        continue;
      }
      known |= 1ull << c;
      lengths[f]++;
      highs[f] = max(highs[f], r);
      if (f == t) {
        low = min(low, r);
        tr++;
        ts += r;
      } else {
        aces += r == 12;
        kings += r == 11;
        high += r >= 9;
        ranks += r;
        peak = max(peak, r);
      }
    }
    int need = bidding ? 0 : p.bids[s] - p.won[s], remaining = 0, chasing = 0;
    int d[3] = {}, longest = 0, empty = 0;
    for (int k = 0; k < 4; k++) {
      longest = max(longest, lengths[k]);
      empty += !lengths[k];
    }
    if (!bidding)
      for (int k = 1; k < 4; k++) {
        int o = (s + k) & 3;
        d[k - 1] = p.bids[o] - p.won[o];
        remaining += d[k - 1];
        chasing += pos + k < 4 && d[k - 1] > 0;
      }
    Vec z[8];
    for (int j = 0; j < 8; j++)
      z[j] = bias[j];
    add(z, 0, n * .25f);
    add(z, 1, p.size * .25f);
    add(z, 2, n == 1);
    add(z, 3, n == 2);
    add(z, 4, pos == 0);
    add(z, 5, pos / 3.f);
    add(z, 6, pos == 3);
    add(z, 7, t < 0);
    add(z, 8, lengths[5]);
    add(z, 9, lengths[4]);
    add(z, 10, tr * .5f);
    add(z, 11, ts / 12.f);
    if (tr) {
      add(z, 12, (highs[t] + 1) / 13.f);
      add(z, 13, (low + 1) / 13.f);
    }
    add(z, 14, tr == 1);
    add(z, 15, !tr);
    add(z, 16, aces);
    add(z, 17, kings);
    add(z, 18, high * .5f);
    add(z, 19, ranks / 36.f);
    add(z, 20, (peak + 1) / 13.f);
    add(z, 21, longest * .25f);
    add(z, 22, empty / 3.f);
    add(z, 23, p.up == W);
    add(z, 24, need * .5f);
    add(z, 25, !need);
    add(z, 26, need > 0);
    add(z, 27, need >= n);
    add(z, 28, need == 1);
    add(z, 29, remaining * .25f);
    add(z, 30, chasing / 3.f);
    add(z, 31, !chasing);
    add(z, 32, p.led < 0);
    add(z, 33, t >= 0 && p.led == t);
    add(z, 34, p.top == W);
    add(z, 35, p.top >= 0 && p.top < J && suit(p.top) == t);
    if (p.top >= 0 && p.top < J)
      add(z, 36, (p.top % 13) / 12.f);
    add(z, 37, (p.wizards + lengths[5]) * .25f);
    if (t >= 0 && p.up < J)
      add(z, 38, (p.up % 13) / 12.f);
    add(z, 39, p.played / 6.f);
    for (int k = 0; k < 3; k++)
      add(z, 40 + k, d[k] / 3.f);
    add(z, 43, p.ahead[s]);
    add(z, 44, p.round / 13.f);
    add(z, 45, p.round == 13);
    add(z, 46, p.ahead[s] >= 0);
    add(z, 47, need < 0);
    if (bidding)
      a.n = n + 1;
    for (int i = 0; i < a.n; i++) {
      Vec y[8];
      for (int j = 0; j < 8; j++)
        y[j] = z[j];
      if (bidding) {
        a.m[i] = i;
        add(y, 48, i * 0.5f);
        add(y, 49, float(i) / n);
        add(y, 50, !i);
        add(y, 51, i == n);
        add(y, 52, i == 1);
        add(y, 53, i * i / 16.f);
      } else {
        int c = a.m[i], r = c < J ? c % 13 : 0, f = suit(c);
        int above = 0, shown = 0;
        if (c < J) {
          above = __builtin_popcountll((~known >> (c + 1)) &
                                       ((1ull << (12 - r)) - 1));
          for (int k = 1; k + pos < 4; k++)
            shown += (p.mask[(s + k) & 3] >> f) & 1;
        }
        add(y, 48, c == W);
        add(y, 49, c == J);
        add(y, 50, f == t);
        add(y, 51, f == p.led);
        add(y, 52, r / 12.f);
        add(y, 53, r == 12);
        add(y, 54, above / 12.f);
        add(y, 55, !above && c < J);
        if (c < J) {
          add(y, 56, lengths[f] / 3.f);
          add(y, 57, lengths[f] == 1);
          add(y, 58, highs[f] == r);
        }
        add(y, 59, shown / 3.f);
        add(y, 60, p.beats(c));
        add(y, 61, f == t && r == low);
        add(y, 62, c < J && f != t);
        add(y, 63, c < J && above <= 2);
      }
      a.v[i] = result(y);
    }
  }
};
static Network bidder, actor, self;
#ifdef PAIRED
// Keep the player's learned preferences separate from the opponent priors.
static Network ownBid, ownPlay;
#else
static Network &ownBid = bidder, &ownPlay = self;
#endif
extern "C" void init() {
  bidder.load(raw);
  actor.load(raw + 2112);
  self.load(raw + 4224);
}

// Public trace. At the end of a hand all cards that were dealt have been
// revealed. Until then we know only the cards already on the score sheet.
struct Trace {
  Public start, now, before[28];
  Hand shown[4];
  int indices[4][7];
  void parse(const int *in) {
    start = {};
    start.size = in[0];
    start.t = in[1];
    start.up = in[2];
    start.round = in[3];
    start.opening = in[4];
    for (int s = 0; s < 4; s++) {
      start.scores[s] = in[6 + s];
      start.bids[s] = in[10 + s];
      shown[s].n = 0;
    }
    start.start();
    now = start;
    for (int i = 0; i < in[5]; i++) {
      int s = now.seat();
      before[i] = now;
      indices[s][shown[s].n] = i;
      shown[s].c[shown[s].n++] = in[14 + i];
      now.step(in[14 + i]);
    }
  }
  Hand initial(int s, Hand h) const {
    for (int i = 0; i < shown[s].n; i++)
      h.add(shown[s].c[i]);
    return h;
  }
};

int simple(const Actions &a, const Public &p, int s, int style) {
  int best = 0, hi = -1000;
  bool need = p.bids[s] > p.won[s] || style == attack;
  for (int i = 0; i < a.n; i++) {
    int c = a.m[i], v = power(c, p.t);
    bool win = p.beats(c);
    // With the contract made, unload dangerous cards when losing.
    // With tricks still needed, vary how much to spend on a winner.
    int score = (need == win ? 100 : 0) +
                (need  ? (win && (style != conserve || !p.pos) ? v : -v)
                 : win ? -v
                       : v);
    if (style == hold) {
      // Sometimes an opponent aims to keep control cards until the end.
      score = (need && p.pos > 0 && win ? 100 : 0) - v;
      if (!need && !win)
        score = 100 + v;
    }
    if (score > hi) {
      hi = score;
      best = i;
    }
  }
  return a.m[best];
}
int forecast(const Public &p, const Hand &h, int s) {
  Actions a;
  bidder.score(a, h, p, s, true);
  return a.best();
}
struct Posterior {
  double mass[styles];
  int draw(RNG &rand) const {
    double x = rand.unit();
    for (int i = 0; i < styles - 1; i++)
      if ((x -= mass[i]) <= 0)
        return i;
    return styles - 1;
  }
  double normalize() {
    double total = 0;
    for (double a : mass)
      total += a;
    for (double &a : mass)
      a /= total;
    return total;
  }
  // Treat an opponent as one unknown player for an entire hypothetical
  // hand. Each new observation can change both the distribution of
  // remaining cards and our guess about how they will use those cards.
  double update(Actions &a, const Public &p, const Hand &h, int s, int c,
                double noise) {
    actor.score(a, h, p, s, false);
    int base = a.m[a.best()];
    self.score(a, h, p, s, false);
    int search = a.m[a.best()];
    for (int k = 0; k < styles; k++) {
      int expect = k == neural    ? base
                   : k == learned ? search
                                  : simple(a, p, s, k);
      mass[k] *= noise / a.n + (1 - noise) * (expect == c);
    }
    return normalize();
  }
};
struct Profile {
  Posterior mix;
  double drift[5], noise, off, disagree, opportunities;
  int turns, errors;
  void reset() {
    *this = {};
    mix.mass[neural] = .53;
    mix.mass[learned] = .21;
    mix.mass[spend] = .08;
    mix.mass[conserve] = .08;
    mix.mass[attack] = .05;
    mix.mass[hold] = .05;
    drift[0] = drift[4] = .05;
    drift[1] = drift[3] = .66;
    drift[2] = 4.7;
  }
  void observe(const Trace &r, int s) {
    Hand h = r.initial(s, {});
    int d = r.start.bids[s] - forecast(r.start, h, s);
    // A one-card hand tells us little about bids with seven cards.
    double weight = min(1., r.start.size * .33);
    drift[max(0, min(4, d + 2))] += weight;
    off += min(2, __builtin_abs(d)) * weight;
    errors += __builtin_abs(r.start.bids[s] - r.now.won[s]);
    turns++;
    for (int i = 0; i < r.shown[s].n; i++) {
      const Public &p = r.before[r.indices[s][i]];
      int c = r.shown[s].c[i];
      Actions a;
      a.legal(h, p);
      if (a.n > 1) {
        actor.score(a, h, p, s, false);
        int base = a.m[a.best()];
        self.score(a, h, p, s, false);
        if (base != c && a.m[a.best()] != c)
          disagree++;
        opportunities++;
        mix.update(a, p, h, s, c, .60);
      }
      h.remove(c);
    }
  }
  void fit() {
    double sz = 0;
    for (double a : drift)
      sz += a;
    for (double &a : drift)
      a /= sz;
    for (double &a : mix.mass)
      a = .94 * a + .06 / styles;
    noise = min(.68, .24 + .73 * (disagree + 2) / (opportunities + 10));
  }
  double deficit() const {
    // Bid discrepancies and nonstandard plays help distinguish a run of
    // bad luck from persistent misses. All inputs come from this match.
    double err = (errors - .40 * turns) / (5 + turns);
    double unusual = (off - .16 * turns) / (4 + turns);
    double moves = (disagree - .16 * opportunities) / (10 + opportunities);
    return max(0., min(13., 13 * err + 14 * unusual + 17 * moves));
  }
  int bid(int b, int size, RNG &rand) const {
    double x = rand.unit();
    for (int i = 0; i < 5; i++)
      if ((x -= drift[i]) <= 0)
        return min(size, max(0, b + i - 2));
    return b;
  }
  double likelihood(const Trace &r, int s, const Hand &left,
                    Posterior &post) const {
    post = mix;
    Hand h = r.initial(s, left);
    int b = forecast(r.start, h, s);
    double w = .009;
    for (int i = 0; i < 5; i++)
      if (min(h.n, max(0, b + i - 2)) == r.start.bids[s])
        w += drift[i];
    if (r.start.up == W && s == (r.start.opening + 3) % 4 && !h.has(r.start.t))
      w *= .28;
    for (int i = 0; i < r.shown[s].n; i++) {
      const Public &p = r.before[r.indices[s][i]];
      int c = r.shown[s].c[i];
      Actions a;
      a.legal(h, p);
      if (a.n > 1)
        w *= post.update(a, p, h, s, c, noise);
      h.remove(c);
    }
    return w;
  }
};
// Each proposal uses indices into the unseen deck, so duplicate special
// cards are counted separately. Reject collisions across the three seats.
struct Proposal {
  Posterior post;
  Hand h;
  Bits used;
  double cdf;
};
struct Bank {
  Proposal rows[B];
  int count;
  double total;
  const Proposal &sample(RNG &rand) const {
    double x = rand.unit() * total;
    int l = 0, r = count - 1;
    while (l < r) {
      int m = (l + r) >> 1;
      if (x < rows[m].cdf)
        r = m;
      else
        l = m + 1;
    }
    return rows[l];
  }
};
static Bank banks[4];
static Trace trace;
struct Deck {
  int cards[60], size;
  void fill(const Trace &r, const Hand &h) {
    int left[54];
    for (int i = 0; i < 54; i++)
      left[i] = i < J ? 1 : 4;
    left[r.start.up]--;
    for (auto &v : r.shown)
      for (int i = 0; i < v.n; i++)
        left[v.c[i]]--;
    for (int i = 0; i < h.n; i++)
      left[h.c[i]]--;
    size = 0;
    for (int c = 0; c < 54; c++) {
      if (left[c] < 0)
        __builtin_trap();
      for (int k = 0; k < left[c]; k++)
        cards[size++] = c;
    }
  }
  void prepare(const Trace &r, const Profile &who, int s, RNG &rand,
               int n) const {
    int allowed[60], m = 0;
    for (int j = 0; j < size; j++)
      if (!(r.now.mask[s] & (1 << suit(cards[j]))))
        allowed[m++] = j;
    Bank &b = banks[s];
    b.total = 0;
    b.count = n;
    int count = r.now.size - r.shown[s].n;
    if (m < count)
      __builtin_trap();
    for (int i = 0; i < n; i++) {
      auto &w = b.rows[i];
      w.used = 0;
      w.h.n = 0;
      for (int j = 0; j < count; j++) {
        int at = j + rand.below(m - j), index = allowed[at];
        allowed[at] = allowed[j];
        allowed[j] = index;
        w.used |= 1ull << index;
        w.h.add(cards[index]);
      }
      b.total += who.likelihood(r, s, w.h, w.post);
      w.cdf = b.total;
    }
  }
};

struct World {
  Hand hands[4];
  int styles[4], bids[4];
  U salt[4];
  double explore[4];
};
struct Objective {
  int me, round;
  double scale, adjusted[4], factor;
  void init(const Public &p, int s, Profile *seats) {
    me = s;
    round = p.round;
    int remaining = 13 - round;
    scale = 15.5 * sqrt(max(1, remaining));
    double sum = 0;
    for (int i = 0; i < 4; i++) {
      auto &who = seats[i];
      adjusted[i] = p.scores[i] - (i == s ? 0 : remaining * who.deficit());
      sum += fast_exp((adjusted[i] - p.scores[s]) / scale);
    }
    double win = 1 / sum;
    factor = scale / max(.012, win * (1 - win));
  }
  struct Metrics {
    double margin, win, exact;
  };
  double payoff(const Public &p, Metrics *metrics = nullptr) const {
    double t[4], other = 0;
    for (int i = 0; i < 4; i++) {
      int delta = points(p.bids[i], p.won[i]);
      t[i] = adjusted[i] + delta;
      if (i != me)
        other += delta;
    }
    double margin = (t[me] - adjusted[me]) - other / 3;
    if (metrics)
      *metrics = {margin, 0., double(p.bids[me] == p.won[me])};
    if (round == 13) {
      int ties = 1;
      for (int i = 0; i < 4; i++)
        if (i != me) {
          if (t[i] > t[me])
            return margin * .00001;
          if (t[i] == t[me])
            ties++;
        }
      if (metrics)
        metrics->win = 1. / ties;
      return 100. / ties + margin * .00001;
    }
    double denom = 1;
    for (int i = 0; i < 4; i++)
      if (i != me)
        denom += fast_exp((t[i] - t[me]) / scale);
    if (metrics)
      metrics->win = 1. / denom;
    return factor / denom + .075 * margin;
  }
};

double roll(const Public &now, World world, const Objective &obj, int action,
            bool bid, Objective::Metrics *metrics = nullptr) {
  Public p = now;
  if (bid) {
    for (int i = 0; i < 4; i++)
      p.bids[i] = world.bids[i];
    p.bids[obj.me] = action;
  } else {
    world.hands[obj.me].remove(action);
    p.step(action);
  }
  while (p.played < p.size) {
    int s = p.seat();
    Hand &h = world.hands[s];
    int c = h.c[0];
    if (h.n > 1) {
      Actions a;
      a.legal(h, p);
      if (a.n == 1)
        c = a.m[0];
      else if (s != obj.me &&
               RNG{world.salt[s] ^ U(p.played + 1) * 0x9e3779b9u}.unit() <
                   world.explore[s]) {
        RNG r{world.salt[s] + U(p.played) * 0x85ebca6bu};
        c = a.m[r.below(a.n)];
      } else if (s == obj.me || world.styles[s] == neural ||
                 world.styles[s] == learned) {
        (s == obj.me ? ownPlay : world.styles[s] == learned ? self : actor)
            .score(a, h, p, s, false);
        c = a.m[a.best()];
      } else
        c = simple(a, p, s, world.styles[s]);
    }
    h.remove(c);
    p.step(c);
  }
  return obj.payoff(p, metrics);
}

// Frames 0..4 are phase, acting seat, policy randomness, budget and the
// number of completed public hands. The current hand starts at offset 8.
static double valueOfBid;
extern "C" double estimate() { return valueOfBid; }
#ifdef MOVE_ANALYSIS
// One row per legal candidate. The paired error compares each candidate to
// the winner of this search on the same sampled deals.
static double analysisRows[8][7];
static int analysisCount, analysisSamples;
extern "C" double *analysis_rows() { return &analysisRows[0][0]; }
extern "C" int analysis_count() { return analysisCount; }
extern "C" int analysis_samples() { return analysisSamples; }

struct SearchReport {
  double margins[8] = {}, wins[8] = {}, exact[8] = {}, squaredDifferences[8][8] = {};
  void observe(int k, const Objective::Metrics &metrics) {
    margins[k] += metrics.margin;
    wins[k] += metrics.win;
    exact[k] += metrics.exact;
  }
  void compare(int k, int j, double difference) {
    squaredDifferences[k][j] += difference * difference;
  }
  void finish(const Actions &actions, const double *sums, int done, int best) const {
    analysisCount = actions.n;
    analysisSamples = done;
    for (int i = 0; i < actions.n; i++) {
      auto &row = analysisRows[i];
      row[0] = actions.m[i];
      if (!done) {
        row[1] = actions.v[i];
        continue;
      }
      row[2] = sums[i] / done;
      row[3] = margins[i] / done;
      row[4] = exact[i] / done;
      row[5] = wins[i] / done;
      double difference = (sums[i] - sums[best]) / done;
      double squares = squaredDifferences[max(i, best)][min(i, best)];
      row[6] = done > 1 ? sqrt(max(0., squares / done - difference * difference) / (done - 1)) : 0.;
    }
  }
};
#endif
extern "C" int choose() {
  bool bid = io[0] == 0;
  int me = io[1], base = io[3];
  RNG rand{U(io[2]) ? U(io[2]) : 1};
  Profile seats[4];
  for (auto &r : seats)
    r.reset();
  for (int i = 1; i <= io[4]; i++) {
    trace.parse(io + 8 + 52 * i);
    for (int s = 0; s < 4; s++)
      if (s != me)
        seats[s].observe(trace, s);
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
  Objective obj;
  obj.init(p, me, seats);
  Deck deck;
  deck.fill(trace, own);
  int count = min(B, base * (bid ? 9 : 7) * (p.round == 13 ? 2 : 1));
  int a = (me + 1) & 3, b = (me + 2) & 3, c = (me + 3) & 3;
  if (!bid)
    for (int s = 0; s < 4; s++)
      if (s != me)
        deck.prepare(trace, seats[s], s, rand, min(B, 3 * count));
  double sums[8] = {};
#ifdef MOVE_ANALYSIS
  SearchReport report;
#endif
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
#ifdef MOVE_ANALYSIS
    double values[8];
    for (int k = 0; k < actions.n; k++) {
      Objective::Metrics metrics;
      values[k] = roll(p, w, obj, actions.m[k], bid, &metrics);
      sums[k] += values[k];
      report.observe(k, metrics);
      for (int j = 0; j < k; j++)
        report.compare(k, j, values[k] - values[j]);
    }
#else
    for (int k = 0; k < actions.n; k++)
      sums[k] += roll(p, w, obj, actions.m[k], bid);
#endif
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

// Practice simulator only. The tournament player never loads this module.
// Each branch replays the hand from one decision. Players see only their
// own cards and the public position. Neither bids nor plays depend on the
// scoreboard here, so the same subsequent hands apply to every branch.
#include "../research/summit/lookahead.cpp"

struct Example {
  int start, count, action[8], pointsByAction[8][4];
};
struct Deal {
  int up, trump, opening, bids[4], plays[28], pointsBySeat[4], count;
  Example rows[8];
};
static Deal rounds[13];

int suitChoice(const Hand &hand) {
  int strength[4] = {};
  for (int j = 0; j < hand.n; ++j) {
    int c = hand.c[j];
    if (c < J)
      strength[suit(c)] += 8 + c % 13;
  }
  int best = 0;
  for (int j = 1; j < 4; ++j)
    if (strength[j] > strength[best])
      best = j;
  return best;
}

void play(Public &p, World &w, int c) {
  w.hands[p.seat()].remove(c);
  p.step(c);
}

void outcomes(Deal &deal, const Public &now, const World &current, const Actions &moves,
              int me, bool bidding) {
  auto &row = deal.rows[deal.count++];
  row.start = bidding ? -1 : 4 * now.played + now.pos;
  row.count = moves.n;
  for (int i = 0; i < moves.n; ++i) {
    Public p = now;
    World w = current;
    row.action[i] = moves.m[i];
    if (bidding)
      p.bids[me] = moves.m[i];
    else
      play(p, w, moves.m[i]);
    while (p.played < p.size)
      play(p, w, act(p, w, p.seat()));
    for (int s = 0; s < 4; ++s)
      row.pointsByAction[i][s] = points(p.bids[s], p.won[s]);
  }
}

extern "C" Deal *practice(U deckSeed, U policySeed, int me) {
  RNG decks{deckSeed}, noise{policySeed};
  int dealer = decks.below(4);
  World behavior{};
  int tilt[4] = {};
  for (int s = 0; s < 4; ++s) {
    behavior.styles[s] = s == me ? learned : noise.unit() < .4 ? neural :
        noise.unit() < .62 ? learned : 1 + noise.below(4);
    behavior.explore[s] = s == me ? 0. : .25 * noise.unit() * noise.unit();
    if (s != me && noise.unit() < .35)
      tilt[s] = noise.below(2) ? 1 : -1;
  }
  for (int i = 0; i < 13; ++i) {
    auto &deal = rounds[i];
    deal.count = 0;
    int size = 1 + __builtin_abs(i - 6), opening = (dealer + i + 1) % 4;
    Public p{};
    World w = behavior;
    int cards[60];
    for (int k = 0; k < 60; ++k)
      cards[k] = k < J ? k : k < 56 ? J : W;
    for (int k = 0; k <= 4 * size; ++k) {
      int j = k + decks.below(60 - k), card = cards[j];
      cards[j] = cards[k];
      if (k == 4 * size)
        p.up = card;
      else
        w.hands[(opening + k) % 4].add(card);
    }
    p.size = size;
    p.round = i + 1;
    p.opening = deal.opening = opening;
    deal.up = p.up;
    p.t = deal.trump = p.up == W ? suitChoice(w.hands[(opening + 3) % 4]) :
                        p.up == J ? -1 : suit(p.up);
    p.start();
    Actions bids;
    for (int s = 0; s < 4; ++s) {
      w.salt[s] = noise.next();
      bidder.score(bids, w.hands[s], p, s, true);
      int b = bids.best();
      if (noise.unit() < .5)
        b += tilt[s];
      if (noise.unit() < (s == me ? .08 : .11))
        b += noise.below(2) ? 1 : -1;
      deal.bids[s] = max(0, min(size, b));
    }
    for (int s = 0; s < 4; ++s)
      p.bids[s] = deal.bids[s];
    // Each seat has the same hand size and hence the same bid options.
    if (size > 1)
      outcomes(deal, p, w, bids, me, true);
    for (int j = 0; j < 4 * size; ++j) {
      int s = p.seat();
      int c = act(p, w, s);
      if (s == me) {
        Actions a;
        a.legal(w.hands[s], p);
        if (a.n > 1) {
          outcomes(deal, p, w, a, me, false);
          if (noise.unit() < .06)
            c = a.m[noise.below(a.n)];
        }
      }
      deal.plays[j] = c;
      play(p, w, c);
    }
    for (int s = 0; s < 4; ++s)
      deal.pointsBySeat[s] = points(p.bids[s], p.won[s]);
  }
  return rounds;
}

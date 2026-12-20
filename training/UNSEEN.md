# Phase 15 · Held-out opponents

Reserve [these four policies](../research/unseen.ts) for evaluation. Keep
their games out of training, validation and model selection. They reuse
existing neural networks, so this challenge tests new decision rules built
on familiar models. It cannot establish performance against human players.

* **Closer** uses self-play PPO. In rounds 1–10 it solves two-card endings
  exactly under uniform feasible holdings when acting last. In rounds 11–13
  it switches card play to [match-win search](MATCH-WIN.md) with a budget
  of 16 samples per option.
* **Mimic** breaks disagreements between League PPO and League DQN by copying
  the top-scoring rival. It matches the rival’s bid share over up to three
  completed hands and the strength of their latest visible card this hand.
  It uses League PPO for trump and when there is no example to copy.
* **Reversal** counts the tricks everyone still needs. When demand exceeds
  supply, it favors immediate wins with self-play PPO. When there are spare
  tricks, it favors throwing away dangerous cards with League DQN. League PPO
  handles balanced demand, forced goals, completed bids, bidding and trump.
* **Pressure** compares plays on up to 16 shared simulated deals. League DQN
  guides the search. The payoff is the player’s hand score minus 75% of the
  change in the highest opposing score. A different rival can become the
  threat on each simulated deal.

Run `npm run test -- research/unseen.test.ts` to check the decision rules,
simultaneous bidding, legal moves and seeded replay.

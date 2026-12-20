# Phase 4.2 · Hidden-card beliefs

A shared neural network made better predictions about card locations on two sets of fresh deals. It also gave greater probability to the true holdings than the existing search heuristic did when both saw the same candidate hands.

| Held-out games | Views | Log loss, uniform → learned | Brier, uniform → learned | Calibration error, uniform → learned |
| --- | ---: | ---: | ---: | ---: |
| 256 with the training policy mix | 13,947 | 0.60260 → 0.58229 | 0.29385 → 0.28922 | 0.00018 → 0.00095 |
| 256 with five withheld search variants | 13,882 | 0.59868 → 0.57655 | 0.29208 → 0.28740 | 0.00017 → 0.00165 |

Lower is better for all metrics. Each unseen physical copy has four possible destinations across the three opposing seats and stock. Log loss uses natural logs and Brier sums the squared errors across destinations. Results average per copy within each view, then by view within each game, then by game. The baseline is exactly uniform over deals respecting public cards, remaining hand sizes and proven voids. The paired 95% normal intervals for the change in log loss were [−0.02146, −0.01915] and [−0.02293, −0.02134] using one difference per game.

Calibration error increased. The uniform baseline assigns similar probabilities across many cards, and public slot totals largely determine observed frequencies within its bins. The learned model distinguishes more cards but can overstate high probabilities. Calibration error averages the absolute predicted versus empirical gap across ten probability bins, weighting by eligible opponent and copy count. See [measured results](belief.json) for the bin boundaries, counts, policy lists and intervals.

## Search weighting

A separate check compared each true holding to 15 independent legal proposals from the engine. The test normalized each method's weights over the same 16 candidates and measured negative log probability of the true candidate. Equal weights give 2.773. On the original policy mix the existing bid and trump heuristic scored 2.235 and the learned weights scored 2.033. On withheld variants the corresponding scores were 2.187 and 1.959. Paired 95% intervals for the learned change were [−0.222, −0.183] and [−0.246, −0.209]. These tests measure inference. Full match results are needed to establish any playing advantage.

## Model and data

- The [encoder](../research/beliefFeatures.ts) derives features from the acting seat's hand, upcard, public actions, revealed bids and trick outcomes. It ignores bids during bidding. Hidden cards appear only in training labels and offline scoring. The seat and suit indices are relative. Each special is one type with an unseen count.
- The [network](../research/weights/belief.json) shares 1,295 parameters across seats and suits. It maps 24 inputs through 32 ReLU units to 13 rank scores and two special scores averaged over suits. Training minimizes copy-level cross entropy with eight iterative adjustments to match public hand sizes. The run used Adam, ten epochs, batches of 512 and a learning rate dropping from 0.008 to 0.0008.
- [TypeScript inference](../research/belief.ts) uses a forward and backward count over assignments for exact model marginals. Search takes a cheaper path. It weights legal proposals using the sum of card scores, scaled by 0.65 and centered with an independent-draw approximation before clipping log weight to ±2.5. It gives equal weights before any informative public action, and on hands originally larger than seven.
- Training used 167,038 views from 3,072 matches with seeds 4,200,000 through 4,203,071. One observer was sampled per trick. Cases with no remaining opponent holdings were skipped. Nondealer bids following a dealer trump choice were also included. Each seat drew a style from ten bots. Search policies used a base budget of eight. Consecutive generator seeds made seat zero's style and initial dealer uneven in training. Evaluation spreads game IDs within each fresh seed range using `start + (421 * i) % 10000`, with starts 4,280,000 and 4,290,000. The five withheld variants share some underlying policies and search logic with training bots.

## Reproduce from the repository root

Use the existing training requirements and Node 24. The training file occupies about 333 MiB. The trainer writes a separate copy of the weights below. Evaluation loads the checked-in release.

```sh
mkdir -p runs/belief
node training/belief_data.mjs 4200000 3072 > runs/belief/train.data
.venv/bin/python -m training.belief runs/belief/train.data runs/belief/release.json
node training/belief_eval.mjs > runs/belief/validation.json
npm test -- research/belief.test.ts
```

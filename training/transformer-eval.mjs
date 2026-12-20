// Decision-level validation on fixed teacher trajectories. No policy can
// change a subsequent state here. Use a separate tournament to measure wins.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { choices } from '../src/ai/engine/features.ts';
import { decide } from '../src/ai/engine/index.ts';
import { matchCredit } from '../research/matchWin.ts';
import { transformerEvaluation } from '../research/transformer.ts';
import { match } from './match.mjs';
import { stream } from './transformer-games.mjs';

const file = process.argv[2];
const log = readFileSync(file);
const games = log.toString().trim().split('\n');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const checkpoint = readFileSync(new URL('../research/weights/transformer.json', import.meta.url));
const tally = () => ({ count: 0, advanced: 0, 'league-dqn': 0, transformer: 0 });
const agreement = { trump: tally(), bid: tally(), play: tally() };
const clusters = [];
const outcomes = { count: 0, mse: 0, constant_mse: 0, scoreboard_mse: 0 };
const calibration = Array.from({ length: 5 }, (_, bin) => ({
  bin,
  count: 0,
  forecast: 0,
  credit: 0,
}));
function deterministic() {
  throw new Error('Unexpected sampling by a deterministic policy');
}
for (const line of games) {
  const { id, actions, scores } = JSON.parse(line);
  const max = Math.max(...scores);
  const ties = scores.filter((s) => s === max).length;
  let row = 0;
  let difference = 0;
  const result = match(stream(id), (view) => {
    const target = actions[row++];
    const legal = choices(view);
    const { logits, value } = transformerEvaluation(view);
    if (
      !legal.includes(target) ||
      !logits.every(Number.isFinite) ||
      logits.length !== legal.length ||
      !(value >= 0 && value <= 1)
    )
      throw new Error('Invalid validation row in game ' + id);
    if (legal.length > 1) {
      const phase = agreement[view.phase];
      phase.count++;
      for (const name of ['advanced', 'league-dqn']) {
        phase[name] += Number(decide(name, view, deterministic) === target);
      }
      phase.transformer += Number(legal[logits.indexOf(Math.max(...logits))] === target);
    }
    const credit = scores[view.seat] === max ? 1 / ties : 0;
    // Scores contain every completed round and none of the current one.
    const scoreboard =
      view.round === 1 ? 0.25 : matchCredit(view.scores, view.seat, view.round - 1);
    outcomes.count++;
    outcomes.mse += (credit - value) ** 2;
    outcomes.constant_mse += (credit - 0.25) ** 2;
    outcomes.scoreboard_mse += (credit - scoreboard) ** 2;
    difference += (credit - value) ** 2 - (credit - scoreboard) ** 2;
    const slot = calibration[Math.min(4, Math.floor(5 * value))];
    slot.count++;
    slot.forecast += value;
    slot.credit += credit;
    return target;
  });
  if (row !== actions.length || scores.some((s, i) => s !== result.scores[i]))
    throw new Error('Replay mismatch');
  clusters.push({ rows: row, difference });
}
for (const group of [...Object.values(agreement), outcomes, ...calibration]) {
  for (const key of Object.keys(group)) {
    if (key !== 'count' && key !== 'bin')
      group[key] = group.count ? group[key] / group.count : null;
  }
}
// Paired standard error with the full match as the independent unit.
// Different matches may have different numbers of trump choices.
if (clusters.length > 1) {
  const delta = outcomes.mse - outcomes.scoreboard_mse;
  const squares = clusters.reduce((sum, c) => sum + (c.difference - c.rows * delta) ** 2, 0);
  const se = Math.sqrt((squares * clusters.length) / (clusters.length - 1)) / outcomes.count;
  outcomes.mse_minus_scoreboard = { delta, ci95: [delta - 1.96 * se, delta + 1.96 * se] };
}
console.log(
  JSON.stringify(
    {
      weights_sha256: sha256(checkpoint),
      log_sha256: sha256(log),
      games: games.length,
      agreement,
      outcomes,
      calibration,
    },
    null,
    2,
  ),
);

// A worker owns its own random streams. Use the shipped rules and actor for
// every action, keeping private hands and the deal stream outside the policy.
import { createInterface } from 'node:readline';
import { SEVEN_HANDS } from '../src/game/format.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { match } from './match.mjs';
import { choices, encode, INPUT, ACTION, MAX_OPTIONS, CONTEXT } from '../src/ai/engine/features.ts';
import { decide } from '../src/ai/engine/index.ts';
import { logits, HIDDEN } from '../src/ai/engine/ppo.ts';
import { qValues, WIDTH, SECOND } from '../src/ai/engine/dqn.ts';

const phases = ['trump', 'bid', 'play'];
const dqn = process.argv.includes('--dqn');
const scale = process.argv.includes('--scale');
// All rows start with phase, legal count, chosen index, old log-probability
// (PPO) or predicted Q (DQN), hand points and first-place credit. DQN also
// stores a relative link to the same seat's third subsequent choice, or 0.
const metadata = dqn ? 7 : 6;
const stride = INPUT + metadata;
const maxActions = SEVEN_HANDS.reduce((total, size) => total + 1 + 4 + 4 * size, 0);

// Each group of 16 games covers every combination of learner seat and
// omitted rival. Shuffle the three fixed rivals independently of the deal.
const rivals = scale
  ? ['league-ppo', 'league-dqn', 'advanced', 'intermediate']
  : ['math', 'flat', 'hybrid-ppo', 'hybrid-dqn'];
function lineup(game, random) {
  const learner = game % 4;
  const omitted = (Math.floor(game / 4) + learner) % 4;
  const seats = rivals.filter((_, i) => i !== omitted);
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }
  seats.splice(learner, 0, null);
  return seats;
}

function rollout({ games, seed, actor, epsilon, leagueStart, temperature = 1, trace = false }) {
  const league = leagueStart !== undefined;
  const seating = rng(seed ^ 0x481b8513);
  const search = [0x31f297ad, 0x4e829ca1, 0xf911657c, 0xb541715a].map((key) => rng(seed ^ key));
  const traces = [];
  const seats = [0, 0, 0, 0];
  const opponents = Object.fromEntries(rivals.map((name) => [name, 0]));
  let credit = 0;
  const maxRows = league ? SEVEN_HANDS.reduce((n, size) => n + 2 + size, 0) : maxActions;
  const data = new Float32Array(games * maxRows * stride);
  let total = 0,
    hits = 0,
    rows = 0;
  const deal = rng(seed),
    sample = rng(seed ^ 0x92e49125);
  for (let g = 0; g < games; g++) {
    const begin = rows;
    const roster = league ? lineup(leagueStart + g, seating) : null;
    const actionsTaken = [];
    const chains = dqn ? Array.from({ length: 4 * SEVEN_HANDS.length }, () => []) : null;
    function choose(view) {
      const rival = roster?.[view.seat];
      if (rival) return decide(rival, view, search[view.seat]);
      const actions = choices(view);
      if (actions.length === 1) return actions[0];
      const base = stride * rows++;
      const x = data.subarray(base + metadata, base + stride);
      encode(view, actions, x);
      if (dqn) {
        const values = qValues(actor[view.phase], x, actions.length);
        const index =
          sample() < epsilon
            ? Math.floor(sample() * actions.length)
            : values.indexOf(Math.max(...values));
        data.set(
          [
            phases.indexOf(view.phase),
            actions.length,
            index,
            values[index],
            view.round - 1,
            view.seat,
          ],
          base,
        );
        // A player may have forced moves or sit out the trump choice.
        // Keep the future observation private to this seat and this hand.
        const chain = chains[(view.round - 1) * 4 + view.seat];
        if (chain.length >= 3) {
          const previous = chain[chain.length - 3];
          data[previous * stride + 6] = rows - 1 - previous;
        }
        chain.push(rows - 1);
        return actions[index];
      }
      const y = logits(actor[view.phase], x, actions.length);
      const peak = Math.max(...y);
      let sum = 0;
      for (let i = 0; i < y.length; i++) sum += y[i] = Math.exp((y[i] - peak) / temperature);
      let index = 0,
        r = sample() * sum;
      while (index + 1 < actions.length && r >= y[index]) r -= y[index++];
      data.set(
        [
          phases.indexOf(view.phase),
          actions.length,
          index,
          Math.log(y[index] / sum),
          view.round - 1,
          view.seat,
        ],
        base,
      );
      return actions[index];
    }
    const result = match(
      deal,
      (view) => {
        const action = choose(view);
        if (trace) actionsTaken.push([view.seat, view.phase, action]);
        return action;
      },
      trace,
    );
    if (trace) traces.push({ ...result, roster, actions: actionsTaken });
    const best = Math.max(...result.scores);
    const tied = result.scores.filter((s) => s === best).length;
    for (let k = begin; k < rows; k++) {
      const b = k * stride,
        round = data[b + 4],
        seat = data[b + 5];
      data[b + 4] = result.points[round][seat];
      data[b + 5] = result.scores[seat] === best ? 1 / tied : 0;
    }
    if (roster) {
      const learner = roster.indexOf(null);
      seats[learner]++;
      for (const name of roster) if (name) opponents[name]++;
      total += result.scores[learner];
      hits += result.points.filter((points) => points[learner] > 0).length;
      if (result.scores[learner] === best) credit += 1 / tied;
    } else {
      total += result.scores.reduce((a, b) => a + b);
      hits += result.hits;
    }
  }
  const stats = { rows, total, hits };
  if (league) Object.assign(stats, { credit, seats, opponents });
  if (trace) stats.traces = traces;
  process.stdout.write(JSON.stringify(stats) + '\n');
  process.stdout.write(Buffer.from(data.buffer, 0, rows * stride * 4));
}

if (process.argv.includes('--audit')) {
  const random = rng(1257);
  for (let seed = 1; seed <= 16; seed++) {
    const actions = [];
    const result = match(
      rng(seed),
      (v) => {
        const legal = choices(v),
          choice = legal[Math.floor(random() * legal.length)];
        actions.push([v.seat, v.phase, legal, choice, v.scores.slice(), v.bids.slice()]);
        return choice;
      },
      true,
    );
    console.log(JSON.stringify({ ...result, actions }));
  }
} else {
  process.stdout.write(
    JSON.stringify({
      phases,
      stride,
      ...(scale ? { rivals } : {}),
      hidden: dqn ? WIDTH : HIDDEN,
      ...(dqn ? { second: SECOND, steps: 3 } : {}),
      context: CONTEXT,
      action: ACTION,
      options: MAX_OPTIONS,
    }) + '\n',
  );
  for await (const line of createInterface({ input: process.stdin })) rollout(JSON.parse(line));
}

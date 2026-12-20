// Stream half-precision features to the CPU trainer. Future outcomes are
// targets only. A replay mismatch invalidates the entire run.
import { createReadStream } from 'node:fs';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { choices, MAX_OPTIONS } from '../src/ai/engine/features.ts';
import { STATE, OPTION, EVENT, transformerInput } from '../research/transformer-input.ts';
import { match } from './match.mjs';
import { stream } from './transformer-games.mjs';

const slots = 8; // At most seven original cards plus the unfinished trick.
const stride = 5 + STATE + MAX_OPTIONS * OPTION + slots * EVENT;
process.stdout.write(
  JSON.stringify({
    stride,
    state: STATE,
    option: OPTION,
    event: EVENT,
    slots,
    moves: MAX_OPTIONS,
  }) + '\n',
);
const data = new Float16Array(stride * (13 + 52 + 220));
for await (const line of createInterface({ input: createReadStream(process.argv[2]) })) {
  const { id, actions, scores } = JSON.parse(line);
  const top = Math.max(...scores);
  const ties = scores.filter((s) => s === top).length;
  let rows = 0;
  data.fill(0);
  const result = match(stream(id), (view) => {
    const moves = choices(view);
    const { state, options, events, phase } = transformerInput(view, moves);
    const count = events.length / EVENT;
    const action = actions[rows];
    const label = moves.indexOf(action);
    if (label < 0 || count > slots || moves.length > MAX_OPTIONS)
      throw new Error('Invalid move log');
    const credit = scores[view.seat] === top ? 1 / ties : 0;
    const offset = stride * rows++;
    data.set([moves.length, count, phase, label, credit], offset);
    data.set(state, offset + 5);
    data.set(options, offset + 5 + STATE);
    data.set(events, offset + 5 + STATE + MAX_OPTIONS * OPTION);
    return action;
  });
  if (rows !== actions.length || scores.some((s, i) => s !== result.scores[i]))
    throw new Error('Inconsistent replay for ' + id);
  if (
    !process.stdout.write(
      Buffer.from(data.buffer.slice(0, rows * stride * Float16Array.BYTES_PER_ELEMENT)),
    )
  )
    await once(process.stdout, 'drain');
}

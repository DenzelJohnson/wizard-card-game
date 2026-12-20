import { models, type Model } from './engine';
import { standings } from '../../reports/phase9-ranking.json';

// Menu membership is separate from the complete engine roster used for benchmarks and old saves.
export const mediumModels = [
  'classic-medium',
  'basic',
  'intermediate',
  'advanced',
  'statistical',
  'stat-4',
  'stat-64',
  'stat-256',
] as const satisfies readonly Model[];

export type MediumModel = (typeof mediumModels)[number];

export function isMediumModel(id: unknown): id is MediumModel {
  return mediumModels.some((model) => model === id);
}

// The tournament determines the eight selectable slots. The engine keeps
// older policies so a saved game or a friend room can still resume.
export type HardModel = Exclude<Model, MediumModel | 'classic-easy' | 'random'>;

export const hardModels = standings.slice(0, 8).map(({ name }) => {
  const id = models.find((key) => key === name);
  if (!id || isMediumModel(id) || id === 'classic-easy' || id === 'random') {
    throw new Error('No Hard player for ' + name);
  }
  return id;
});

export function isHardModel(id: string): id is HardModel {
  return hardModels.some((key) => key === id);
}

export const catalog: Record<Model, { name: string; description: string }> = {
  'zero-2': {
    name: 'Policy & Value Search · Generation 2',
    description: 'Samples possible hidden hands and searches future tricks. A network trained through self-play helps it decide which moves to explore.',
  },
  'roles-b': {
    name: 'Bid Specialist · Ensemble Play',
    description: 'League Hybrid DQN chooses trump. A bidding specialist weighs every legal bid, then Adaptive Ensemble plays the cards.',
  },
  'roles-t': {
    name: 'Trump Specialist · Ensemble Play',
    description: 'A trump specialist compares all four suits when a Wizard turns up. League Hybrid DQN bids and Adaptive Ensemble plays.',
  },
  'roles-tb': {
    name: 'Trump + Bid Specialists',
    description: 'Separate specialists choose trump and set the bid. Adaptive Ensemble plays the cards.',
  },
  'move-selector': {
    name: 'Move Selector',
    description: 'Whenever Adaptive Ensemble and League Hybrid DQN disagree, a trained network chooses between their moves.',
  },
  'opponent-adaptive': {
    name: 'Opponent-Adaptive',
    description: 'Reads each opponent’s past bids and tricks, then chooses Adaptive Ensemble or League Hybrid Mathematical/DQN for the next hand.',
  },
  ensemble: {
    name: 'Adaptive Ensemble',
    description: 'Combines four strategies and weighs their advice using your position, the score and the cards in play.',
  },
  random: {
    name: 'Random',
    description:
      'Picks a legal action at random. Identical Wizards or Jesters count as one choice.',
  },
  'classic-easy': {
    name: 'Classic Easy',
    description:
      'The original Easy player. Each legal card gets an equal chance, including duplicate specials.',
  },
  'classic-medium': {
    name: 'Classic Medium',
    description:
      'The original Medium player. Weighs suit length and high cards, then takes tricks as cheaply as possible.',
  },
  basic: {
    name: 'Card-strength Calculations',
    description: 'Counts likely winners, then plays high until the bid is met.',
  },
  intermediate: {
    name: 'Bidding, trump and trick management',
    description: 'Conserves winning cards and discards risky ones when it can.',
  },
  advanced: {
    name: 'Tracks played cards, opponent bids, and missing suits',
    description: 'Remembers who has shown out of a suit and which high cards remain.',
  },
  statistical: {
    name: 'Simulates Possible Outcomes',
    description: 'Compares bids and late plays using 16 possible deals per decision.',
  },
  'stat-4': {
    name: 'Simulates Possible Outcomes · 4 samples',
    description: 'The fast version of the simulation model. Samples up to four possible deals.',
  },
  'stat-64': {
    name: 'Simulates Possible Outcomes · 64 samples',
    description: 'Uses a larger sample to estimate points from bids and late plays.',
  },
  'stat-256': {
    name: 'Simulates Possible Outcomes · 256 samples',
    description: 'Uses the largest sample of possible deals. Decisions may take longer.',
  },
  flat: {
    name: 'Mathematical · Monte Carlo',
    description:
      'Uses exact odds in short endings and compares every legal play across sampled deals.',
  },
  ppo: {
    name: 'Purely Self Trained · PPO',
    description:
      'Learned trump choices, secret bids and card play by playing full matches against itself.',
  },
  dqn: {
    name: 'Purely Self Trained · DQN',
    description:
      'A deep Q-network trained through self-play. It estimates the reward of each legal move and picks the highest.',
  },
  math: {
    name: 'Purely Mathematical',
    description:
      'Combines exact odds, estimates of opponents’ hands and tree search to plan future tricks.',
  },
  'hybrid-ppo': {
    name: 'Hybrid · Mathematical/PPO',
    description:
      'PPO picks trump and guides the search for bids and plays. The engine checks its choices against simulated deals and solves short endings.',
  },
  'hybrid-dqn': {
    name: 'Hybrid · Mathematical/DQN',
    description:
      'DQN picks trump and estimates the value of each bid and play. The engine weighs those estimates against simulated deals and solves short endings.',
  },
  'league-ppo': {
    name: 'League Trained · PPO',
    description:
      'Started with self-play PPO, then trained against both mathematical players and both hybrids. It uses its learned strategy for every decision.',
  },
  'league-dqn': {
    name: 'League Trained · DQN',
    description:
      'Started with self-play DQN, then trained against both mathematical players and both hybrids. It picks the move with the highest learned value.',
  },
  'league-hybrid-ppo': {
    name: 'League Hybrid · Mathematical/PPO',
    description:
      'League-trained PPO chooses trump and suggests bids and plays. Mathematical search tests those choices against simulated deals.',
  },
  'league-hybrid-dqn': {
    name: 'League Hybrid · Mathematical/DQN',
    description:
      'League-trained DQN chooses trump and scores each legal bid and play. Mathematical search weighs those scores against simulated deals.',
  },
};

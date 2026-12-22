import type { Model } from './engine';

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

export type HardModel = Exclude<Model, MediumModel | 'classic-easy' | 'random'>;

interface ModelProfile {
  name: string;
  description: string;
  specialty?: string;
  strength?: string;
  accolades?: readonly [openS1: string, championsS1: string, championsS2: string];
}

// In dropdown order. Keep the display ratings independent of historical benchmarks.
const hardProfiles = {
  'cell-8': {
    name: 'Katakuri',
    flames: 5,
    strength: 'Reading bids and planning ahead',
    description: 'Uses revealed bids and played cards to narrow down what each player might hold, then plans up to three decisions ahead.',
  },
  'cell-3': {
    name: 'Isagi',
    flames: 5,
    strength: 'Reading opponents during a hand',
    description: 'Updates its predictions as each card appears. When choosing trump, Isagi compares the best bid available in each suit.',
  },
  'cell-2': {
    name: 'Komugi',
    flames: 5,
    strength: 'Learning from completed hands',
    description: 'Reconstructs earlier hands from public plays to learn how each opponent bids and takes tricks. Tests possible moves on simulated deals.',
  },
  'cell-1': {
    name: 'Meruem',
    flames: 5,
    strength: 'Adapting to unfamiliar opponents',
    description: 'Starts each match fresh. Uses revealed bids and played cards to simulate possible deals and choose the move most likely to win the match.',
  },
  'darwin-2': {
    name: 'Darwin II',
    flames: 4,
    strength: 'Against different styles of humans',
    description: 'Compares moves proposed by seven experts and picks the one it expects to work best in the current hand.',
  },
  'council-t': {
    name: 'Hiruzen',
    flames: 4,
    strength: 'Against other AIs',
    description: 'A specialist chooses trump, then the Council of Wells handles bidding and card play.',
  },
  'amazo-2': {
    name: 'Amazo S2',
    flames: 4,
    strength: 'All Around Balanced',
    description: 'Combines expert recommendations with what it learns from each opponent’s bids and card play.',
  },
  'zero-2': {
    name: 'Doctor Strange',
    flames: 3,
    specialty: 'Generation 2 · Zero G2',
    strength: 'Against different styles of humans',
    accolades: ['#1', '#7', '#DNQ'],
    description: 'Samples possible hidden hands and uses a network trained through self-play to search future tricks.',
  },
  'roles-tb': {
    name: 'Blackbeard',
    flames: 3,
    specialty: 'Trump + Bid Specialists · Trump & Bid Experts',
    accolades: ['#5', '#4', '#1'],
    description: 'Separate specialists choose trump and set the bid, then the Council of Wells plays the cards.',
  },
  'roles-b': {
    name: 'The Penguin',
    flames: 2,
    specialty: 'Bid Specialist · Bid Expert / Ensemble Play',
    accolades: ['#2', '#5', '#6'],
    description: 'League Hybrid DQN chooses trump, a specialist weighs every legal bid, and the Council of Wells plays the cards.',
  },
  'council-b': {
    name: 'Kabuto',
    flames: 2,
    description: 'A specialist sets the bid while the Council of Wells chooses trump and plays the cards.',
  },
  ensemble: {
    name: 'Council of Wells',
    flames: 1,
    specialty: 'Adaptive Ensemble · Expert Vote',
    accolades: ['#8', '#1', '#5'],
    description: 'Weighs votes from four strategies based on position, the score and the cards in play.',
  },
} satisfies Partial<Record<HardModel, ModelProfile & { flames: number }>>;

type SelectableHardModel = keyof typeof hardProfiles;
export const hardModels = Object.keys(hardProfiles) as SelectableHardModel[];

// First in the ranked menu wins ties in flame count. This is also the
// advisor for every match, independent of the selected opponents.
export const topHardModel = hardModels[0];

export function isHardModel(id: string): id is SelectableHardModel {
  return Object.hasOwn(hardProfiles, id);
}

export const catalog: Record<Model, ModelProfile & { flames?: number }> = {
  ...hardProfiles,
  'move-selector': {
    name: 'Darwin',
    specialty: 'Move Selector · Move Scout',
    strength: 'Against different styles of humans',
    accolades: ['#4', '#2', '#2'],
    description: 'When the Council of Wells and League Hybrid DQN disagree, Darwin chooses between their moves.',
  },
  'roles-t': {
    name: 'Trump Specialist · Ensemble Play',
    description: 'A trump specialist compares all four suits when a Wizard turns up. League Hybrid DQN bids and Adaptive Ensemble plays.',
  },
  'opponent-adaptive': {
    name: 'Opponent-Adaptive',
    description: 'Reads each opponent’s past bids and tricks, then chooses Adaptive Ensemble or League Hybrid Mathematical/DQN for the next hand.',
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
    name: 'Merlin',
    description:
      'The original Medium player. Weighs suit length and high cards, then takes tricks as cheaply as possible.',
  },
  basic: {
    name: 'Flint',
    description: 'Counts likely winners, then plays high until the bid is met.',
  },
  intermediate: {
    name: 'Willow',
    description: 'Conserves winning cards and discards risky ones when it can.',
  },
  advanced: {
    name: 'Raven',
    description: 'Remembers who has shown out of a suit and which high cards remain.',
  },
  statistical: {
    name: 'Oracle',
    description: 'Compares bids and late plays using 16 possible deals per decision.',
  },
  'stat-4': {
    name: 'Pip',
    description: 'The fast version of the simulation model. Samples up to four possible deals.',
  },
  'stat-64': {
    name: 'Vega',
    description: 'Samples up to 64 possible deals to estimate points from bids and late plays.',
  },
  'stat-256': {
    name: 'Atlas',
    description: 'Samples up to 256 possible deals. Decisions may take longer.',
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

export type StepCommand = 'stepLeft' | 'stepRight';
export type DodgeCommand = 'dodgeLeft' | 'dodgeRight';
export type AimedAttack = `attack${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

export const COMMANDS = [
  'stepLeft',
  'stepRight',
  'wait',
  'attack',
  'attack1',
  'attack2',
  'attack3',
  'attack4',
  'attack5',
  'attack6',
  'attack7',
  'attack8',
  'drone',
  'heavyCannon',
  // Raise the barrier of the red ship or the olive ship, or put it away.
  'barrier',
  'burst',
  // The ship picks the safer side by itself. The other two say which side it picked.
  'dodge',
  'dodgeLeft',
  'dodgeRight',
] as const;
export type Command = (typeof COMMANDS)[number];

/** Anything that decides what a ship does next: a player or an AI. */
export interface Pilot {
  nextCommand(): Command | null;
}

export type FireCommand = 'attack' | AimedAttack | 'drone';

/** Commands that share the fire interval of the ship. The heavy cannon has its own cooldown. */
export function isFire(command: Command): command is FireCommand {
  return command.startsWith('attack') || command === 'drone';
}

/** Commands that undo themselves when given twice, so holding a key must not repeat them. */
export function isToggle(command: Command): command is 'barrier' {
  return command === 'barrier';
}

/** Commands that share the dodge interval of the red ship. */
export function isDodge(command: Command): command is 'dodge' | DodgeCommand {
  return command.startsWith('dodge');
}

export function isStep(command: Command): command is StepCommand {
  return command === 'stepLeft' || command === 'stepRight';
}

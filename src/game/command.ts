export type StepCommand = 'stepLeft' | 'stepRight';
export type DodgeCommand = 'avoidLeft' | 'avoidRight';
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
  'funnel',
  'megaCannon',
  // Raise the barrier of Red Comet or Olive Tank, or put it away.
  'barrier',
  'guard',
  'fullBurst',
  // The ship picks the safer side by itself. The other two say which side it picked.
  'avoid',
  'avoidLeft',
  'avoidRight',
] as const;
export type Command = (typeof COMMANDS)[number];

/** Anything that decides what a ship does next: a player or an AI. */
export interface Pilot {
  nextCommand(): Command | null;
}

export type FireCommand = 'attack' | AimedAttack | 'funnel';

/** Commands that share the fire interval of the ship. The mega cannon has its own cooldown. */
export function isFire(command: Command): command is FireCommand {
  return command.startsWith('attack') || command === 'funnel';
}

/** Commands that undo themselves when given twice, so holding a key must not repeat them. */
export function isToggle(command: Command): command is 'barrier' | 'guard' {
  return command === 'barrier' || command === 'guard';
}

/** Commands that share the dodge interval of Red Comet. */
export function isDodge(command: Command): command is 'avoid' | DodgeCommand {
  return command.startsWith('avoid');
}

export function isStep(command: Command): command is StepCommand {
  return command === 'stepLeft' || command === 'stepRight';
}

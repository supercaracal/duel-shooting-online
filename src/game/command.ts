export type StepCommand = 'stepLeft' | 'stepRight';
export type AimedAttack = `attack${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;
export type Command =
  | StepCommand
  | AimedAttack
  | 'wait'
  | 'attack'
  | 'funnel'
  | 'megaCannon'
  | 'barrier'
  | 'avoid';

/** Anything that decides what a ship does next: a player or an AI. */
export interface Pilot {
  nextCommand(): Command | null;
}

export function isStep(command: Command): command is StepCommand {
  return command === 'stepLeft' || command === 'stepRight';
}

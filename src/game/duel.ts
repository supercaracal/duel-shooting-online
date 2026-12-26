import { type Command, type Pilot, isStep } from './command.ts';
import { type Random, pick } from './random.ts';
import type { Ship, ShipColor } from './ship.ts';

export type Outcome = 'win' | 'lose';

/** Moves both ships and everything they fired by one tick. */
export function moveShips(ship: Ship, enemy: Ship): void {
  ship.move();
  enemy.move();
  ship.moveWeapons(enemy);
  enemy.moveWeapons(ship);
}

/** Any command other than a step stops the ship. */
export function giveCommand(
  ship: Ship,
  target: Ship,
  command: Command | null,
  halting = command,
): void {
  if (command) ship.execute(command, target);
  if (halting && !isStep(halting)) ship.halt();
}

/** A duel seen from the lower ship. It advances only when tick is called. */
export class Duel {
  readonly ship: Ship;
  readonly enemy: Ship;
  readonly #pilots: { ship: Pilot; enemy: Pilot };
  readonly #isDemo: boolean;

  constructor(
    ships: { ship: Ship; enemy: Ship },
    pilots: { ship: Pilot; enemy: Pilot },
    { isDemo = false } = {},
  ) {
    this.ship = ships.ship;
    this.enemy = ships.enemy;
    this.#pilots = pilots;
    this.#isDemo = isDemo;
  }

  /** Null while the duel is in progress. It is a loss if both ships go down at once. */
  get outcome(): Outcome | null {
    if (this.ship.hitPoint === 0) return 'lose';
    if (this.enemy.hitPoint === 0) return 'win';
    return null;
  }

  tick(): void {
    if (this.outcome) return;
    moveShips(this.ship, this.enemy);
    if (this.outcome) return;

    const { ship, enemy } = this.#pilots;
    const shipCommand = ship.nextCommand();
    const enemyCommand = enemy.nextCommand();
    if (this.#isDemo) {
      // The demo has always asked each pilot twice per tick: the first answer can only halt
      // the ship and the second one is executed. This gives the demo its faster pace.
      giveCommand(this.ship, this.enemy, ship.nextCommand(), shipCommand);
      giveCommand(this.enemy, this.ship, enemy.nextCommand(), enemyCommand);
    } else {
      giveCommand(this.ship, this.enemy, shipCommand);
      giveCommand(this.enemy, this.ship, enemyCommand);
    }
  }
}

export function pickShipColors(random: Random): { ship: ShipColor; enemy: ShipColor } {
  const colors = ['white', 'red', 'navy'] as const;
  const ship = pick(random, colors);
  let enemy = pick(random, colors);
  while (enemy === ship) enemy = pick(random, colors);
  return { ship, enemy };
}

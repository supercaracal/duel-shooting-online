import { isDodge, isFire } from '../game/command.ts';
import { LivingDrone } from '../game/living-drone.ts';
import { OliveShip, RedShip, Ship, type ShipColor, WhiteShip, createShip } from '../game/ship.ts';
import type { ShipAction, ShipState } from '../game/sync.ts';
import { RateLimiter } from './rate-limiter.ts';

const TICK_MSEC = 16;
/** Clocks differ a little. */
const TOLERANCE = 0.8;
/** A bad network can hold actions back and then deliver them all at once. */
const MAX_DELAY_MSEC = 10_000;

function limitTo(ticks: number): RateLimiter {
  const intervalMsec = ticks * TICK_MSEC * TOLERANCE;
  return new RateLimiter(intervalMsec, Math.ceil(MAX_DELAY_MSEC / intervalMsec));
}

/** Ticks of firing that a burst has when it starts. */
const BURST_TICKS = (OliveShip.BURST_ROWS - 1) * OliveShip.BURST_INTERVAL + 1;

type OliveState = NonNullable<ShipState['olive']>;

function burstTicksLeft({ burstRows, burstWait }: OliveState): number {
  return burstRows === 0 ? 0 : (burstRows - 1) * OliveShip.BURST_INTERVAL + burstWait + 1;
}

/** Whether the rows of a burst only run out, as there is one state per tick at most. */
function isFairBurst(olive: OliveState, last: ShipAction | undefined): boolean {
  const before = last?.state.olive;
  const hasStarted = last?.command === 'burst' && before?.burstCooldown === 0;
  const most = hasStarted ? BURST_TICKS : before ? burstTicksLeft(before) : 0;
  const ticks = burstTicksLeft(olive);
  if (ticks === 0 || ticks < most) return true;
  // Before the first row, it waits until all drones are in place.
  const isLiningUp = ticks === BURST_TICKS && olive.drones.some(({ isOnStation }) => !isOnStation);
  return ticks === most && isLiningUp;
}

/** Whether the drones of the olive ship shoot only when told to, and are refilled only at home. */
function isFairDrones({ drones }: OliveState, last: ShipAction | undefined): boolean {
  const hasCommanded = last?.command === 'drone' && last.state.reload === 0;
  return drones.every(({ shotDelay, ammo, phase, isOnStation }, index) => {
    const before = last?.state.olive?.drones[index];
    // A returning drone has just left its place around the ship, where it may have been refilled.
    const isRefillable = phase === 'stored' || phase === 'returning' || isOnStation;
    if (ammo > (before?.ammo ?? LivingDrone.MAX_AMMO) && !isRefillable) return false;
    if (shotDelay === null) return true;
    const delayBefore = before?.shotDelay ?? null;
    if (delayBefore === null) return hasCommanded;
    return shotDelay < delayBefore && ammo === before?.ammo;
  });
}

/**
 * Finds actions of one player in a duel that the game never sends.
 * It does not see the bullets, so it cannot tell whether a ship should have been hit.
 */
export class Referee {
  #hitPoint = Ship.MAX_HIT_POINT;
  readonly #shots: RateLimiter;
  readonly #dodges = limitTo(RedShip.DODGE_INTERVAL);
  readonly #heavyCannons = limitTo(WhiteShip.HEAVY_CANNON_COOLDOWN);
  readonly #bursts = limitTo(OliveShip.BURST_COOLDOWN);
  readonly #droneRefills = limitTo(RedShip.DRONE_COOLDOWN);
  #lastAction: ShipAction | undefined;

  constructor(color: ShipColor) {
    this.#shots = limitTo(createShip(color, false).fireInterval);
  }

  isFair(action: ShipAction): boolean {
    const { command, state } = action;
    const last = this.#lastAction;
    this.#lastAction = action;

    // Nothing repairs a ship.
    if (state.hitPoint > this.#hitPoint) return false;
    this.#hitPoint = state.hitPoint;

    // The opponent's copy of the ship shoots with what the state says, so that is checked too.
    if (state.red && !this.#isFairAmmo(state.red, last)) return false;
    if (state.olive && !(isFairBurst(state.olive, last) && isFairDrones(state.olive, last))) {
      return false;
    }

    // Commands that are given too early have no effect, so they do not count.
    if (isFire(command)) {
      const isEmpty = command === 'drone' && state.red?.droneAmmo === 0;
      return state.reload > 0 || isEmpty || this.#shots.use();
    }
    if (isDodge(command)) return state.red?.dodgeCooldown !== 0 || this.#dodges.use();
    if (command === 'heavyCannon') {
      return state.white?.heavyCannonCooldown !== 0 || this.#heavyCannons.use();
    }
    if (command === 'burst') return state.olive?.burstCooldown !== 0 || this.#bursts.use();
    return true;
  }

  /** The red ship's drones lose ammo with every attack and are refilled only once it is used up. */
  #isFairAmmo({ droneAmmo }: NonNullable<ShipState['red']>, last: ShipAction | undefined): boolean {
    const before = last?.state.red;
    if (!before) return true;
    const hasAttacked =
      last.command === 'drone' &&
      last.state.reload === 0 &&
      before.droneAmmo > 0 &&
      before.drones.length === RedShip.MAX_DRONES;
    const most = before.droneAmmo - (hasAttacked ? 1 : 0);
    return droneAmmo <= most || (most === 0 && this.#droneRefills.use());
  }
}

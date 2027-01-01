import { isDodge, isFire } from '../game/command.ts';
import { OliveShip, RedShip, Ship, type ShipColor, WhiteShip, createShip } from '../game/ship.ts';
import type { ShipAction } from '../game/sync.ts';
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

  constructor(color: ShipColor) {
    this.#shots = limitTo(createShip(color, false).fireInterval);
  }

  isFair({ command, state }: ShipAction): boolean {
    // Nothing repairs a ship.
    if (state.hitPoint > this.#hitPoint) return false;
    this.#hitPoint = state.hitPoint;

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
}

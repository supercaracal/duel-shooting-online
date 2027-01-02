import type { ShipColor } from '../game/ship.ts';

/** Why a player was thrown out. */
export type ExpelReason = 'flood' | 'unfair' | 'silent' | 'idle' | 'too_large';

export interface LoggedPlayer {
  /** Tells apart players who share an address. Starts over when the server restarts. */
  readonly player: string;
  readonly address: string | undefined;
  readonly ship: ShipColor;
}

export type LogEvent =
  | { event: 'refuse'; status: number; address: string | undefined }
  | ({ event: 'join' } & LoggedPlayer)
  | ({ event: 'leave' } & LoggedPlayer)
  | ({ event: 'expel'; reason: ExpelReason } & LoggedPlayer)
  | { event: 'duel_start'; duel: string; players: [LoggedPlayer, LoggedPlayer] }
  | {
      event: 'duel_end';
      duel: string;
      winner: LoggedPlayer;
      loser: LoggedPlayer;
      /** The server cannot tell a sunk ship from a player who left, or whose network failed. */
      reason: 'left' | ExpelReason;
      /** As of the loser's last action, which is before the final hit. */
      loserHitPoint: number | undefined;
      seconds: number;
    };

export type Log = (event: LogEvent) => void;

/** What no normal player causes, or keeps players out, is a warning. */
function toLevel(event: LogEvent): 'info' | 'warn' {
  if (event.event === 'refuse') return 'warn';
  if (event.event !== 'expel') return 'info';
  return event.reason === 'silent' || event.reason === 'idle' ? 'info' : 'warn';
}

/** One line of JSON per event, which every platform can collect. */
export const logToConsole: Log = (event) => {
  console.log(JSON.stringify({ time: new Date().toISOString(), level: toLevel(event), ...event }));
};

/**
 * The list of logs in the dashboard of Cloudflare shows only the level and the message, and adds
 * the time itself. The other fields are for filters.
 */
export const logToCloudflare: Log = (event) => {
  const level = toLevel(event);
  console[level](JSON.stringify({ level, message: JSON.stringify(event), ...event }));
};

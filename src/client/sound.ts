import attack from '../../assets/audio/attack.mp3';
import barrier from '../../assets/audio/barrier.mp3';
import barrierBreak from '../../assets/audio/barrier_breaking.mp3';
import avoid from '../../assets/audio/dodge.mp3';
import droneAttack from '../../assets/audio/drone_attack.mp3';
import droneLaunch from '../../assets/audio/drone_launch.mp3';
import heavyCannon from '../../assets/audio/heavy_cannon.mp3';
import hit from '../../assets/audio/hit.mp3';
import lose from '../../assets/audio/lose.mp3';
import machineGun from '../../assets/audio/machine_gun.mp3';
import type { ShipEvent } from '../game/ship.ts';

type SoundName = ShipEvent['type'];

/** The files are about equally loud, but the sounds of the drones stand out. */
const DRONE_VOLUME = 0.5;
/** How long rapid fire waits before the sound of the shot starts over. */
const ATTACK_PROTECTED_SECONDS = 0.5;
/** Longer than a burst, so that its rows share one set of sounds. */
const BURST_PROTECTED_SECONDS = 0.5;
/** A burst plays three sounds at once. At full volume, their sum would distort. */
const BURST_VOLUME = 0.7;

/**
 * A sound never overlaps itself. Playing it again starts it over,
 * but does nothing if less than `protectedSeconds` of it have played.
 */
function loadSound(
  url: string,
): (options?: { volume?: number; protectedSeconds?: number }) => void {
  const audio = new Audio(url);
  return ({ volume = 1, protectedSeconds = 0 } = {}) => {
    if (!audio.paused && audio.currentTime < protectedSeconds) return;
    audio.volume = volume;
    audio.currentTime = 0;
    // Browsers block sound until the user interacts with the page. Until then, the game is silent.
    audio.play().catch(() => undefined);
  };
}

export function loadSounds(): (name: SoundName) => void {
  const playAttack = loadSound(attack);
  const playMachineGun = loadSound(machineGun);
  const playDroneLaunch = loadSound(droneLaunch);
  const playDroneAttack = loadSound(droneAttack);
  const playHeavyCannon = loadSound(heavyCannon);
  const sounds: Record<SoundName, () => void> = {
    barrier: loadSound(barrier),
    barrierBreak: loadSound(barrierBreak),
    attack: () => playAttack({ protectedSeconds: ATTACK_PROTECTED_SECONDS }),
    machineGun: () => playMachineGun({ protectedSeconds: ATTACK_PROTECTED_SECONDS }),
    droneLaunch: () => playDroneLaunch({ volume: DRONE_VOLUME }),
    droneAttack: () => playDroneAttack({ volume: DRONE_VOLUME }),
    burst: () => {
      const options = { volume: BURST_VOLUME, protectedSeconds: BURST_PROTECTED_SECONDS };
      playAttack(options);
      playDroneAttack(options);
      playHeavyCannon(options);
    },
    hit: loadSound(hit),
    lose: loadSound(lose),
    heavyCannon: playHeavyCannon,
    avoid: loadSound(avoid),
  };
  return (name) => sounds[name]();
}

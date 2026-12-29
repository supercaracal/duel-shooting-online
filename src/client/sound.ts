import barrier from '../../assets/audio/at_field.mp3';
import attack from '../../assets/audio/attack.mp3';
import funnelGo from '../../assets/audio/funnel1.mp3';
import funnelAttack from '../../assets/audio/funnel2.mp3';
import hit from '../../assets/audio/hit.mp3';
import lose from '../../assets/audio/lose.mp3';
import machineGun from '../../assets/audio/machine_gun.mp3';
import megaCannon from '../../assets/audio/mega.mp3';
import avoid from '../../assets/audio/newtype.mp3';
import type { ShipEvent } from '../game/ship.ts';

type SoundName = ShipEvent['type'];

/** The files are about equally loud, but the sounds of the funnels stand out. */
const FUNNEL_VOLUME = 0.5;
/** How long rapid fire waits before the sound of the shot starts over. */
const ATTACK_PROTECTED_SECONDS = 0.5;
/** Longer than a full burst, so that its rows share one set of sounds. */
const BURST_PROTECTED_SECONDS = 0.5;
/** A full burst plays three sounds at once. At full volume, their sum would distort. */
const BURST_VOLUME = 0.7;

/**
 * A sound never overlaps itself. Playing it again starts it over,
 * but does nothing if less than `protectedSeconds` of it have played.
 */
function loadSound(url: string): (options?: { volume?: number; protectedSeconds?: number }) => void {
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
  const playFunnelGo = loadSound(funnelGo);
  const playFunnelAttack = loadSound(funnelAttack);
  const playMegaCannon = loadSound(megaCannon);
  const sounds: Record<SoundName, () => void> = {
    barrier: loadSound(barrier),
    attack: () => playAttack({ protectedSeconds: ATTACK_PROTECTED_SECONDS }),
    machineGun: () => playMachineGun({ protectedSeconds: ATTACK_PROTECTED_SECONDS }),
    funnelGo: () => playFunnelGo({ volume: FUNNEL_VOLUME }),
    funnelAttack: () => playFunnelAttack({ volume: FUNNEL_VOLUME }),
    fullBurst: () => {
      const options = { volume: BURST_VOLUME, protectedSeconds: BURST_PROTECTED_SECONDS };
      playAttack(options);
      playFunnelAttack(options);
      playMegaCannon(options);
    },
    hit: loadSound(hit),
    lose: loadSound(lose),
    megaCannon: playMegaCannon,
    avoid: loadSound(avoid),
  };
  return (name) => sounds[name]();
}

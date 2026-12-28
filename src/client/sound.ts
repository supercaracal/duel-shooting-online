import barrier from '../../assets/audio/at_field.mp3';
import attack from '../../assets/audio/attack.mp3';
import funnelGo from '../../assets/audio/funnel1.mp3';
import funnelAttack from '../../assets/audio/funnel2.mp3';
import hit from '../../assets/audio/hit.mp3';
import lose from '../../assets/audio/lose.mp3';
import megaCannon from '../../assets/audio/mega.mp3';
import avoid from '../../assets/audio/newtype.mp3';
import { OliveShip, type ShipEvent } from '../game/ship.ts';

type SoundName = ShipEvent['type'];

/** Enough to hear over half a second of each shot at the highest rate of fire. */
const ATTACK_COPIES = 5;
/** Keeps the overlapping shots from distorting. */
const ATTACK_VOLUME = 0.7;
const FUNNEL_ATTACK_VOLUME = 0.7;

/** With several copies, a sound can start again without cutting off the previous ones. */
function loadSound(url: string, { copies = 1, volume = 1 } = {}): () => void {
  const audios = Array.from({ length: copies }, () => new Audio(url));
  for (const audio of audios) audio.volume = volume;
  let next = 0;
  return () => {
    const audio = audios[next];
    if (!audio) return;
    next = (next + 1) % copies;
    audio.currentTime = 0;
    // Browsers block sound until the user interacts with the page. Until then, the game is silent.
    audio.play().catch(() => undefined);
  };
}

export function loadSounds(): (name: SoundName) => void {
  const playBurstAttack = loadSound(attack, { copies: OliveShip.BURST_ROWS });
  const playBurstFunnels = loadSound(funnelAttack, {
    copies: OliveShip.BURST_ROWS,
    volume: FUNNEL_ATTACK_VOLUME,
  });
  const sounds: Record<SoundName, () => void> = {
    barrier: loadSound(barrier),
    attack: loadSound(attack, { copies: ATTACK_COPIES, volume: ATTACK_VOLUME }),
    funnelGo: loadSound(funnelGo),
    funnelAttack: loadSound(funnelAttack, { volume: FUNNEL_ATTACK_VOLUME }),
    fullBurst: () => {
      playBurstAttack();
      playBurstFunnels();
    },
    hit: loadSound(hit),
    lose: loadSound(lose),
    megaCannon: loadSound(megaCannon),
    avoid: loadSound(avoid),
  };
  return (name) => sounds[name]();
}

import barrier from '../../assets/audio/at_field.mp3';
import attack from '../../assets/audio/attack.mp3';
import funnelGo from '../../assets/audio/funnel1.mp3';
import funnelAttack from '../../assets/audio/funnel2.mp3';
import hit from '../../assets/audio/hit.mp3';
import lose from '../../assets/audio/lose.mp3';
import megaCannon from '../../assets/audio/mega.mp3';
import avoid from '../../assets/audio/newtype.mp3';
import type { ShipEvent } from '../game/ship.ts';

type SoundName = ShipEvent['type'];

export function loadSounds(): (name: SoundName) => void {
  const sounds: Record<SoundName, HTMLAudioElement> = {
    barrier: new Audio(barrier),
    attack: new Audio(attack),
    funnelGo: new Audio(funnelGo),
    funnelAttack: new Audio(funnelAttack),
    hit: new Audio(hit),
    lose: new Audio(lose),
    megaCannon: new Audio(megaCannon),
    avoid: new Audio(avoid),
  };
  return (name) => {
    const audio = sounds[name];
    audio.currentTime = 0;
    // Browsers block sound until the user interacts with the page. Until then, the game is silent.
    audio.play().catch(() => undefined);
  };
}

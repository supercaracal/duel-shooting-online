# Design

## Rendering

- The field is drawn with DOM elements, not with Canvas.
- Ships, bullets, drones and barriers are styled from TypeScript, in `src/client/sprites.ts`. A version styled with CSS was tried and dropped. `src/client/style.css` is only for the page around them, such as the menu, the chat and the manual.

## Game logic

- `src/game/` knows nothing about the DOM. The browser, the game server and the tests all use it.
- It runs in fixed coordinates (`src/game/field.ts`). Only the display is scaled to the window.
- It advances in ticks of 16 ms, so the speed of the game does not depend on the refresh rate.
- The upper and the lower ship follow the same rules. Neither side may have an advantage.
- Players and AIs control a ship through the same commands (`src/game/command.ts`).

## Sound

- Only the actions and the state of the player's own ship make sounds. The enemy is silent.
- Sounds must not strain the speakers:
  - A sound never overlaps itself. Playing it again starts it over. Rapid fire and bursts let it play for a moment first.
  - When several sounds play at once, turn them down so that their sum does not distort.
- Even out the loudness in the audio files first. Then adjust the volume of each sound in `src/client/sound.ts`.

## Page

- All modes are on one page with a menu.
- Everything can be done without a mouse. Every new screen needs the arrow keys, Enter and Esc.
- The manual is folded, with one ship open at a time, so that it does not make the page scroll.

## Names

- Ships are named after colors, and weapons have generic names such as "drone" and "heavy cannon". Do not use names that hint at existing works, in the code and file names either.

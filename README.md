# Duel Shooting Online

[![CI](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml/badge.svg)](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml)

## What's this?

This is a shooting game you can play in your browser.

## Playground

- [Demo Mode](https://supercaracal.github.io/duel-shooting-online/)
- [Offline Mode](https://supercaracal.github.io/duel-shooting-online/offline.html)
- [Training Mode](https://supercaracal.github.io/duel-shooting-online/training.html)
- Online Mode is not hosted at the moment, but you can play it locally.

Press Esc to pause and resume the demo, offline and training modes.

## Rating

The demo and offline modes rate every duel from the point of view of the lower ship.

```
Accuracy = hits on the enemy / shots of your ship
Evasion  = 1 - hits on your ship / shots of the enemy
Score    = 100 * Accuracy + 40 * Evasion + (if you win) max(10, 50 - seconds / 3)
```

| Rank | Score      |
| ---- | ---------- |
| A    | 90 to 100  |
| B    | 75 to 89   |
| C    | 60 to 74   |
| D    | 45 to 59   |
| E    | 44 or less |

- The score is at most 100.
- A shot stopped by a barrier is a miss.

## Development

```
$ git clone https://github.com/supercaracal/duel-shooting-online.git
$ cd duel-shooting-online
$ npm install
```

```
# Play all modes, including the online mode
$ npm run build
$ npm start
# Demo mode:     http://localhost:8080/
# Offline mode:  http://localhost:8080/offline.html
# Training mode: http://localhost:8080/training.html
# Online mode:   http://localhost:8080/online.html (open it in two windows and choose a ship in each)
```

```
# Development servers (reload on changes)
$ npm run dev        # All pages: http://localhost:5173/
$ npm run dev:server # Game server (only needed for the online mode)
```

```
$ npm run format
$ npm run lint
$ npm run typecheck
$ npm test
```

Every push to `master` deploys the demo, offline and training modes to GitHub Pages.

## Ships

| Ship        | Firepower | Coverage | Defense |
| ----------- | --------- | -------- | ------- |
| Snow White  | ★★★★☆     | ★★★☆☆    | ★★☆☆☆   |
| Rose Red    | ★★★☆☆     | ★★☆☆☆    | ★★★★☆   |
| Dark Navy   | ★★☆☆☆     | ★★★★★    | ★★☆☆☆   |
| Olive Green | ★★★★★     | ★★★★☆    | ★★★★★   |

- Firepower: how many bullets it can send at an enemy in front of it. Every bullet does the same damage.
- Coverage: how much of the field its attacks can reach from one place.
- Defense: barriers and dodging. Every ship can take the same number of hits.

### Snow White

![Snow White](assets/images/white-ship.svg)

| Action     | Keyboard    | Mouse or Touch |
| ---------- | ----------- | -------------- |
| Move Right | Right Arrow | Lower right    |
| Move Left  | Left Arrow  | Lower left     |
| Wait       | Down Arrow  | Lower center   |
| Attack 1   | A           | Upper left     |
| Attack 2   | S           | Upper center   |
| Attack 3   | D           | Upper right    |

- Attack 1 and 2: hold to repeat.
- Any attack stops the ship.

### Rose Red

![Rose Red](assets/images/red-ship.svg)

| Action     | Keyboard    | Mouse or Touch |
| ---------- | ----------- | -------------- |
| Move Right | Right Arrow | Lower right    |
| Move Left  | Left Arrow  | Lower left     |
| Dodge      | Down Arrow  | Lower center   |
| Barrier    | Up Arrow    | Upper right    |
| Attack 1   | A           | Upper left     |
| Attack 2   | S           | Upper center   |

- Attack 1 and 2: hold to repeat.
- Attack 2: the drones need one second to reload after five attacks.
- Dodge: hold to repeat, about ten times a second.
- Barrier: press again to put it away. It recovers only once it is broken, not when you put it away.
- Any action other than moving stops the ship.

### Dark Navy

![Dark Navy](assets/images/navy-ship.svg)

| Action       | Keyboard    | Mouse or Touch |
| ------------ | ----------- | -------------- |
| Move Right   | Right Arrow | Right area     |
| Move Left    | Left Arrow  | Left area      |
| Main Attack  | Up Arrow    | Middle area    |
| Sub Attack 1 | A           | Not available  |
| Sub Attack 2 | S           | Not available  |
| Sub Attack 3 | D           | Not available  |
| Sub Attack 4 | F           | Not available  |
| Sub Attack 5 | Z           | Not available  |
| Sub Attack 6 | X           | Not available  |
| Sub Attack 7 | C           | Not available  |
| Sub Attack 8 | V           | Not available  |

- All attacks: hold to repeat.
- Any attack stops the ship.

### Olive Green

![Olive Green](assets/images/olive-ship.svg)

| Action     | Keyboard    | Mouse or Touch |
| ---------- | ----------- | -------------- |
| Move Right | Right Arrow | Lower right    |
| Move Left  | Left Arrow  | Lower left     |
| Barrier    | Up Arrow    | Lower center   |
| Wait       | Down Arrow  | Not available  |
| Attack 1   | A           | Upper left     |
| Attack 2   | S           | Upper center   |
| Attack 3   | D           | Upper right    |

- Attack 1: hold to repeat.
- Attack 2: the first press sends out four drones. After that, each press makes them shoot, up to five times. Hold to repeat.
- Attack 3: fires together with the drones, and needs about four seconds between uses.
- Barrier: raises a double barrier. Press again to put it away. It recovers only once it is broken, not when you put it away.
- Any action other than moving stops the ship.

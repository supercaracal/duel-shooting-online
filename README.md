# Duel Shooting Online

[![CI](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml/badge.svg)](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml)

## What's this?

This is a shooting game you can play in your browser.

## Playground

https://supercaracal.github.io/duel-shooting-online/

| Mode     | What you do                             |
| -------- | --------------------------------------- |
| Demo     | Watch the computer fight itself         |
| Training | Practice on an enemy that never attacks |
| Offline  | Fight against the computer              |
| Online   | Fight against another player            |

You can play without a mouse.

| Key        | In the menus | In a duel                                         |
| ---------- | ------------ | ------------------------------------------------- |
| Arrow keys | Move         | See [Ships](#ships)                               |
| Enter      | Choose       | Write and send a chat message in the online mode  |
| Esc        | Go back      | Pause, or ask whether to leave in the online mode |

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
$ npm run build
$ npm start
# Open http://localhost:8080/ (in two windows for the online mode)
```

```
# Development servers (reload on changes)
$ npm run dev        # The page: http://localhost:5173/
$ npm run dev:server # Game server (only needed for the online mode)
```

The menu offers the online mode only if the game server answers. The page looks for it at its own address by default. `npm run dev` passes these requests on to the game server at port 8080.

To play with others on your network, run `npm start` and open the game at the address of your computer instead of `localhost`.

The page and the game server can also be on different hosts.

| Environment variable | Used by         | Default             | Description                                                         |
| -------------------- | --------------- | ------------------- | ------------------------------------------------------------------- |
| `ONLINE_SERVER_URL`  | `npm run build` | Address of the page | Where the page looks for the game server                            |
| `ALLOWED_ORIGINS`    | `npm start`     | None                | Other websites whose pages may use the game server, split by commas |
| `PORT`               | `npm start`     | 8080                | Port of the server                                                  |

```
$ ONLINE_SERVER_URL=https://game.example.com npm run build
$ ALLOWED_ORIGINS=https://supercaracal.github.io npm start
```

```
$ npm run format
$ npm run lint
$ npm run typecheck
$ npm test
```

The game server protects itself with these limits.

| Limit                        | Value        | What happens                          |
| ---------------------------- | ------------ | ------------------------------------- |
| Connections                  | 100          | More are refused                      |
| Connections per IP address   | 10           | More are refused (only on Cloudflare) |
| Messages per second          | 30           | The player is disconnected and loses  |
| Time without doing anything  | 10 minutes   | The player is disconnected            |
| Impossible repairs and shots | Not accepted | The player is disconnected and loses  |

The duel itself runs in the browsers, so the server cannot find every way to cheat, such as a ship that never takes damage.

## Deployment

Every push to `master` deploys the game server to Cloudflare Workers and the page to GitHub Pages, in parallel. Duels in progress end when the game server is replaced.

| Setting                 | Environment    | Kind     | Value                                                       |
| ----------------------- | -------------- | -------- | ----------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | `cloudflare`   | Secret   | Token made from the template "Edit Cloudflare Workers"      |
| `CLOUDFLARE_ACCOUNT_ID` | `cloudflare`   | Secret   | ID of the Cloudflare account                                |
| `ONLINE_SERVER_URL`     | `github-pages` | Variable | `https://duel-shooting-online.<your subdomain>.workers.dev` |

- `wrangler.jsonc` has the settings of the game server, such as `ALLOWED_ORIGINS`.
- Only `src/server/cloudflare.ts` depends on Cloudflare. `npm start` runs the same game server on Node.js.

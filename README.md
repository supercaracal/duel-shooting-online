# Duel Shooting Online

[![CI](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml/badge.svg)](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml)

## What's this?

This is a shooting game. You can play on your browser.

## Playground

* [Demo Mode](https://supercaracal.github.io/duel-shooting-online/)
* [Offline Mode](https://supercaracal.github.io/duel-shooting-online/offline.html)
* Online Mode is not hosted at the moment, but you can play it on your machine.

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
# Demo mode:    http://localhost:8080/
# Offline mode: http://localhost:8080/offline.html
# Online mode:  http://localhost:8080/online.html (open it in two windows)
```

```
# Development servers, which reload on changes
$ npm run dev        # All pages: http://localhost:5173/
$ npm run dev:server # Game server, which only the online mode needs
```

```
$ npm run lint
$ npm run typecheck
$ npm test
```

Every push to `master` deploys the demo and offline modes to GitHub Pages.

## Ships

### White Demon

![White Demon](assets/images/white-demon.gif)

| Action     | Keyboard     | Mouse or Touch    |
|------------|--------------|-------------------|
| Move Right | Cursor Right | Lower part right  |
| Move Left  | Cursor Left  | Lower part left   |
| Wait       | Cursor Down  | Lower part center |
| Attack1    | Cursor Up    | Upper part center |
| Attack2    | F            | Upper part left   |
| Attack3    | M            | Upper part right  |

### Red Comet

![Red Comet](assets/images/red-comet.gif)

| Action     | Keyboard     | Mouse or Touch    |
|------------|--------------|-------------------|
| Move Right | Cursor Right | Lower part right  |
| Move Left  | Cursor Left  | Lower part left   |
| Avoid      | N            | Lower part center |
| Attack1    | Cursor Up    | Upper part center |
| Attack2    | F            | Upper part left   |
| Barrier    | I            | Upper part right  |

### Dark Emperor

![Dark Emperor](assets/images/dark-emperor.gif)

| Action      | Keyboard     | Mouse or Touch    |
|-------------|--------------|-------------------|
| Move Right  | Cursor Right | Right area        |
| Move Left   | Cursor Left  | Left area         |
| Attack Main | Cursor Up    | Middle area       |
| Attack Sub1 | A            | unsupported       |
| Attack Sub2 | S            | unsupported       |
| Attack Sub3 | D            | unsupported       |
| Attack Sub4 | F            | unsupported       |
| Attack Sub5 | Z            | unsupported       |
| Attack Sub6 | X            | unsupported       |
| Attack Sub7 | C            | unsupported       |
| Attack Sub8 | V            | unsupported       |

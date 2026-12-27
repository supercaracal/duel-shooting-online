# Duel Shooting Online

[![CI](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml/badge.svg)](https://github.com/supercaracal/duel-shooting-online/actions/workflows/ci.yml)

## What's this?

This is a shooting game you can play in your browser.

## Playground

* [Demo Mode](https://supercaracal.github.io/duel-shooting-online/)
* [Offline Mode](https://supercaracal.github.io/duel-shooting-online/offline.html)
* Online Mode is not hosted at the moment, but you can play it locally.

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
# Development servers (reload on changes)
$ npm run dev        # All pages: http://localhost:5173/
$ npm run dev:server # Game server (only needed for the online mode)
```

```
$ npm run lint
$ npm run typecheck
$ npm test
```

Every push to `master` deploys the demo and offline modes to GitHub Pages.

### LLM vs LLM

```
# Not needed for "bot". ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
$ ant auth login   # or set ANTHROPIC_API_KEY
$ npm run arena -- claude-haiku-5-5 claude-sonnet-5-6 --colors white,red --seconds 60
$ npm run dev  # Watch it: http://localhost:5173/replay.html
```

With `--claude-code`, the models are asked through `claude -p`, which uses the login and the usage
limits of Claude Code instead of an API key.

The game is paused while the models think, and the replay page can play it in slow motion. Every 0.2
seconds of game time takes one request per model, so start with a short match to see what it costs.

## Ships

Hold an attack key, or keep pressing the field, to fire repeatedly. A ship stops moving when it attacks.
Holding dodge repeats it too, about ten times a second.

### White Demon

![White Demon](assets/images/white-demon.gif)

| Action     | Keyboard    | Mouse or Touch |
|------------|-------------|----------------|
| Move Right | Right Arrow | Lower right    |
| Move Left  | Left Arrow  | Lower left     |
| Wait       | Down Arrow  | Lower center   |
| Attack 1   | Up Arrow    | Upper center   |
| Attack 2   | F           | Upper left     |
| Attack 3   | M           | Upper right    |

### Red Comet

![Red Comet](assets/images/red-comet.gif)

| Action     | Keyboard    | Mouse or Touch |
|------------|-------------|----------------|
| Move Right | Right Arrow | Lower right    |
| Move Left  | Left Arrow  | Lower left     |
| Dodge      | N           | Lower center   |
| Attack 1   | Up Arrow    | Upper center   |
| Attack 2   | F           | Upper left     |
| Barrier    | I           | Upper right    |

### Dark Emperor

![Dark Emperor](assets/images/dark-emperor.gif)

| Action       | Keyboard    | Mouse or Touch |
|--------------|-------------|----------------|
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

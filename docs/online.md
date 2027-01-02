# Online mode

The README has the settings, the limits and the steps of the deployment. This page is about the reasons behind them.

## How a duel works

- The duel runs in the browsers. Each one simulates both ships, but decides only about its own: the loser reports the loss.
- The game server pairs the players, relays their actions, and expels those who send something that the game never sends (`src/server/referee.ts`).
- The duel goes on while a tab is hidden, because the opponent does not wait.
- A duel does not survive a lost connection.

## Hosting

- It has to be free. If that is no longer possible, the public online mode ends.
- The page is on GitHub Pages, and the game server on Cloudflare Workers with a Durable Object. Cloudflare was chosen as a large company that is likely to stay.
- The server must be able to move to another platform at any time. `src/server/game-server.ts` uses nothing that only one platform has. Each platform has a thin layer: `cloudflare.ts` and `node-connections.ts`. `src/server/platforms.test.ts` runs the same tests against both.
- The alternative is Render, which can run the Node.js layer as it is. Its free plan sleeps after 15 minutes and takes about a minute to wake up, so the menu would need a message for that.
- CI deploys the server and the page in parallel, so that a problem with the server does not hold back the page. Everything but the online mode works without the server. While their versions differ, online players may be disconnected. If only one of the two jobs fails, run it again.

## Logs

The game server writes one line of JSON to the console per event (`src/server/log.ts`), so that abuse and problems can be traced afterwards: connections, refusals, expulsions, and the start and end of every duel.

- Locally, the lines appear in the terminal of the server. On Cloudflare, they are in the Workers Logs of the dashboard.
- On Cloudflare, every line also has a `message` with the whole event, because the list in the dashboard shows only `level` and `message`. The other fields stay, so that the logs can be filtered by them.
- Refusals are warnings, and so are expulsions, except for players who were idle or lost the connection.
- The lines contain the IP addresses of the players. Cloudflare keeps them for up to 7 days. Do not copy them to a public place, such as an issue.
- Chat and single actions are not logged.
- On Cloudflare, requests with a wrong path or origin never reach the game server. They only appear in Cloudflare's own log of requests.
- On Cloudflare, the address comes from `CF-Connecting-IP`. On Node.js, it is the address of the socket. `X-Forwarded-For` is ignored, because players can forge it. Behind a reverse proxy, such as the one of `npm run dev`, Node.js therefore logs the address of the proxy.
- All players share one room, so every duel gets its own ID.
- The server only sees that the loser disconnects. It cannot tell a sunk ship from a player who left or lost the connection. The hit points in the log are those of the loser's last action, and only a hint.
- The free plan stops collecting logs for the rest of the day above 0.5 GB, without a charge.

## Left out on purpose

| What                                | Why                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Simulation on the server            | Too much for a free hobby game, although some ways to cheat cannot be found without it                                          |
| Hibernation of the Durable Object   | It would forget the players, and one object that runs all day fits the free plan                                                |
| Alarms of the Durable Object        | Only useful with hibernation                                                                                                    |
| Rate limiting binding of Cloudflare | The request already counts towards the free plan by the time it is checked                                                      |
| Message limit per room              | The limits per player already cap it, and a stricter one would hit innocent players                                             |
| Cloudflare Turnstile                | It would only keep out simple bots, and players would depend on one more external service. Think again if bots become a problem |

Some cheating is accepted, because there is nothing to gain from a win. Think again about a simulation on the server before adding something that makes a win valuable, such as a ranking.

The limits of the free plan can change. Check the [pricing of Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) before changing the hosting.

## Checking changes

Try changes to the network code in a real browser as well. This has found a bug that the tests missed. Cases to cover:

- The development servers (`npm run dev` and `npm run dev:server`)
- `npm start`
- A page on another origin that is allowed
- A page on an origin that is not allowed

## CI

These rules protect against malicious packages and actions. Keep to them when adding a job or an action.

- Actions are pinned to the SHA of a commit.
- Packages are installed with `npm ci --ignore-scripts`.
- Dependabot waits 7 days before it suggests a new version. Security updates do not wait.
- Secrets are in environments that only `master` can use.

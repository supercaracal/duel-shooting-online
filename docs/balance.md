# Balance

Exact numbers are in the code: weapons in `src/game/`, AIs in `src/game/ai.ts`. This page is about the intentions behind them.

## Weapons

The same kind of weapon follows the same rule on every ship. A new weapon takes over the rule of the ship that already has one of its kind.

- Every ship has the same hit points and the same fire interval.
- Every bullet does the same damage, to ships and to barriers.
- A barrier can be put away at any time, but keeps its damage. It recovers only once it is broken. Olive has two layers, each as strong as the barrier of Red.

## Goals

- Rock-paper-scissors: White beats Navy, Navy beats Red, Red beats White. Each of them should win more often, but not always.
- Olive is outside of this cycle and may be stronger than the others.
- A duel between two AIs takes about a minute.
- Ships keep moving across the whole width of the field.
- Barriers are seen in use, because they are part of the character of Red and Olive.

## Change the AIs, not the weapons

When the balance is off, change how the AIs act. Do not change the speed of bullets, the damage or similar values for it.

- All AIs share the same basics: they cross the field, get out of the way of the bullets they notice, and attack whenever they can afford to.
- They differ in how they use their weapons, and in how well they notice bullets at the last moment.
- No AI looks at the kind of ship it is up against.
- To make a ship stronger, give it tactics that suit its weapons, above all a dense barrage. This is better than holding the other ships back.

| Ship  | Tactics                                                                                  |
| ----- | ---------------------------------------------------------------------------------------- |
| White | Chooses its weapons by distance, and drags the heavy cannon across the field             |
| Red   | Attacks with drones from behind its barrier, and dodges while the barrier recovers       |
| Navy  | Attacks from anywhere, with a mix of three shots at once and single shots aimed ahead    |
| Olive | Attacks at every chance, and takes cover behind its barrier for a moment when under fire |

## How to tune an AI

1. Let the AIs fight at least 300 duels per pair, with seeded random numbers (`createRandom` in `src/game/testing.ts`). Swap the sides on every other seed.
2. Use seeds that are far apart, such as `seed * 7919`. The first number of a small seed is close to zero, which favors one side.
3. Try several values, and several constants together. Win rates react strongly and unevenly to small changes.
4. Check the result with other seeds.
5. Check a player who only fires without moving. A barrage easily misses a ship that stands still.
6. Watch the demo with `npm run dev`. Win rates alone do not tell whether a duel is fun to watch or to play.

The tests in `src/game/ai.test.ts` guard the cycle and the movement.

What to know before changing something:

- An AI that dodges perfectly never finishes a duel, because moving sideways alone avoids most bullets.
- If all ships notice fewer bullets, White beats Red. If all notice more, Navy beats White. Only differences between the ships solve this.
- Few bullets are noticed, so their number and spread decide a duel. Holding fire for a better aim makes a ship weaker.

## Tried and rejected

| Idea                                                    | Why not                                                    |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| More damage to barriers by the bullets of Navy          | Navy beat Red almost every time                            |
| Barriers that recover whenever they are away            | Red became too strong with the current AIs                 |
| An all-out mode after 30 seconds, in front of the enemy | The ships stopped moving and traded shots in a narrow band |
| Olive raising its barrier on a fixed schedule           | It should react to the danger instead                      |
| Olive using only a share of its chances to attack       | It is meant to be strong and to go all in                  |

Accepted as it is: the red AI loses to a navy ship that only fires from its corner, because the drones of Red do not reach there. The test for it is skipped on purpose.

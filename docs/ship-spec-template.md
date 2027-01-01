# Ship spec template

What to decide before asking a coding agent for a new ship. Copy the [template](#template), fill it in and hand it over. An [example](#example-olive-green) is at the end.

## Before you start

These rules apply to every ship, so the spec does not repeat them. See [design.md](design.md) and [balance.md](balance.md) for the reasons.

- 100 hit points, 90 x 60 px, and 10 px per tick when moving.
- 8 ticks between shots. Every bullet does the same damage.
- The same kind of weapon follows the same rule on every ship.
- Ships are named after colors, and weapons have generic names.

Useful units:

- A tick is 16 ms, so a second is about 63 ticks.
- The field is 776 x 480 px. A normal bullet flies 10 px per tick, a fast one 15 px.

The ship selection screen has room for four ships. A fifth one needs 880 px in a row, so decide on a new layout as well.

## Template

```markdown
# <Name of the ship>

## Required

### Concept

<One or two sentences. They settle the details that this spec leaves open.>

### Name and colors

- Display name:
- Color ID in the code:
- Ship:
- Number on the ship: <black or white>
- Glow: <same as the ship, or brighter if it hardly stands out from the background, #585858>
- Bullets:
- Drones: <if any>

### Weapons

<Repeat for each weapon.>

#### <Generic name>

- Base: <same as the ... of ..., or new>
- Path: <straight, aimed at the enemy, curved, ...>
- Speed:
- Bullets per shot, and how they are arranged:
- Interval: <the shared fire interval, or its own cooldown>
- Ammo and reload: <number of shots, time, and when it is refilled>
- Preparation: <fires at once, or what happens first>

### Defense

- Kind: <barrier, dodge, none, ...>
- Strength:
- Recovery:

### Weapons used together

- Allowed at the same time:
- Not allowed, or cancels the other:

### Controls

| Action     | Keyboard    | Mouse or touch | Hold to repeat |
| ---------- | ----------- | -------------- | -------------- |
| Move right | Right Arrow | Lower right    | -              |
| Move left  | Left Arrow  | Lower left     | -              |
|            |             |                |                |

<There are six areas for touch: upper and lower, each left, center and right. If there are more actions, say which ones are left out.>

### AI

- Which weapon when: <by distance, movement of the enemy, ammo, ...>
- When to start and stop defending:
- How well it notices bullets: <like the others, better or worse>

### Strength

- Place in the balance: <in the cycle White > Navy > Red > White, or outside of it>
- Win rate to aim for against White, Red, Navy and Olive:

## Optional

<If left empty, the agent follows the existing ships.>

- Movement of drones and other effects:
- Gauges: <what they show, and their colors>
- Sounds: <existing ones, or new files>
- Stars in the manual: <firepower, coverage and defense, 1 to 5 each>
- Release: <all modes at once, or step by step>
- What to avoid:
```

## Example: Olive Green

This describes the ship as of January 2027. It is not kept up to date: the code has the current values.

### Concept

A strong ship that attacks with everything it has. Its four drones serve every purpose: they attack, carry the barrier and join the burst.

### Name and colors

- Display name: Olive Green
- Color ID in the code: `olive`
- Ship: `#808000`
- Number on the ship: black
- Glow: `#d8d860`, because olive hardly stands out from the background
- Bullets: `#65bbe9`
- Drones: `#8f7460` with a glow of `#f0d49a`

### Weapons

#### Main gun

- Base: same as the main gun of White
- Path: straight
- Speed: normal
- Bullets per shot, and how they are arranged: one, from the nose
- Interval: the shared fire interval
- Ammo and reload: unlimited
- Preparation: fires at once

#### Drones

- Base: new
- Path: aimed at where the enemy is when a drone fires
- Speed: normal
- Bullets per shot, and how they are arranged: one from each of the four drones, 2 ticks apart
- Interval: the shared fire interval
- Ammo and reload: five shots per drone, refilled when it is back at the ship
- Preparation: the first press sends the drones to the middle of the field, and each further press makes them shoot

#### Burst

- Base: new, with the speed and the cooldown of the heavy cannon of White
- Path: straight
- Speed: fast
- Bullets per shot, and how they are arranged: five rows, 5 ticks apart, each with one bullet from the ship and one from each drone
- Interval: its own cooldown of 250 ticks
- Ammo and reload: none besides the cooldown
- Preparation: starts once the drones are lined up beside the ship

### Defense

- Kind: a barrier with two layers, which comes up once the drones are in place
- Strength: each layer is as strong as the barrier of Red, which takes 10 hits
- Recovery: only once it is broken, in 500 ticks. Putting it away keeps the damage

### Weapons used together

- Allowed at the same time: the main gun while the drones attack
- Not allowed, or cancels the other:
  - The main gun does not fire behind the barrier or during a burst.
  - Sending out the drones and starting a burst put the barrier away.
  - Raising the barrier gives up the rest of a burst.

### Controls

| Action     | Keyboard    | Mouse or touch | Hold to repeat |
| ---------- | ----------- | -------------- | -------------- |
| Move right | Right Arrow | Lower right    | -              |
| Move left  | Left Arrow  | Lower left     | -              |
| Barrier    | Up Arrow    | Lower center   | No             |
| Wait       | Down Arrow  | Left out       | No             |
| Main gun   | A           | Upper left     | Yes            |
| Drones     | S           | Upper center   | Yes            |
| Burst      | D           | Upper right    | No             |

### AI

- Which weapon when: the burst in front of the enemy, otherwise the drones, and the main gun while they are away
- When to start and stop defending: raises the barrier when a bullet it noticed is coming at it, and puts it away once it is calm or after a second and a half
- How well it notices bullets: like the others, with a second chance early enough to raise the barrier

### Strength

- Place in the balance: outside of the cycle
- Win rate to aim for against White, Red and Navy: no limit, it may win almost always

### Optional

- Movement of drones and other effects: the drones swing around in curves and dart to the side after each shot
- Gauges: damage of the barrier in `#99ff00`, cooldown of the burst in `#ff0099`
- Sounds: existing ones. The burst plays three of them at once
- Stars in the manual: firepower 5, coverage 4, defense 5
- Release: step by step, first training, then offline, then online
- What to avoid: a barrier on a fixed schedule. It should react to the danger

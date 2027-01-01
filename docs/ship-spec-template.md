# Ship spec template

What to decide before asking a coding agent for a new ship. Copy the [template](#template), fill it in and hand it over. [ship-spec-example.md](ship-spec-example.md) shows a filled-in one.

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

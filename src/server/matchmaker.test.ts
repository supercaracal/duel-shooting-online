import { expect, it } from 'vitest';
import { createRandom } from '../game/testing.ts';
import { Matchmaker } from './matchmaker.ts';

it('gives two players different ships, and every ship to either of them', () => {
  const matchmaker = new Matchmaker(createRandom(1));
  const seen = [new Set<string>(), new Set<string>()];
  for (let i = 0; i < 200; i += 1) {
    expect(matchmaker.join(`a${i}`)).toBeNull();
    const pair = matchmaker.join(`b${i}`);
    if (!pair) throw new Error('No pair');
    expect(pair[0].color).not.toBe(pair[1].color);
    for (const [index, { color }] of pair.entries()) seen[index]?.add(color);
  }
  for (const colors of seen) {
    expect([...colors].toSorted()).toEqual(['navy', 'olive', 'red', 'white']);
  }
});

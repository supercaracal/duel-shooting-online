import { expect, it } from 'vitest';
import { Matchmaker } from './matchmaker.ts';

it('pairs players in order of arrival with the ships they chose', () => {
  const matchmaker = new Matchmaker();
  expect(matchmaker.join('a', 'olive')).toBeNull();
  expect(matchmaker.join('b', 'navy')).toEqual([
    { id: 'a', foeId: 'b', color: 'olive' },
    { id: 'b', foeId: 'a', color: 'navy' },
  ]);
  expect(matchmaker.join('c', 'red')).toBeNull();
  expect(matchmaker.join('d', 'red')).toHaveLength(2);
  expect(matchmaker.find('b')?.color).toBe('navy');
});

it('forgets the choice of a player who left while waiting', () => {
  const matchmaker = new Matchmaker();
  matchmaker.join('a', 'olive');
  expect(matchmaker.leave('a')).toBeNull();
  expect(matchmaker.join('b', 'white')).toBeNull();
});

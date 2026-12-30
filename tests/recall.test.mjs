import test from 'node:test';
import assert from 'node:assert/strict';
import {recallOptions} from '../scripts/recall.js';

test('recall options use native identification data when present', () => {
  const actor = {level: 3, system: {traits: {value: ['undead'], rarity: 'common'}}, identificationDCs: {skills: ['religion', 'computers'], standard: {dc: 18}, lore: [{dc: 16}, {dc: 13}]}};
  const options = recallOptions(actor);
  assert.deepEqual(options.map(o => o.skill), ['religion', 'computers', 'lore', 'lore']);
  assert.deepEqual(options.map(o => o.dc), [18, 18, 16, 13]);
});

test('recall options fall back to the level table and rarity', () => {
  const actor = {level: 5, system: {traits: {value: ['undead', 'beast'], rarity: 'uncommon'}}};
  const options = recallOptions(actor);
  assert.deepEqual(options.slice(0, 3).map(o => o.skill), ['religion', 'arcana', 'nature']);
  assert.equal(options[0].dc, 22, 'level 5 DC 20 + uncommon 2');
  assert.equal(options[3].dc, 20, 'easy lore is -2');
  assert.equal(options[4].dc, 17, 'very easy lore is -5');
});

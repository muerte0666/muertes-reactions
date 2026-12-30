import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {damageTypesOf, calculateDegreeOfSuccess} from '../scripts/detector-context.js';

test('degree of success matches PF2e rules', () => {
  assert.equal(calculateDegreeOfSuccess(20, 30, 10), 3);
  assert.equal(calculateDegreeOfSuccess(20, 20, 10), 2);
  assert.equal(calculateDegreeOfSuccess(20, 19, 10), 1);
  assert.equal(calculateDegreeOfSuccess(20, 10, 10), 0);
  assert.equal(calculateDegreeOfSuccess(20, 19, 20), 2, 'natural 20 raises one step');
  assert.equal(calculateDegreeOfSuccess(20, 25, 1), 1, 'natural 1 lowers one step');
  assert.equal(calculateDegreeOfSuccess(10, 40, 20), 3, 'clamped');
  assert.equal(calculateDegreeOfSuccess(30, 5, 1), 0, 'clamped');
});

test('damage types come from roll instances, context options and item data', () => {
  assert.deepEqual(damageTypesOf({rolls: [{instances: [{type: 'fire'}, {type: 'sonic'}]}]}).sort(), ['fire', 'sonic']);
  // Spell: damage is a record keyed by id with `type`, which the old lookup (`damageType`) never saw.
  assert.deepEqual(damageTypesOf({item: {system: {damage: {abc: {formula: '6d6', type: 'fire'}}}}}), ['fire']);
  // Weapon: damageRolls with damageType.
  assert.deepEqual(damageTypesOf({item: {system: {damageRolls: {x: {damageType: 'slashing'}}}}}), ['slashing']);
  assert.deepEqual(damageTypesOf({flags: {pf2e: {context: {options: ['item:damage:type:acid', 'other']}}}}), ['acid']);
  assert.deepEqual(damageTypesOf({}), []);
  assert.deepEqual(damageTypesOf(null), []);
});

test('detectors no longer reference undefined identifiers', () => {
  const src = readFileSync(new URL('../scripts/reference-detectors.js', import.meta.url), 'utf8');
  assert.ok(!/\btokenDoc\b/.test(src));
  assert.ok(!/_uuid\(nimble_dodge\)[^]*?function farabellusFlip/.test(src.split('async function airyStep')[1]?.split('async function farabellusFlip')[0] ?? ''));
  assert.match(src, /import \{[^}]*calculateDegreeOfSuccess/);
});

import {isOpposition, isActorCharacter} from '../scripts/detector-context.js';
test('alliance helpers: neutral creatures are neither party nor opposition', () => {
  assert.ok(isActorCharacter({alliance: 'party'}) && !isOpposition({alliance: 'party'}));
  assert.ok(isOpposition({alliance: 'opposition'}));
  assert.ok(!isOpposition({alliance: null}) && !isActorCharacter({alliance: null}), 'neutral / hazard');
  assert.ok(!isOpposition(undefined));
});

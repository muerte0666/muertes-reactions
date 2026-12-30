import test from 'node:test';
import assert from 'node:assert/strict';
import {turnKey} from '../scripts/state-service.js';
import {initialState, refreshTurn, spend, eligiblePools} from '../scripts/core.js';

const combat = (turn, extra = {}) => ({id: 'C1', round: 2, turn, combatant: {id: 'K1'}, flags: {'muertes-reactions': {epoch: 'E'}}, ...extra});
const actor = {items: [], flags: {}, system: {attributes: {hp: {value: 10}}}, getRollOptions: () => []};

test('turn key does not change when the turn index shifts (combatant added or re-rolled)', () => {
  assert.equal(turnKey(combat(3)), turnKey(combat(4)));
  assert.notEqual(turnKey(combat(3)), turnKey(combat(3, {round: 3})));
  assert.notEqual(turnKey(combat(3)), turnKey(combat(3, {combatant: {id: 'K2'}})));
});

test('a spent reaction is not refreshed again for the same turn key', () => {
  const key = turnKey(combat(3));
  let state = refreshTurn(initialState(actor, {base: 1}, 'E'), actor, {base: 1}, key);
  assert.equal(state.pools[0].remaining, 1);
  state = spend(state, actor, {slug: 'x', traits: []}, {triggerId: 't1'});
  assert.equal(eligiblePools(state, actor, {slug: 'x', traits: []}).length, 0);
  const again = refreshTurn(state, actor, {base: 1}, turnKey(combat(4)));
  assert.equal(again.pools[0].remaining, 0, 'same round and combatant: no second refresh');
});

import {restriction} from '../scripts/core.js';
test('paralyzed blocks reactions except purely mental ones; stunned blocks all', () => {
  const withCondition = slug => ({items: [{type: 'condition', isActive: true, slug, name: slug}], flags: {}, system: {attributes: {hp: {value: 10}}}, getRollOptions: () => []});
  assert.equal(restriction(withCondition('paralyzed'), {slug: 'shield-block', traits: []}), 'paralyzed');
  assert.equal(restriction(withCondition('paralyzed'), {slug: 'counter-thought', traits: ['mental'], mentalOnly: true}), null);
  assert.equal(restriction(withCondition('stunned'), {slug: 'counter-thought', traits: ['mental'], mentalOnly: true}), 'stunned');
});

// pf2e re-prepares every actor of the fight, on every client, whenever the combat itself is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceTurn, forgetCombat, lastAdvanced, stateOf, turnKey} from '../scripts/state-service.js';
const ID = 'muertes-reactions';
globalThis.Hooks ??= {}; Hooks.callAll ??= () => {}; Hooks.on ??= () => {}; Hooks.once ??= () => {};

function fight(size) {
  const gm = {id: 'gm'}, writes = {combat: 0, combatant: 0, redraws: 0};
  const values = {enabled: true, baseReactions: 1, initialReactions: 'deny', customPools: [], showIndicators: false};
  globalThis.foundry = {utils: {randomID: () => 'E', deepClone: structuredClone}};
  globalThis.game = {user: gm, users: {activeGM: gm}, mrx: {enabled: true}, time: {worldTime: 0}, settings: {get: (_m, k) => values[k]}};
  const combat = {id: 'C' + size, round: 1, turn: 0, started: true, flags: {}, get combatant() { return this.combatants[this.turn]; },
    async setFlag(s, k, v) { writes.combat++; (this.flags[s] ??= {})[k] = v; }};
  const save = async (c, data, options) => { writes.combatant++; if (options?.render !== false) writes.redraws++; c.flags[ID] = {...c.flags[ID], ...structuredClone(data.flags[ID])}; };
  combat.combatants = Array.from({length: size}, (_, i) => {
    const c = {id: 'K' + i, uuid: 'K' + i, parent: combat, flags: {}, actor: {uuid: 'A' + i, items: [], flags: {}, system: {attributes: {hp: {value: 9}}}, getRollOptions: () => []}};
    c.update = (data, options) => save(c, data, options);
    c.setFlag = (s, k, v) => save(c, {flags: {[s]: {[k]: v}}});
    return c;
  });
  game.combat = combat;
  return {combat, writes};
}

test('a new turn writes to the creature whose turn it is, never to the combat', async () => {
  const {combat, writes} = fight(10);
  await advanceTurn(combat);
  Object.assign(writes, {combat: 0, combatant: 0, redraws: 0});
  for (let t = 1; t < 10; t++) { combat.turn = t; await advanceTurn(combat); }
  assert.deepEqual(writes, {combat: 0, combatant: 9, redraws: 0});
  assert.equal(stateOf(combat.combatant).pools[0].remaining, 1, 'the reaction is back');
});

test('the same turn is not started twice', async () => {
  const {combat, writes} = fight(3);
  await advanceTurn(combat);
  const before = {...writes};
  await advanceTurn(combat);
  assert.deepEqual(writes, before);
});

test('after a reload, or for a GM who takes over, the current turn is not a new one', async () => {
  const {combat, writes} = fight(4);
  await advanceTurn(combat);
  const before = {...writes};
  forgetCombat(combat); // what a fresh page knows: nothing
  assert.equal(lastAdvanced(combat), turnKey(combat));
  await advanceTurn(combat);
  assert.deepEqual(writes, before);
  combat.turn = 1; forgetCombat(combat);
  assert.notEqual(lastAdvanced(combat), turnKey(combat), 'a new turn still is');
});

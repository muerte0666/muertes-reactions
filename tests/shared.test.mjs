// Muerte's Auras asks this module for reactions, so that both count the same ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ID, table, creature, reaction, fight, start, nextTurn, prompts, offered, left, settle, noErrors, gm, gm2} from './foundry.mjs';

const glance = () => reaction('petrifying-glance', 'A creature within 30 feet that the basilisk can see starts its turn.');
const setup = async (options, {items = []} = {}) => {
  await table(options);
  const basilisk = creature({name: 'Basilisk', items: [glance(), ...items]}), hero = creature({name: 'Hero', pc: true, x: 2});
  const combat = fight(basilisk, hero);
  return {basilisk, hero, combat, item: basilisk.actor.items[0]};
};
const auras = triggers => { game.muertesAuras = {reactionTriggers: () => triggers}; };
test.afterEach(() => { delete game.muertesAuras; });

test('a reaction spent by Auras is spent here, and comes back at the own turn', async () => {
  const {basilisk, combat, item} = await setup(); auras(['turnStart']);
  await start(combat);
  assert.equal(await game.mrx.shared.available(basilisk, item), 1);
  assert.equal(await game.mrx.shared.spend(basilisk, item), true);
  assert.equal(await left(basilisk), 0); assert.equal(await game.mrx.shared.available(basilisk, item), 0);
  assert.equal(await game.mrx.shared.spend(basilisk, item), false, 'only once');
  assert.equal(prompts(basilisk).length, 0); assert.equal(game.messages.length, 0, 'Auras posts its own card');
  await nextTurn(combat); await nextTurn(combat);
  assert.equal(await game.mrx.shared.available(basilisk, item), 1);
  noErrors();
});

test('two presses at the same moment spend one reaction', async () => {
  const {basilisk, combat, item} = await setup(); auras(['turnStart']); await start(combat);
  const done = await Promise.all([game.mrx.shared.spend(basilisk, item), game.mrx.shared.spend(basilisk, item)]);
  assert.deepEqual(done.sort(), [false, true]); assert.equal(await left(basilisk), 0);
});

test('outside of a fight, or switched off, Auras counts by itself', async () => {
  const {basilisk, combat, item} = await setup();
  assert.equal(await game.mrx.shared.available(basilisk, item), null); assert.equal(await game.mrx.shared.spend(basilisk, item), null);
  await start(combat);
  const {settings} = await import('./foundry.mjs'); settings.enabled = false;
  assert.equal(await game.mrx.shared.available(basilisk, item), null);
  settings.enabled = true;
  assert.equal(await game.mrx.shared.available(creature({name: 'Not in the fight'}), item), null);
});

test('conditions and the first turn count for aura reactions too', async () => {
  await table({initialReactions: 'deny'});
  const basilisk = creature({name: 'Basilisk', items: [glance()]}), [item] = basilisk.actor.items;
  await start(fight(creature({name: 'Hero', pc: true, x: 2}), basilisk));
  assert.equal(await game.mrx.shared.available(basilisk, item), 0, 'not before its first turn');
  const second = await setup(); await start(second.combat);
  await second.basilisk.actor.createEmbeddedDocuments('Item', [{type: 'condition', slug: 'stunned', name: 'Stunned'}]);
  assert.equal(await game.mrx.shared.available(second.basilisk, second.item), 0);
});

test('a GM who is not the first one spends through the first one', async () => {
  const {basilisk, combat, item} = await setup(); auras(['turnStart']); await start(combat);
  game.user = gm2; const done = game.mrx.shared.spend(basilisk, item);
  await new Promise(r => setImmediate(r)); game.user = gm;
  assert.equal(await done, true); await settle();
  // The stand-in shares one client, so the request is resolved as the first GM sees it.
  assert.equal(game.messages.filter(m => m.flags[ID]?.request?.manual === 'spend').length, 1);
});

test('no second card for a reaction that Auras offers itself', async () => {
  const {basilisk, combat} = await setup(); auras(['turnStart']);
  await start(combat); await nextTurn(combat);
  assert.deepEqual(offered(basilisk), []);
});

test('without Auras, or when it does not watch that trigger, the card is ours', async () => {
  for (const set of [() => {}, () => auras([]), () => auras(['enter']), () => { game.muertesAuras = {}; }]) {
    const {basilisk, combat} = await setup(); set();
    await start(combat); await nextTurn(combat);
    assert.deepEqual(offered(basilisk), ['petrifying-glance']);
    delete game.muertesAuras;
  }
});

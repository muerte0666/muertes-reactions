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

test('without Auras, or when it does not watch that trigger, the card is ours', async () => {
  for (const set of [() => {}, () => auras([]), () => auras(['enter']), () => { game.muertesAuras = {}; }]) {
    const {basilisk, combat} = await setup(); set();
    await start(combat); await nextTurn(combat);
    assert.deepEqual(offered(basilisk), ['petrifying-glance']);
    delete game.muertesAuras;
  }
});

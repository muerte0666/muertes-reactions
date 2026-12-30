import test from 'node:test';
import assert from 'node:assert/strict';
import {table, creature, reaction, item, fight, start, chat, attack, damage, applied, cast, move, strikeItem, spellItem, prompts, offered, use, left, noErrors, player, clear, settings} from './foundry.mjs';

// The triggers are written as in pf2e 8.7.2.
/** A creature with one reaction, an ally of it, and two foes that stand next to both. */
async function scene(it, {pc = false, auras, items = []} = {}) {
  await table({baseReactions: 3});
  const me = creature({name: 'Owner', pc, owner: pc ? player : undefined, x: 0, items: [it, ...items], auras}), ally = creature({name: 'Friend', pc, x: 0, y: 1});
  const foe = creature({name: 'Foe', pc: !pc, x: 1}), foe2 = creature({name: 'Second Foe', pc: !pc, x: 1, y: 1});
  const combat = fight(me, ally, foe, foe2); await start(combat);
  return {me, ally, foe, foe2, combat, claw: strikeItem(foe), mine: strikeItem(me), friends: strikeItem(ally)};
}
const save = (who, spell, outcome, statistic = 'will') => chat({actor: who.actor, token: who, item: spell, context: {type: 'saving-throw', outcome, domains: [statistic, 'saving-throw'], options: [`check:statistic:${statistic}`]}, flags: {origin: {uuid: spell.uuid, actor: spell.actor.uuid, type: 'spell'}}});

test('reactions of characters that worked before', async () => {
  let s = await scene(reaction('opportune-riposte', 'A foe within your reach critically fails a Strike against you.', {type: 'feat'}), {pc: true});
  await attack(s.foe, s.me, s.claw, 'failure'); assert.deepEqual(offered(s.me), []);
  await attack(s.foe, s.me, s.claw, 'criticalFailure'); assert.deepEqual(offered(s.me), ['opportune-riposte']);
  s = await scene(reaction('rapid-response', 'An ally is reduced to 0 Hit Points.', {type: 'feat'}), {pc: true});
  await applied(s.foe, s.ally, s.claw, 3); assert.deepEqual(offered(s.me), []);
  await applied(s.foe, s.ally, s.claw, 0); assert.deepEqual(offered(s.me), ['rapid-response']);
  s = await scene(reaction('opportune-backstab', 'A creature within your melee reach is hit by a melee attack from one of your allies.', {type: 'feat'}), {pc: true});
  await damage(s.me, s.foe, s.mine); assert.deepEqual(offered(s.me), []);
  await damage(s.ally, s.foe, s.friends); assert.deepEqual(offered(s.me), ['opportune-backstab']);
  noErrors();
});

test('old homebrew reactions are found and wait for review, they are not switched on by themselves', async () => {
  await table();
  const {migrateReferenceSettings} = await import('../scripts/settings.js');
  const storage = game.settings.storage, old = [{uuid: 'Item.x', triggers: [{name: 'ActorTakeDamage'}]}]; settings.migration = 0;
  game.settings.storage = {get: () => [{key: 'pf2e-reaction.homebrewReactions', value: old}]};
  try { await migrateReferenceSettings(); } finally { game.settings.storage = storage; }
  assert.deepEqual(settings.packScan.legacyHomebrew, old); assert.equal(settings.homebrew, undefined);
});

// A reaction that was offered but not used is offered again for the next trigger, and once for each trigger.
import test from 'node:test';
import assert from 'node:assert/strict';
import {table, creature, reaction, fight, start, nextTurn, move, attack, damage, chat, strikeItem, prompts, offered, use, settle, noErrors, player, gm} from './foundry.mjs';

const strike = () => reaction('reactive-strike', 'A creature within your reach uses a manipulate action or a move action, makes a ranged attack, or leaves a square during a move action it\'s using.');
const hurt = () => reaction('test-hurt', 'You take damage from an enemy.'), hit = () => reaction('test-hit', 'You are hit by a Strike or take damage from an enemy.');
const count = (t, slug) => offered(t).filter(s => s === slug).length;
const duel = async (items, more = {}) => {
  await table(more.settings);
  const hero = creature({name: 'Hero', pc: true, owner: player, items}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(foe, hero); await start(combat);
  return {hero, foe, combat, claw: strikeItem(foe)};
};
const blow = async ({hero, foe, claw}, hp) => { await attack(foe, hero, claw); const roll = await damage(foe, hero, claw); await chat({actor: hero.actor, token: hero, item: claw, context: {type: 'damage-taken'}, flags: {origin: {uuid: claw.uuid, actor: foe.actor.uuid, messageId: roll.id}, appliedDamage: {isHealing: false, uuid: hero.actor.uuid, damage: {instances: [{type: 'slashing'}]}}}}); };

test('a rerolled attack is the same Strike', async () => {
  const s = await duel([reaction('test-struck', 'You are hit by a Strike.')]);
  await attack(s.foe, s.hero, s.claw); assert.equal(count(s.hero, 'test-struck'), 1);
  await chat({actor: s.foe.actor, token: s.foe, item: s.claw, target: s.hero, context: {type: 'attack-roll', outcome: 'criticalSuccess', isReroll: true}});
  assert.equal(count(s.hero, 'test-struck'), 1);
});

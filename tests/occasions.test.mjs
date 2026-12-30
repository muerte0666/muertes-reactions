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

test('two moves out of reach in one turn: an unused Reactive Strike is offered twice', async () => {
  const {hero, foe} = await duel([strike()]);
  await move(foe, 5, 0); assert.equal(count(hero, 'reactive-strike'), 1);
  await move(foe, 1, 0, 'step'); await move(foe, 5, 0); assert.equal(count(hero, 'reactive-strike'), 2);
  noErrors();
});

test('a used reaction is not offered again, one from an extra pool is', async () => {
  const s = await duel([strike()]);
  await move(s.foe, 5, 0); await use(prompts(s.hero)[0], {by: player});
  await move(s.foe, 1, 0, 'step'); await move(s.foe, 5, 0); assert.equal(count(s.hero, 'reactive-strike'), 1);
  const two = await duel([strike()], {settings: {baseReactions: 2}});
  await move(two.foe, 5, 0); await use(prompts(two.hero)[0], {by: player});
  await move(two.foe, 1, 0, 'step'); await move(two.foe, 5, 0); assert.equal(count(two.hero, 'reactive-strike'), 2);
});

for (const [name, make] of [['damage', hurt], ['a hit or damage', hit]]) test(`one Strike is one offer for ${name}, two Strikes are two`, async () => {
  const s = await duel([make()]), slug = make().slug;
  await blow(s); assert.equal(count(s.hero, slug), 1, 'attack, damage roll and applied damage belong together');
  await blow(s); assert.equal(count(s.hero, slug), 2);
  await attack(s.foe, s.hero, s.claw, 'failure'); assert.equal(count(s.hero, slug), 2);
  noErrors();
});

test('damage of two Strikes applied at the end still belongs to its own Strike', async () => {
  const s = await duel([hurt()]);
  const apply = roll => chat({actor: s.hero.actor, token: s.hero, item: s.claw, context: {type: 'damage-taken'}, flags: {origin: {uuid: s.claw.uuid, actor: s.foe.actor.uuid, messageId: roll.id}, appliedDamage: {isHealing: false, uuid: s.hero.actor.uuid, damage: {instances: [{type: 'slashing'}]}}}});
  await attack(s.foe, s.hero, s.claw); const a = await damage(s.foe, s.hero, s.claw); await attack(s.foe, s.hero, s.claw); const b = await damage(s.foe, s.hero, s.claw);
  const before = count(s.hero, 'test-hurt'); await apply(a); await apply(b);
  assert.ok(before <= 2); assert.equal(count(s.hero, 'test-hurt'), 2);
});

test('a rerolled attack is the same Strike', async () => {
  const s = await duel([reaction('test-struck', 'You are hit by a Strike.')]);
  await attack(s.foe, s.hero, s.claw); assert.equal(count(s.hero, 'test-struck'), 1);
  await chat({actor: s.foe.actor, token: s.foe, item: s.claw, target: s.hero, context: {type: 'attack-roll', outcome: 'criticalSuccess', isReroll: true}});
  assert.equal(count(s.hero, 'test-struck'), 1);
});

test('Nimble Dodge: aiming again asks once, the next attack asks again', async () => {
  await table();
  const rogue = creature({name: 'Rogue', pc: true, owner: player, items: [reaction('nimble-dodge', 'A creature targets you with an attack and you can see the attacker.')]}), foe = creature({name: 'Orc', x: 1});
  await start(fight(foe, rogue)); const claw = strikeItem(foe);
  const aim = async () => { Hooks.callAll('targetToken', gm, rogue.object, true); await settle(); };
  await aim(); await aim(); assert.equal(count(rogue, 'nimble-dodge'), 1);
  await attack(foe, rogue, claw, 'failure'); await aim(); assert.equal(count(rogue, 'nimble-dodge'), 2);
});

test('the same offers are remembered after a reload', async () => {
  const s = await duel([hurt()]); await attack(s.foe, s.hero, s.claw); const roll = await damage(s.foe, s.hero, s.claw);
  const {processEvent, normalizeMessage} = await import('../scripts/engine.js?reloaded');
  const [card] = prompts(s.hero); assert.ok(card.flags['muertes-reactions'].prompt.occasion.id);
  await processEvent({...normalizeMessage(roll), traits: ['again']}); assert.equal(count(s.hero, 'test-hurt'), 1);
});

test('attack, damage and applied damage are one occasion; saves of several targets are told apart', async () => {
  const {occasionOf, sameOccasion} = await import('../scripts/occasions.js');
  const event = (id, kind, target, more = {}) => ({id, kind, actor: {uuid: 'caster'}, target: target && {uuid: target}, item: {uuid: more.item ?? 'spell'}, message: {flags: {pf2e: {context: {}}}}, ...more});
  const save = (id, who) => ({id, kind: 'save', actor: {uuid: who}, item: {uuid: 'spell'}, message: {flags: {pf2e: {context: {}, origin: {actor: 'caster', uuid: 'spell'}}}}});
  const cast = occasionOf(event('m1', 'spell')), a = occasionOf(save('m2', 'A')), b = occasionOf(save('m3', 'B')), roll = occasionOf(event('m4', 'damage')), hurtA = occasionOf(event('m4', 'damage', 'A', {applied: true}));
  for (const o of [a, b, roll, hurtA]) assert.equal(o.id, cast.id);
  assert.ok(sameOccasion(a, hurtA)); assert.ok(!sameOccasion(a, b));
  const strike = occasionOf(event('m5', 'attack', 'A', {item: 'claw'})), wound = occasionOf(event('m6', 'damage', 'A', {item: 'claw'}));
  assert.notEqual(strike.id, cast.id); assert.equal(wound.id, strike.id);
  const manipulate = occasionOf(event('m7', 'action', undefined, {item: 'interact'})), shot = occasionOf(event('m8', 'attack', 'A', {item: 'bow'}));
  assert.notEqual(shot.id, manipulate.id, 'an action and a Strike with something else');
});

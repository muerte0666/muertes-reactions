import test from 'node:test';
import assert from 'node:assert/strict';
import {table, creature, reaction, fight, start, chat, attack, damage, applied, move, strikeItem, spellItem, offered, noErrors} from './foundry.mjs';

// Reactions without a detector of their own are matched by the wording of their trigger. The wordings are from pf2e 8.7.2.
/** Who is offered the reaction of `me` after each event. */
async function scene(slug, trigger, {name = 'Drake', pc = false, x = 0} = {}) {
  await table({baseReactions: 3});
  const me = creature({name, pc, x, items: [reaction(slug, trigger)]}), ally = creature({name: 'Friend', pc, x: 0, y: 1});
  const foe = creature({name: 'Foe', pc: !pc, x: 1}), foe2 = creature({name: 'Second Foe', pc: !pc, x: 1, y: 1});
  await start(fight(me, ally, foe, foe2));
  return {me, ally, foe, foe2, claw: strikeItem(foe), mine: strikeItem(me), friends: strikeItem(ally)};
}
async function check(slug, trigger, yes, no = [], options) {
  for (const [events, expected] of [[yes, [slug]], [no, []]]) for (const event of events) {
    const s = await scene(slug, trigger, options); await event(s);
    assert.deepEqual(offered(s.me), expected, `"${trigger}" ${event}`);
  }
  noErrors();
}
const skill = (who, outcome = 'success', target) => chat({actor: who.actor, token: who, target, context: {type: 'skill-check', outcome}});
const save = (who, from, outcome = 'failure', statistic = 'will') => { const spell = spellItem(from, {traits: ['mental', 'auditory']}); return chat({actor: who.actor, token: who, item: spell, context: {type: 'saving-throw', outcome, domains: [statistic]}}); };

test('wordings that worked before', async () => {
  await check('protective-pinch', 'A creature attempts to Strike you.', [s => attack(s.foe, s.me, s.claw)], [s => attack(s.foe, s.ally, s.claw)]);
  await check('mental-ward', 'You fail or critically fail a saving throw against a mental effect', [s => save(s.me, s.foe)], [s => save(s.me, s.foe, 'success'), s => save(s.ally, s.foe)]);
  await check('its-not-over', 'You\'re reduced to 0 Hit Points', [s => applied(s.foe, s.me, s.claw, 0)], [s => applied(s.foe, s.me, s.claw, 1), s => applied(s.foe, s.ally, s.claw, 0)]);
});

test('Hit Points are not a hit', async () => {
  await check('siphon-life', 'A creature within 60 feet uses a healing effect that restores Hit Points', [], [s => attack(s.foe, s.me, s.claw), s => attack(s.ally, s.foe, s.friends)]);
});

test('the creature that makes the roll is the one the trigger names', async () => {
  await check('tail-lash', 'A creature within reach of the drake\'s tail uses an action to Strike or attempt a skill check',
    [s => skill(s.foe), s => attack(s.foe, s.ally, s.claw)], [s => skill(s.me), s => attack(s.me, s.foe, s.mine), s => attack(s.ally, s.foe, s.friends), async s => { await move(s.foe, 9, 0, 'step'); return skill(s.foe); }]);
  await check('biggest-fan', 'An ally you can see critically succeeds at a skill check or attack roll', [s => skill(s.ally, 'criticalSuccess'), s => attack(s.ally, s.foe, s.friends, 'criticalSuccess')], [s => skill(s.ally), s => skill(s.foe, 'criticalSuccess')]);
  await check('whammy', 'An enemy within 30 feet rolls a success on an attack roll, saving throw, or skill check', [s => skill(s.foe), s => save(s.foe, s.me, 'success'), s => attack(s.foe, s.me, s.claw)], [s => skill(s.foe, 'failure'), s => skill(s.me)]);
  await check('savage', 'A creature Grabbed by the drake critically fails a skill check to Escape', [s => skill(s.foe, 'criticalFailure')], [s => skill(s.me, 'criticalFailure'), s => skill(s.foe, 'failure')]);
  await check('upstage', 'An enemy attempts a skill check and doesn\'t get a critical success.', [s => skill(s.foe), s => skill(s.foe, 'failure')], [s => skill(s.foe, 'criticalSuccess')], {pc: true});
  await check('patronize-the-arts', 'An ally within 30 feet of you critically succeeds at an attack roll or skill check.', [s => skill(s.ally, 'criticalSuccess')], [s => skill(s.me, 'criticalSuccess')], {pc: true});
  await check('internal-dialogue', 'You fail a skill check.', [s => skill(s.me, 'failure')], [s => skill(s.me), s => skill(s.foe, 'failure')], {pc: true});
});

test('the saving throw of an ally, an enemy or either of two', async () => {
  await check('such-a-disgrace', 'An ally within 30 feet fails a Will saving throw against a mental effect.', [s => save(s.ally, s.foe)], [s => save(s.me, s.foe), s => save(s.foe, s.me), s => save(s.ally, s.foe, 'success')], {pc: true});
  await check('no-need-to-worry', 'You or an ally within 60 feet attempts a saving throw against an auditory effect.', [s => save(s.ally, s.foe), s => save(s.me, s.foe)], [s => save(s.foe, s.me)], {pc: true});
  await check('command-confusion', 'A creature fails its save against a spell cast by you', [s => save(s.foe, s.me)], [s => save(s.me, s.foe)]);
  await check('stonewall', 'An enemy or hazard\'s effect hits you or you fail a Fortitude save against one.', [s => save(s.me, s.foe, 'failure', 'fortitude')], [s => save(s.foe, s.me, 'failure', 'fortitude')], {pc: true});
});

test('an attack on the owner, whichever way the trigger names it', async () => {
  const hit = s => attack(s.foe, s.me, s.claw), others = [s => attack(s.foe, s.ally, s.claw), s => attack(s.ally, s.foe, s.friends), s => attack(s.me, s.foe, s.mine)];
  await check('shell-block', 'A creature adjacent to the turtle targets it with a melee attack.', [hit], others, {name: 'Dragon Turtle'});
  await check('blocking-counterattack', 'A creature within the black belt\'s reach targets them with a melee attack', [hit], others, {name: 'Black Belt'});
  await check('displace', 'The amalgamite is hit by a Strike', [hit], others, {name: 'Thephrol'});
  const crit = s => attack(s.foe, s.me, s.claw, 'criticalSuccess'), othersCrit = [hit, s => attack(s.foe, s.ally, s.claw, 'criticalSuccess'), s => attack(s.ally, s.foe, s.friends, 'criticalSuccess')];
  await check('divine-deflection', 'The dragon is critically hit by an attack', [crit], othersCrit, {name: 'Empyreal Archdragon'});
  await check('fiery-blood', 'A creature scores a critical hit on the minotaur', [crit], othersCrit, {name: 'Firehoof Minotaur'});
  await check('elude-trouble', 'A creature missed you with a melee attack.', [s => attack(s.foe, s.me, s.claw, 'failure')], [hit, s => attack(s.foe, s.ally, s.claw, 'failure')], {pc: true});
});

test('a creature that brings another to 0 Hit Points', async () => {
  await check('board-soul', 'The drake reduces a creature to 0 Hit Points', [s => applied(s.me, s.foe, s.mine, 0)], [s => applied(s.foe, s.me, s.claw, 0), s => applied(s.foe, s.ally, s.claw, 0), s => applied(s.me, s.foe, s.mine, 1)]);
  await check('explosive-end', 'The drake drops to 0 HP', [s => applied(s.foe, s.me, s.claw, 0)], [s => applied(s.me, s.foe, s.mine, 0)]);
});

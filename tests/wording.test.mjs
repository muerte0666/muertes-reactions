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

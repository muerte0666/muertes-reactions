import test from 'node:test';
import assert from 'node:assert/strict';
import {ID, table, creature, reaction, fight, start, nextTurn, chat, damage, move, spellItem, strikeItem, prompts, offered, settle, noErrors, player, gm, gm2, settings} from './foundry.mjs';

// Tests for the fixes that are older than the stand-in for Foundry.
const listeners = {window: {}, document: {}};
window.addEventListener = (type, f) => { (listeners.window[type] ??= []).push(f); };
document.addEventListener = (type, f) => { (listeners.document[type] ??= []).push(f); };
const strike = () => reaction('reactive-strike', 'A creature within your reach uses a manipulate action or a move action, makes a ranged attack, or leaves a square during a move action it\'s using.');
/** What a reload does: the module starts again with what is saved. */
const reload = async () => { Hooks.callAll('ready'); await settle(); };

test('the damage type of a spell is found', async () => {
  for (const [type, expected] of [['fire', []], ['sonic', ['resounding-finale']]]) {
    await table();
    const hero = creature({name: 'Hero', pc: true, owner: player, items: [reaction('resounding-finale', '', {type: 'feat'})]}), foe = creature({name: 'Orc', x: 1});
    await start(fight(hero, foe));
    await damage(foe, hero, spellItem(foe, {name: 'Blast', slug: 'blast', system: {damage: {a: {type, formula: '2d6'}}}}), [type]);
    assert.deepEqual(offered(hero), expected, `a spell with ${type} damage`);
    noErrors();
  }
});

test("Guardian's Deflection is offered when 2 more AC would turn the hit into a miss", async () => {
  for (const [total, expected] of [[21, ['guardians-deflection-fighter']], [25, []]]) {
    await table();
    const ally = creature({name: 'Ally', pc: true}), hero = creature({name: 'Hero', pc: true, owner: player, y: 1, items: [reaction('guardians-deflection-fighter', '', {type: 'feat'})]}), foe = creature({name: 'Orc', x: 1});
    await start(fight(ally, hero, foe));
    const message = {actor: foe.actor, token: foe, item: strikeItem(foe), target: ally, context: {type: 'attack-roll', outcome: 'success', dc: {value: 20}}, rolls: [{_total: total, total, degreeOfSuccess: 2, dice: [{total: 10}]}]};
    await chat(message);
    assert.deepEqual(offered(hero), expected, `an attack of ${total} against AC 20`);
    noErrors();
  }
});

const marked = token => token.actor.items.filter(i => i.flags?.[ID]?.indicator).length;
test('a creature that leaves the fight loses its reaction marker', async () => {
  await table({showIndicators: true});
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat);
  assert.equal(marked(hero), 1);
  const [gone] = combat.combatants.splice(0, 1);
  Hooks.callAll('deleteCombatant', gone, {}, gm.id); await settle();
  assert.equal(marked(hero), 0);
  noErrors();
});

test('the marker goes when the fight is deleted', async () => {
  await table({showIndicators: true});
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), combat = fight(hero);
  await start(combat); await combat.delete(); await settle();
  assert.equal(marked(hero), 0);
  noErrors();
});

test('movement prompts come back when the window loses the focus while the skip key is held', async () => {
  await table();
  game.mrx.skipMovement = true;
  for (const f of listeners.window.blur ?? []) f();
  assert.equal(game.mrx.skipMovement, false);
  game.mrx.skipMovement = true; document.hidden = true;
  try { for (const f of listeners.document.visibilitychange ?? []) f(); } finally { document.hidden = false; }
  assert.equal(game.mrx.skipMovement, false);
});

const ending = () => reaction('last-word', 'Your turn ends.');

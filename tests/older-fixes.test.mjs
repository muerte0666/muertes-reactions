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

test('a prompt whose time ran out during a reload is deleted, one with time left stays', async () => {
  await table({promptTimeout: 60});
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(foe, hero); await start(combat);
  // The timer of the page is lost with the page.
  const {setTimeout: timer} = globalThis, {now} = Date;
  globalThis.setTimeout = (f, ms, ...a) => ms >= 60000 ? 0 : timer(f, ms, ...a);
  try {
    await move(foe, 5, 0); assert.equal(prompts(hero).length, 1);
    await reload(); assert.equal(prompts(hero).length, 1);
    Date.now = () => now() + 61000;
    await reload(); assert.equal(prompts(hero).length, 0);
  } finally { globalThis.setTimeout = timer; Date.now = now; }
  noErrors();
});

const ending = () => reaction('last-word', 'Your turn ends.');
test('the end of a turn that began before a reload is noticed', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [ending()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); Object.assign(combat, {started: true, round: 1, turn: 0});
  await reload(); await nextTurn(combat);
  assert.deepEqual(offered(hero), ['last-word']);
  noErrors();
});

test('the end of a turn is noticed when the active GM left during it', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [ending()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe);
  game.users.activeGM = gm2; await start(combat, false); game.users.activeGM = gm;
  await nextTurn(combat);
  assert.deepEqual(offered(hero), ['last-word']);
  noErrors();
});

test('the reaction list of the Manager shows 300 rows at most and says so', async () => {
  await table();
  const {ReactionManager, catalogRows} = await import('../scripts/apps.js'), app = new ReactionManager();
  app.view = 'library';
  let data = await app._prepareContext();
  assert.equal(data.rows.length, 300); assert.equal(data.truncated, true); assert.equal(data.total, catalogRows().length);
  app.search = 'Reactive Strike'; data = await app._prepareContext();
  assert.ok(data.rows.length > 0 && data.rows.length < 300); assert.equal(data.truncated, false);
});

test('Home opens by itself after an update for the GM, not for players', async () => {
  const {ReactionHome} = await import('../scripts/apps.js'), {render} = ReactionHome.prototype;
  let opened = 0; ReactionHome.prototype.render = function() { opened++; };
  try {
    await table(); settings.lastSplash = 'old'; game.user = player; await reload(); assert.equal(opened, 0, 'player');
    settings.showSplash = true; await reload(); assert.equal(opened, 1, 'a player who wants it');
    await table(); settings.lastSplash = 'old'; await reload(); assert.equal(opened, 2, 'GM');
  } finally { ReactionHome.prototype.render = render; game.user = gm; }
});

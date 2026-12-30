import test from 'node:test';
import assert from 'node:assert/strict';
import {ID, table, creature, reaction, fight, start, nextTurn, attack, damage, applied, move, strikeItem, prompts, offered, use, left, noErrors, player, gm, gm2, clear, settle, warnings, errors, dialogs, popup, show, settings} from './foundry.mjs';

const strike = () => reaction('reactive-strike', 'A creature within your reach uses a manipulate action or a move action, makes a ranged attack, or leaves a square during a move action it\'s using.');
const dodge = () => reaction('nimble-dodge', 'A creature targets you with an attack and you can see the attacker.', {type: 'feat'});

test('a reaction that was used stays used after the fight moves to the next creature', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1}), other = creature({name: 'Troll', x: 9});
  const combat = fight(hero, foe, other); await start(combat); await nextTurn(combat);
  await move(foe, 5, 0);
  await use(prompts(hero)[0], {by: player});
  await nextTurn(combat);
  assert.equal(await left(hero), 0);
  noErrors();
});

test('the ability card a prompt posts is not a second use of a reaction', async () => {
  await table({postAbilityCard: true, baseReactions: 2});
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  await move(foe, 5, 0);
  await use(prompts(hero)[0], {by: player});
  assert.equal(await left(hero), 1);
  assert.deepEqual(warnings, []);
  await hero.actor.items[0].toMessage(null, {}); await settle();
  assert.equal(await left(hero), 0, 'a card the player posts still counts');
});

test('the Nimble Dodge question does not hold up the fight, and is asked once', async () => {
  await table();
  const rogue = creature({name: 'Rogue', pc: true, owner: player, x: 0, items: [dodge()]}), foe = creature({name: 'Orc', x: 1});
  const hero = creature({name: 'Hero', pc: true, x: 2, items: [strike()]});
  await start(fight(rogue, foe, hero));
  let answer; popup.answer = () => new Promise(r => { answer = r; });
  const target = () => Hooks.callAll('targetToken', gm, rogue.object, true);
  target(); await new Promise(r => setTimeout(r, 5));
  target(); await new Promise(r => setTimeout(r, 5));
  assert.equal(dialogs.length, 1);
  const moved = move(foe, 9, 0);
  assert.equal(await Promise.race([moved.then(() => 'done'), new Promise(r => setTimeout(r, 200, 'waiting for the answer'))]), 'done');
  assert.deepEqual(offered(hero), ['reactive-strike']);
  answer(true); await settle(); await settle();
  assert.deepEqual(offered(rogue), ['nimble-dodge']);
  noErrors();
});

test('an answer to the Nimble Dodge question from an earlier turn offers nothing', async () => {
  await table();
  const rogue = creature({name: 'Rogue', pc: true, items: [dodge()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(rogue, foe); await start(combat);
  let answer; popup.answer = () => new Promise(r => { answer = r; });
  Hooks.callAll('targetToken', gm, rogue.object, true); await new Promise(r => setTimeout(r, 5));
  combat.turn = 1; Hooks.callAll('updateCombat', combat, {turn: 1}, {});
  answer(true); await settle(); await settle();
  assert.deepEqual(offered(rogue), []);
});

test('an unused Nimble Dodge bonus goes away with its effect', async () => {
  await table();
  const rogue = creature({name: 'Rogue', pc: true, owner: player, items: [dodge()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(rogue, foe); await start(combat); await nextTurn(combat);
  const toggle = () => rogue.actor.flags.pf2e.rollOptions.ac['nimble-dodge'], effect = () => rogue.actor.items.find(i => i.flags[ID]?.nimbleDodge);
  const spend = async () => { Hooks.callAll('targetToken', gm, rogue.object, true); await settle(); await use(prompts(rogue).at(-1), {by: player}); };
  await spend();
  assert.equal(toggle(), true);
  await effect().delete(); await settle();
  assert.equal(toggle(), false, 'pf2e or the GM removed the effect');
  await nextTurn(combat); await nextTurn(combat); await spend();
  // pf2e only marks the effect as expired when "remove expired effects" is off.
  effect().isExpired = true;
  await nextTurn(combat);
  assert.equal(effect(), undefined);
  assert.equal(toggle(), false);
  await nextTurn(combat); await spend();
  await combat.delete(); await settle();
  assert.equal(toggle(), false, 'the fight ended before the attack');
  noErrors();
});

test('a hero keeps the reaction while the GM looks through the eyes of a monster', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  hero.object.isVisible = hero.object.visible = false;
  await move(foe, 5, 0);
  assert.deepEqual(offered(hero), ['reactive-strike']);
  await use(prompts(hero)[0], {by: player});
  assert.equal(await left(hero), 0);
});

test('a creature the GM has hidden is offered nothing', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, x: 1}), foe = creature({name: 'Orc', hidden: true, items: [strike()]});
  await start(fight(hero, foe));
  await move(hero, 5, 0);
  assert.deepEqual(offered(foe), []);
});

test('a finished prompt has no buttons left', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  await move(foe, 5, 0);
  const [card] = prompts(hero);
  assert.ok(show(card, player).querySelector('[data-mrx-use]'));
  await use(card, {by: player});
  assert.equal(show(card, player).querySelector('[data-mrx-use]'), null);
});

test('a prompt does not name a creature the players do not know, and does not reveal a hidden one', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Secret Spy', x: 1});
  const combat = fight(hero, foe); await start(combat);
  await move(foe, 5, 0);
  assert.match(prompts(hero)[0].content, /Secret Spy/, 'pf2e shows names unless its setting says otherwise');
  game.pf2e.settings.tokens.nameVisibility = true;
  try {
    clear(); await nextTurn(combat); await move(foe, 1, 0, 'step'); await move(foe, 5, 0);
    const [card] = prompts(hero);
    assert.ok(card.whisper.includes('p1'));
    assert.doesNotMatch(card.content, /Secret Spy/); assert.ok(!JSON.stringify(card.flags).includes('Secret Spy'));
    assert.notEqual(show(card, player).querySelector('[data-mrx-name]').textContent, 'Secret Spy');
    assert.equal(show(card, gm).querySelector('[data-mrx-name]').textContent, 'Secret Spy');
  } finally { game.pf2e.settings.tokens.nameVisibility = false; }
  clear(); await nextTurn(combat); await move(foe, 1, 0, 'step'); foe.hidden = true; await move(foe, 5, 0);
  const [card] = prompts(hero);
  assert.deepEqual([...card.whisper].sort(), ['gm', 'gm2'], 'the GM decides about a hidden creature');
  noErrors();
});

test('the buttons of a prompt are off once the turn or the fight is over', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  await move(foe, 5, 0);
  const [card] = prompts(hero), shown = show(card, player), off = () => ['use', 'mute', 'pass'].map(k => shown.querySelector(`[data-mrx-${k}]`).disabled);
  game.user = player;
  try {
    assert.deepEqual(off(), [false, false, false]);
    await nextTurn(combat);
    assert.deepEqual(off(), [true, true, true]);
    await combat.update({turn: 1, round: 1});
    assert.deepEqual(off(), [false, false, false], 'the GM went back a turn');
    await combat.delete();
    assert.deepEqual(off(), [true, true, true]);
  } finally { game.user = gm; }
  const writes = card.writes; await settle(); assert.equal(card.writes, writes, 'nothing is saved for this');
  assert.equal(show(card, player).querySelector('[data-mrx-use]').disabled, true, 'also after a reload');
  noErrors();
});

test('initiative reactions are offered when another GM starts the fight', async () => {
  const war = () => reaction('war-cry', 'You roll initiative.');
  for (const here of [true, false]) {
    await table();
    const foe = creature({name: 'Orc', items: [war()]}), hero = creature({name: 'Hero', pc: true, x: 3});
    await start(fight(hero, foe), here);
    assert.deepEqual(offered(foe), ['war-cry'], here ? 'started here' : 'started by the other GM');
  }
  noErrors();
});

test('the turn of one fight does not end in another', async () => {
  await table();
  const snakes = () => reaction('biting-snakes', 'A creature ends its turn adjacent to you.');
  const hero = creature({name: 'Hero', pc: true}), medusa = creature({name: 'Medusa', x: 1, items: [snakes()]});
  const first = fight(hero, medusa); await start(first);
  await first.delete(); await settle();
  await start(fight(hero, medusa));
  assert.deepEqual(offered(medusa), [], 'the hero ended no turn in the new fight');
  await table();
  const a = creature({name: 'Hero', pc: true}), b = creature({name: 'Medusa', x: 1, items: [snakes()]}), c = creature({name: 'Cleric', pc: true, x: 2}), d = creature({name: 'Ghoul', x: 9});
  const here = fight(a, b), elsewhere = fight(c, d);
  await start(here); await start(elsewhere); await nextTurn(elsewhere);
  assert.deepEqual(offered(b), [], 'a turn of a fight on another scene');
  await nextTurn(here);
  assert.deepEqual(offered(b), ['biting-snakes']);
  noErrors();
});

test('a player\'s client leaves the end of a fight to the GM', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat);
  await hero.actor.createEmbeddedDocuments('Item', [{name: 'Holding Smoke', type: 'effect', flags: {[ID]: {eatFire: {at: 1}}}}]); await settle();
  game.user = player;
  await combat.delete(); await settle(); game.user = gm;
  assert.equal(hero.actor.items.length, 1, 'the player deleted nothing');
  noErrors();
});

test('Amulet\'s Abeyance for two allies at once is one reaction', async () => {
  await table();
  game.modules.set('pf2e-thaum-vuln', {active: true}); settings.reactionCheckerHandlesAmulet = false; settings.baseReactions = 2;
  const thaum = creature({name: 'Thaum', pc: true, items: [reaction('amulets-abeyance', 'The target of your Exploit Vulnerability would damage you or an ally within 15 feet of you.')]});
  const ally = creature({name: 'Ally', pc: true}), foe = creature({name: 'Orc', x: 1});
  await start(fight(thaum, ally, foe));
  const effect = () => ({name: 'Effect: Amulet\'s Abeyance', type: 'effect', slug: 'effect-amulets-abeyance-thaum', system: {context: {origin: {actor: thaum.actor.uuid}}}});
  await Promise.all([ally, thaum].map(t => t.actor.createEmbeddedDocuments('Item', [effect()]))); await settle();
  assert.equal(await left(thaum), 1);
  assert.equal(Object.values(thaum.actor.flags[ID].uses)[0].count, 1);
  noErrors();
});

test('a reaction with a frequency in minutes comes back when they have passed', async () => {
  await table();
  const lucky = {...strike(), system: {...strike().system, frequency: {max: 1, per: 'PT10M'}}};
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [lucky]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  const provoke = async () => { clear(); await nextTurn(combat); await nextTurn(combat); await move(foe, 1, 0, 'step'); await move(foe, 5, 0); return prompts(hero)[0]; };
  await use(await provoke(), {by: player});
  assert.equal(await provoke(), undefined, 'not again in the same ten minutes');
  // pf2e sets the uses back at a turn, a round, a day or a rest, but not after a number of minutes.
  game.time.worldTime += 600;
  const card = await provoke();
  assert.ok(card);
  await use(card, {by: player});
  assert.equal(card.flags[ID].prompt.used, true);
  assert.equal(hero.actor.items[0].system.frequency.value, 0);
  assert.equal(await provoke(), undefined);
  noErrors();
});

test('Next Turn pressed twice in quick succession gives the skipped creature its reaction back', async () => {
  await table({initialReactions: 'deny'});
  const hero = creature({name: 'Hero', pc: true, items: [strike()]}), foe = creature({name: 'Orc', x: 1}), troll = creature({name: 'Troll', x: 2, items: [strike()]}), guard = creature({name: 'Guard', x: 3});
  const combat = fight(foe, troll, guard, hero); await start(combat);
  assert.equal(await left(troll), 0, 'no reaction before the first own turn');
  for (const turn of [1, 2]) { combat.turn = turn; Hooks.callAll('updateCombat', combat, {turn}, {}); }
  await settle(); await settle();
  assert.equal(await left(troll), 1);
  assert.equal(await left(guard), 1);
  assert.equal(await left(hero), 0, 'not their turn yet');
  assert.deepEqual(prompts(), []);
  noErrors();
});

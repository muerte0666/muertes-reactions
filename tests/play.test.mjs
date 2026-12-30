import test from 'node:test';
import assert from 'node:assert/strict';
import {ID, table, creature, reaction, fight, start, nextTurn, damage, applied, move, strikeItem, prompts, offered, use, left, noErrors, player, player2, gm, gm2} from './foundry.mjs';

const strike = () => reaction('reactive-strike', 'A creature within your reach uses a manipulate action or a move action, makes a ranged attack, or leaves a square during a move action it\'s using.');

test('leaving the reach of a creature offers its Reactive Strike to its owner and to every GM', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, x: 0, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  await start(fight(hero, foe));
  await move(foe, 5, 0);
  assert.deepEqual(offered(hero), ['reactive-strike']);
  const [card] = prompts(hero);
  assert.deepEqual([...card.whisper].sort(), ['gm', 'gm2', 'p1'], 'not the other player');
  noErrors();
});

test('a prompt goes to the GMs alone when the setting for owners is off', async () => {
  await table({showToPlayers: false});
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  await start(fight(hero, foe));
  await move(foe, 5, 0);
  assert.deepEqual([...prompts(hero)[0].whisper].sort(), ['gm', 'gm2']);
});

test('a Step, a forced move and a move outside the reach offer nothing', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  await start(fight(hero, foe));
  for (const action of ['step', 'forced', 'displace', 'teleport']) { await move(foe, 2, 0, action); await move(foe, 1, 0, action); }
  assert.deepEqual(offered(hero), []);
  await move(foe, 5, 0, 'step'); await move(foe, 9, 0);
  assert.deepEqual(offered(hero), []);
  noErrors();
});

test('the owner spends the reaction from the prompt; it is back at the start of the turn and only then', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  await move(foe, 5, 0);
  const [card] = prompts(hero);
  await use(card, {by: player2});
  assert.equal(await left(hero), 1, 'somebody else cannot spend it');
  await use(card, {by: player});
  assert.equal(await left(hero), 0);
  assert.equal(card.flags[ID].prompt.used, true);
  await nextTurn(combat);
  assert.equal(await left(hero), 1);
  noErrors();
});

test('a prompt from an earlier turn spends nothing', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  const combat = fight(hero, foe); await start(combat); await nextTurn(combat);
  await move(foe, 5, 0);
  const [card] = prompts(hero);
  await nextTurn(combat);
  await use(card, {by: player});
  assert.equal(await left(hero), 1);
  assert.ok(!card.flags[ID].prompt.used);
});

test('Shield Block is offered for physical damage to a creature with its shield raised', async () => {
  await table();
  const block = reaction('shield-block', 'While you have your shield raised, you would take physical damage from an attack.', {type: 'feat'});
  const hero = creature({name: 'Hero', pc: true, items: [block, {type: 'effect', slug: 'effect-raise-a-shield'}]}), foe = creature({name: 'Orc', x: 1}), claw = strikeItem(foe);
  await start(fight(hero, foe));
  await damage(foe, hero, claw, ['fire']);
  assert.deepEqual(offered(hero), []);
  await damage(foe, hero, claw, ['slashing']);
  assert.deepEqual(offered(hero), ['shield-block']);
  noErrors();
});

test('Ferocity is offered when the damage that drops the creature is applied', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, x: 1}), orc = creature({name: 'Orc', items: [reaction('ferocity', 'The monster is reduced to 0 HP.')]}), sword = strikeItem(hero);
  await start(fight(hero, orc));
  await damage(hero, orc, sword);
  assert.deepEqual(offered(orc), []);
  await applied(hero, orc, sword, 0);
  assert.deepEqual(offered(orc), ['ferocity']);
  noErrors();
});

test('a second GM who is not the active one does nothing', async () => {
  await table();
  const hero = creature({name: 'Hero', pc: true, items: [strike()]}), foe = creature({name: 'Orc', x: 1});
  await start(fight(hero, foe));
  game.user = gm2;
  await move(foe, 5, 0);
  game.user = gm;
  assert.deepEqual(offered(hero), []);
});

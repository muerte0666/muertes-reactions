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

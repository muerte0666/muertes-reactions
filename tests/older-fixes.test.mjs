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

const marked = token => token.actor.items.filter(i => i.flags?.[ID]?.indicator).length;

test('the marker goes when the fight is deleted', async () => {
  await table({showIndicators: true});
  const hero = creature({name: 'Hero', pc: true, owner: player, items: [strike()]}), combat = fight(hero);
  await start(combat); await combat.delete(); await settle();
  assert.equal(marked(hero), 0);
  noErrors();
});

const ending = () => reaction('last-word', 'Your turn ends.');

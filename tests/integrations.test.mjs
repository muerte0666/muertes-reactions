import test from 'node:test';
import assert from 'node:assert/strict';
import {handledElsewhere, abeyanceOrigin, noteThaumAbeyance, thaumHandlesAbeyance} from '../scripts/integrations.js';

const setGame = ({active = true, handoff = false, throws = false} = {}) => {
  globalThis.game = {
    modules: new Map([['pf2e-thaum-vuln', {active}]]),
    settings: {get: (id, key) => { if (throws) throw new Error('not registered'); assert.equal(key, 'reactionCheckerHandlesAmulet'); return handoff; }},
    combat: null, time: {worldTime: 100},
  };
};

test('Amulet\'s Abeyance is left to pf2e-thaum-vuln unless it hands the reaction over', () => {
  setGame({active: true, handoff: false});
  assert.ok(handledElsewhere('amulets-abeyance'));
  assert.equal(handledElsewhere('ring-bell'), null, 'thaum-vuln offers no Ring Bell button');
  assert.equal(handledElsewhere('implements-interruption'), null, 'only roll options, no prompt');
  setGame({active: true, handoff: true});
  assert.equal(handledElsewhere('amulets-abeyance'), null, 'setting hands it to the reaction module');
  setGame({active: false});
  assert.equal(handledElsewhere('amulets-abeyance'), null, 'module not active');
  setGame({active: true, throws: true});
  assert.ok(thaumHandlesAbeyance(), 'older thaum-vuln without the setting handles it itself');
});

test('abeyance origin only from the main effect', () => {
  const effect = (slug, actor) => ({type: 'effect', slug, system: {context: {origin: {actor}}}});
  assert.equal(abeyanceOrigin(effect('effect-amulets-abeyance-sol', 'Actor.thaum')), 'Actor.thaum');
  assert.equal(abeyanceOrigin(effect('effect-amulets-abeyance-lingering', 'Actor.thaum')), null);
  assert.equal(abeyanceOrigin(effect('effect-rage', 'Actor.x')), null);
  assert.equal(abeyanceOrigin({type: 'feat', slug: 'effect-amulets-abeyance-x'}), null);
});

test('spending the thaumaturge reaction when thaum-vuln applies the effect', async () => {
  setGame({active: true, handoff: false});
  const reaction = {slug: 'amulets-abeyance'};
  const thaum = {uuid: 'Actor.thaum', items: [reaction]};
  const combat = {started: true, combatants: [{actor: thaum}]};
  globalThis.game.combat = combat;
  const calls = [];
  const deps = {activeGM: () => true, turnKey: () => 'K', setting: () => true, consume: async (c, item, o) => { calls.push([item, o.triggerId]); }};
  const effect = {type: 'effect', slug: 'effect-amulets-abeyance-sol', system: {context: {origin: {actor: 'Actor.thaum'}}}};
  assert.equal(await noteThaumAbeyance(effect, deps), true);
  assert.equal(calls.length, 1);
  assert.match(calls[0][1], /^thaum-abeyance:Actor\.thaum:K:100$/);
  // Not when this module prompts itself, when tracking is off, or when not the active GM.
  setGame({active: true, handoff: true}); globalThis.game.combat = combat;
  assert.equal(await noteThaumAbeyance(effect, deps), false);
  setGame({active: true, handoff: false}); globalThis.game.combat = combat;
  assert.equal(await noteThaumAbeyance(effect, {...deps, setting: () => false}), false);
  assert.equal(await noteThaumAbeyance(effect, {...deps, activeGM: () => false}), false);
  assert.equal(calls.length, 1);
});

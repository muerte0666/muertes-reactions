import test from 'node:test';
import assert from 'node:assert/strict';
import {postPrompt, noteNativeUse} from '../scripts/engine.js';
import {tokenMovementEvent} from '../scripts/movement.js';
import {restriction} from '../scripts/core.js';
import {cannotReact, turnKey} from '../scripts/state-service.js';
import {triggerMatches, profile} from '../scripts/catalog.js';

const ID = 'muertes-reactions';

test('a downed creature can use only death-triggered reactions, and only at 0 HP', () => {
  const downed = hp => ({items: [{type: 'condition', isActive: true, slug: 'unconscious', name: 'Unconscious'}], flags: {}, system: {attributes: {hp: {value: hp}}}, getRollOptions: () => []});
  assert.equal(restriction(downed(0), {slug: 'ferocity', traits: []}), null);
  assert.equal(restriction(downed(0), {slug: 'shield-block', traits: []}), 'Dead or unconscious');
  assert.equal(restriction(downed(5), {slug: 'ferocity', traits: []}), 'Dead or unconscious', 'asleep, not dropped');
  const c = {actor: downed(0), isDefeated: true, token: {}};
  assert.equal(cannotReact(c, {slug: 'ferocity', type: 'action'}), false);
  assert.equal(cannotReact(c, {slug: 'shield-block', type: 'action'}), true);
  assert.equal(cannotReact({...c, hidden: true}, {slug: 'ferocity', type: 'action'}), true);
});

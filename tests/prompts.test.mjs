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

test('only the last stretch of a move carries its end position', () => {
  const token = {actor: {}, uuid: 'T', width: 1, height: 1};
  const move = pending => ({id: 'm', origin: {x: 0, y: 0}, destination: {x: 100, y: 0, action: 'walk'}, passed: {waypoints: []}, pending: {waypoints: pending}});
  const grid = {isGridless: true};
  assert.equal(tokenMovementEvent(token, move([]), {}, grid).endToken._mrxPosition.x, 100);
  assert.equal(tokenMovementEvent(token, move([{x: 200}]), {}, grid).endToken, undefined);
  assert.equal(tokenMovementEvent(token, move([]), {mrxSkip: true}, grid), undefined);
});

test('victims named in the trigger: you, you or an ally, the owner dying, an ally\'s condition', () => {
  const mk = (n, alliance) => ({uuid: 'Actor.' + n, alliance, flags: {}, type: 'npc'});
  const me = mk('me', 'opposition'), pal = mk('pal', 'opposition'), hero = mk('hero', 'party');
  const hit = target => ({kind: 'damage', actor: hero, target, damageTypes: ['fire'], outcome: 'success', applied: true});
  const p = trigger => ({id: 'x', trigger});
  for (const who of [me, pal]) assert.ok(triggerMatches(p('An effect would deal fire damage to you or an ally within range'), hit(who), me));
  assert.ok(!triggerMatches(p('An effect would deal fire damage to you or an ally within range'), hit(hero), me));
  assert.ok(triggerMatches(p('You would take damage from a Strike while one of your undead companions is adjacent to you.'), hit(me), me));
  assert.ok(!triggerMatches(p('You would take damage from a Strike while one of your undead companions is adjacent to you.'), hit(pal), me));
  assert.ok(triggerMatches(p('you dies'), {kind: 'death', actor: me}, me));
  assert.ok(!triggerMatches(p('you dies'), {kind: 'death', actor: hero}, me));
  const dying = actor => ({kind: 'condition', condition: 'dying', actor});
  assert.ok(triggerMatches(p("The Dying condition of an ally you're observing would increase."), dying(pal), me));
  assert.ok(!triggerMatches(p("The Dying condition of an ally you're observing would increase."), dying(me), me));
  assert.ok(triggerMatches(p('You hit a creature.'), {kind: 'attack', actor: me, target: hero, outcome: 'success'}, me), '"you hit" is the attacker, not the target');
});

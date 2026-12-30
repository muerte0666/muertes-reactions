import test from 'node:test';
import assert from 'node:assert/strict';
import {postPrompt, noteNativeUse} from '../scripts/engine.js';
import {tokenMovementEvent} from '../scripts/movement.js';
import {restriction} from '../scripts/core.js';
import {cannotReact, turnKey} from '../scripts/state-service.js';
import {triggerMatches, profile} from '../scripts/catalog.js';

const ID = 'muertes-reactions';
test('one card per trigger and creature; a new trigger in the same turn is a new card', async () => {
  const saved = {game: globalThis.game, ChatMessage: globalThis.ChatMessage};
  const item = {id: 'I', uuid: 'Item.I', slug: 'x', name: 'X', type: 'action', system: {actionType: {value: 'reaction'}, description: {value: '<p><strong>Trigger</strong> You are hit.</p>'}}};
  const actor = {uuid: 'Actor.A', name: 'A', type: 'character', items: [item], flags: {}, system: {attributes: {hp: {value: 9}}}, getRollOptions: () => [], testUserPermission: () => true};
  const messages = new Map(), created = [];
  const combat = {id: 'C1', round: 1, turn: 0, combatant: {id: 'K'}, flags: {[ID]: {epoch: 'E'}}, started: true};
  const c = {id: 'K', actor, parent: combat, flags: {}, token: {uuid: 'T'}};
  Object.assign(globalThis, {
    ChatMessage: {getSpeaker: () => ({}), create: async data => { const m = {id: String(created.length), ...data, update: async u => { m.content = u.content; }}; created.push(m); messages.set(m.id, m); return m; }},
    game: {combat, messages, users: Object.assign([{id: 'gm', isGM: true}], {get: () => ({isGM: true})}), user: {id: 'gm'}, time: {worldTime: 0}, i18n: {localize: k => k}, settings: {get: (_m, k) => k === 'promptTimeout' ? 0 : k === 'showToPlayers'}}
  });
  try {
    const entry = () => [{item, free: true}];
    await postPrompt({combatant: c, entries: entry()}, {id: 'e1', kind: 'attack'});
    assert.equal(created.length, 1);
    assert.equal(created[0].flags[ID].prompt.turn, turnKey(combat));
    await postPrompt({combatant: c, entries: entry()}, {id: 'e1', kind: 'attack'});
    assert.equal(created.length, 1, 'no second card for the same trigger');
    await postPrompt({combatant: c, entries: entry()}, {id: 'e2', kind: 'attack'});
    assert.equal(created.length, 2, 'an offer that was not used does not stop the next one');
    combat.round = 2;
    await postPrompt({combatant: c, entries: entry()}, {id: 'e3', kind: 'attack'});
    assert.equal(created.length, 3, 'offered again next turn');
  } finally { Object.assign(globalThis, saved); }
});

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

test('the card pf2e posts by itself when a creature is defeated is not a use of the reaction', async () => {
  const item = {id: 'F', slug: 'ferocity', type: 'action', system: {deathNote: true, actionType: {value: 'reaction'}}};
  const combatant = {isDefeated: true, get flags() { throw Error('state was read: the reminder was treated as a use'); }};
  await noteNativeUse({id: 'm', item, actor: {combatant}, flags: {pf2e: {}}});
});

test('a trigger behind a translation link is resolved', () => {
  const saved = globalThis.game;
  globalThis.game = {i18n: {localize: k => k === 'PF2E.X' ? '<p><strong>Trigger</strong> The monster is reduced to 0 HP.</p>' : k}};
  try {
    const item = text => ({slug: 'pt-x', type: 'action', name: 'X', system: {description: {value: text}}});
    assert.equal(profile(item('<p>@Localize[PF2E.X]</p>')).trigger, 'The monster is reduced to 0 HP.');
    assert.equal(profile(item('<p>@Localize[PF2E.Missing]</p>')).trigger, '');
  } finally { globalThis.game = saved; }
});

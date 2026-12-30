import test from 'node:test';
import assert from 'node:assert/strict';

// Foundry saves "a.b" as {a: {b}} at any depth, and merges into what is already stored.
class Replacement { constructor(value) { this.value = value; } }
const expand = v => { if (!v || typeof v !== 'object' || Array.isArray(v)) return v; if (v instanceof Replacement) return new Replacement(expand(v.value)); const out = {}; for (const [key, x] of Object.entries(v)) { const p = key.split('.'), last = p.pop(); (p.reduce((o, k) => o[k] ??= {}, out))[last] = expand(x); } return out; };
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) { if (v instanceof Replacement) a[k] = structuredClone(v.value); else if (v && typeof v === 'object' && !Array.isArray(v)) merge(a[k] ??= {}, v); else a[k] = v; } return a; };
const doc = o => Object.assign(o, {async update(d) { merge(o, expand(d)); return o; }, async setFlag(s, k, v) { return o.update({flags: {[s]: {[k]: v}}}); }});
const ID = 'muertes-reactions';

test('a reaction that works once per day is used up, and undoing it gives it back', async () => {
  const settings = {enabled: true, baseReactions: 1, initialReactions: 'allow', customPools: [], showIndicators: false, postUsedMessages: true};
  const gm = {id: 'gm', isGM: true}, messages = new Map();
  Object.assign(globalThis, {_replace: v => new Replacement(v), Hooks: {on() {}, once() {}, callAll() {}}, ui: {notifications: {warn() {}}},
    foundry: {utils: {randomID: () => 'r'}, applications: {api: {ApplicationV2: class {}, HandlebarsApplicationMixin: b => b, DialogV2: {}}}},
    ChatMessage: {getSpeaker: () => ({}), create: async d => { const m = doc({id: `m${messages.size}`, author: gm, ...d}); messages.set(m.id, m); return m; }},
    game: {user: gm, users: Object.assign([gm], {activeGM: gm}), mrx: {enabled: true}, settings: {get: (_m, k) => settings[k]}, time: {worldTime: 100}, messages, i18n: {localize: k => k, format: k => k}}});
  const actor = doc({id: 'a', uuid: 'Actor.a', name: 'Hero', type: 'character', flags: {}, items: [], ownership: {}, system: {attributes: {hp: {value: 10}}}, getRollOptions: () => [], testUserPermission: () => true,
    async createEmbeddedDocuments(_t, l) { return l.map(s => { const i = doc({...s, id: `e${actor.items.length}`, delete: async () => { actor.items.splice(actor.items.indexOf(i), 1); }}); actor.items.push(i); return i; }); }});
  const item = doc({id: 'i', uuid: 'Actor.a.Item.i', name: 'Lucky Break', type: 'feat', slug: 'lucky-break', flags: {}, system: {slug: 'lucky-break', actionType: {value: 'reaction'}, traits: {value: []}, description: {value: '<p><strong>Frequency</strong> once per day</p>'}}});
  actor.items.push(item);
  const c = doc({id: 'k', uuid: 'Combat.c.Combatant.k', actor, flags: {}, token: null});
  const combat = doc({id: 'c', started: true, round: 1, turn: 0, combatant: c, combatants: new Map([['k', c]]), flags: {[ID]: {epoch: 'E'}}}); c.parent = combat;
  game.combat = combat; game.combats = new Map([['c', combat]]);
  const {consume, available, undoReaction, saveState, stateOf} = await import('../scripts/state-service.js');
  const refresh = async (left = 1) => { const s = structuredClone(stateOf(c)); for (const p of s.pools) p.remaining = left; await saveState(c, s); };
  await refresh(); assert.equal(available(c, item), true);
  await consume(c, item); await refresh();
  assert.equal(available(c, item), false, 'used up for the day');
  game.time.worldTime += 86400; assert.equal(available(c, item), true, 'back on the next day'); game.time.worldTime -= 86400;
  await refresh(0); await undoReaction([...messages.keys()].at(-1), gm);
  assert.equal(available(c, item), true, 'back after undo');
  assert.deepEqual(actor.items.map(i => i.name), ['Lucky Break']);
});

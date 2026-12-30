import test from 'node:test';
import assert from 'node:assert/strict';

// Foundry merges a saved flag into the stored one, so a removed key comes back unless the flag is replaced.
class Replacement { constructor(value) { this.value = value; } }
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) { if (v instanceof Replacement) a[k] = structuredClone(v.value); else if (v && typeof v === 'object' && !Array.isArray(v)) merge(a[k] ??= {}, v); else a[k] = v; } return a; };
test('reaction settings of an actor: shown as saved, and "World default" can be chosen again', async () => {
  let html, answer;
  globalThis._replace = v => new Replacement(v);
  globalThis.Hooks ??= {on() {}, once() {}};
  globalThis.foundry = {applications: {api: {ApplicationV2: class {}, HandlebarsApplicationMixin: b => b, DialogV2: {wait: async o => { html = o.content; return answer; }}}}};
  globalThis.game = {user: {isGM: true}};
  const {configureActor} = await import('../scripts/apps.js');
  const actor = {name: 'Hero', flags: {}, async update(d) { merge(this, d); return this; }, async setFlag(s, k, v) { return this.update({flags: {[s]: {[k]: v}}}); }};
  answer = {base: 2, initial: 'deny', pools: []}; await configureActor({actor});
  assert.equal(actor.flags['muertes-reactions'].config.initial, 'deny');
  answer = {base: null, initial: 'inherit', pools: []}; await configureActor({actor});
  assert.match(html, /value="deny" selected/);
  assert.equal(actor.flags['muertes-reactions'].config.initial, undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';

// Importing every module with minimal Foundry stubs catches broken imports/exports (ES module link errors).
test('all modules link and main.js registers its hooks', async () => {
  const hooks = [];
  globalThis.Hooks = {on: (n) => hooks.push(n), once: (n) => hooks.push(n)};
  globalThis.foundry = {applications: {api: {ApplicationV2: class {}, HandlebarsApplicationMixin: base => base, DialogV2: {}}}};
  globalThis.game = {};
  for (const file of ['core', 'catalog', 'trigger-text', 'legacy', 'detector-context', 'reference-detectors', 'state-service', 'engine', 'settings', 'conflicts', 'recall', 'movement', 'share-life', 'eat-fire', 'disorienting-opening', 'integrations', 'manual', 'apps', 'main'])
    await import(`../scripts/${file}.js`);
  for (const name of ['init', 'ready', 'combatStart', 'updateCombat', 'deleteCombat', 'deleteCombatant', 'createChatMessage', 'updateChatMessage', 'renderChatMessageHTML', 'targetToken', 'preMoveToken', 'moveToken', 'deleteItem', 'updateWorldTime', 'createItem', 'updateItem', 'renderActorSheet', 'chatMessage'])
    assert.ok(hooks.includes(name), `hook ${name} registered`);
});

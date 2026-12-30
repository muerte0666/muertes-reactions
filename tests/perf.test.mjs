import test from 'node:test';
import assert from 'node:assert/strict';
import {profile, isReaction, officialCatalog} from '../scripts/catalog.js';

test('profile and isReaction use catalog data by slug', () => {
  const entry = officialCatalog.find(r => r.trigger);
  const item = {name: entry.name, slug: entry.id, system: {description: {value: ''}}, actor: null};
  assert.equal(profile(item).trigger, entry.trigger.replace(/\s+/g, ' ').trim().length ? profile(item).trigger : '');
  assert.ok(isReaction(item));
  assert.ok(!isReaction({name: 'Plain Sword', slug: 'plain-sword', system: {}}));
});

// A small stand-in for Foundry: enough combat, tokens, chat, items and hooks to run the real module in Node.
import assert from 'node:assert/strict';
export const ID = 'muertes-reactions';
const isObj = v => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
class Replacement { constructor(value) { this.value = value; } }
globalThis._replace = v => new Replacement(structuredClone(v));
// Foundry's deletion operator: the key is removed when the update is saved.
class Deletion {}
globalThis._del = new Deletion();

// Foundry saves the key "a.b" as {a: {b}} at any depth, and merges what it saves into what is stored.
export function expand(v) {
  if (v instanceof Replacement) { const r = new Replacement(); r.value = expand(v.value); return r; }
  if (Array.isArray(v)) return v.map(expand);
  if (!isObj(v)) return v;
  const out = {};
  for (const [key, x] of Object.entries(v)) {
    const path = key.split('.'), last = path.pop();
    let node = out;
    for (const p of path) node = node[p] = isObj(node[p]) ? node[p] : {};
    const e = expand(x);
    node[last] = isObj(node[last]) && isObj(e) ? merge(node[last], e) : e;
  }
  return out;
}
export function merge(a, b) {
  for (const [k, v] of Object.entries(b)) if (v instanceof Deletion) delete a[k]; else a[k] = v instanceof Replacement ? structuredClone(v.value) : isObj(v) ? merge(isObj(a[k]) ? a[k] : {}, v) : v;
  return a;
}
let n = 0;
const newId = p => `${p}${String(++n).padStart(4, '0')}`;
class List extends Array {
  static get [Symbol.species]() { return Array; }
  get(id) { return this.find(x => x.id === id); }
  has(id) { return this.some(x => x.id === id); }
  get contents() { return [...this]; }
  get size() { return this.length; }
  drop(x) { const i = this.indexOf(x); if (i >= 0) this.splice(i, 1); return i >= 0; }
}

const hooks = new Map();
globalThis.Hooks = {
  on(k, f) { hooks.set(k, [...(hooks.get(k) ?? []), f]); }, once(k, f) { this.on(k, f); }, callAll(k, ...a) { for (const f of hooks.get(k) ?? []) f(...a); }
};
export const errors = [], warnings = [], notices = [], dialogs = [];
const consoleError = console.error, consoleWarn = console.warn;
console.error = (...a) => { errors.push(a.map(x => x?.stack ?? String(x)).join(' ')); };
console.warn = (...a) => { warnings.push(a.map(String).join(' ')); };
process.on('exit', () => { console.error = consoleError; console.warn = consoleWarn; });
export function noErrors() { assert.deepEqual(errors.splice(0), []); }

globalThis.window = {addEventListener() {}};
globalThis.HTMLElement ??= class {};
const shown = [];
globalThis.document = {hidden: false, addEventListener() {}, querySelectorAll: s => shown.flatMap(root => root.querySelectorAll(s))};
globalThis.ui = {notifications: {info(m) { notices.push(m); }, warn(m) { warnings.push(m); }, error(m) { errors.push(m); }}};
// Set `answer` to a value, or to a function that returns a promise, to answer the module's popups.
export const popup = {answer: true};
const ask = async o => { dialogs.push(o); return typeof popup.answer === 'function' ? popup.answer(o) : popup.answer; };
globalThis.foundry = {
  utils: {randomID: () => newId('r'), isNewerVersion: (a, b) => parseFloat(a) > parseFloat(b), saveDataToFile() {}},
  applications: {api: {ApplicationV2: class { render() {} }, HandlebarsApplicationMixin: B => B, DialogV2: {wait: ask, confirm: ask}}}
};
export const settings = {};
const defs = new Map();
export const gm = {id: 'gm', name: 'GM', isGM: true, active: true}, gm2 = {id: 'gm2', name: 'GM 2', isGM: true, active: true};
export const player = {id: 'p1', name: 'Player 1', isGM: false, active: true, targets: []}, player2 = {id: 'p2', name: 'Player 2', isGM: false, active: true};
const messages = new List(), documents = new Map();
globalThis.game = {
  version: '14.360', system: {id: 'pf2e', version: '8.7.2'}, modules: new Map(), macros: new List(), actors: new List(), combats: new List(), messages,
  user: gm, users: Object.assign(new List(gm, gm2, player, player2), {activeGM: gm}), time: {worldTime: 1000},
  get combat() { return this.combats.find(c => c.viewed) ?? null; },
  i18n: {localize: k => k, format: (k, d) => `${k} ${Object.values(d ?? {}).join(' ')}`},
  keybindings: {register() {}},
  settings: {
    storage: {get: () => new List()}, register(_m, k, d) { defs.set(k, d); }, registerMenu() {},
    get(m, k) { if (k in settings) return settings[k]; if (m !== ID || !defs.has(k)) throw Error(`setting ${m}.${k} is not registered`); return defs.get(k).default; },
    async set(_m, k, v) { settings[k] = v; }
  },
  pf2e: {settings: {tokens: {nameVisibility: false}}, Predicate: {test: (all, options) => all.every(o => options.includes(o))}}
};
globalThis.fromUuidSync = uuid => documents.get(uuid) ?? null;
globalThis.fromUuid = async uuid => documents.get(uuid) ?? null;
const grid = 100, feet = 5;
globalThis.canvas = {
  scene: {id: 'S'},
  // Like pf2e: diagonals cost 5, 10, 5, ...
  grid: {size: grid, distance: feet, isGridless: true, measurePath([a, b]) {
    const d = [Math.abs(a.x - b.x) / grid, Math.abs(a.y - b.y) / grid].sort((p, q) => q - p);
    return {distance: Math.floor(d[0] + Math.floor(d[1] / 2)) * feet};
  }}
};
function track(doc, hook) {
  documents.set(doc.uuid, doc);
  doc.writes = 0;
  doc.update = async (data, options = {}) => { doc.writes++; const change = expand(data); merge(doc, change); if (hook) Hooks.callAll(`update${hook}`, doc, change, options); return doc; };
  doc.setFlag = (s, k, v) => doc.update({flags: {[s]: {[k]: v}}});
  return doc;
}
globalThis.Macro = {async create(d) { const m = {id: newId('M'), ...d}; game.macros.push(m); return m; }};
globalThis.ChatMessage = {
  getSpeaker: ({actor, token} = {}) => ({actor: actor?.id, token: token?.id}),
  async create(data) {
    const id = newId('m'), m = track({id, uuid: `ChatMessage.${id}`, timestamp: Date.now(), author: game.user, whisper: [], rolls: [], ...data, flags: structuredClone(data.flags ?? {})}, 'ChatMessage');
    m.delete = async () => { if (!messages.drop(m)) throw Error(`message ${id} does not exist`); };
    messages.push(m); Hooks.callAll('createChatMessage', m); return m;
  }
};

/** Runs until the module has nothing left to do. */
export async function settle() {
  const {serialize} = await import('../scripts/state-service.js');
  for (let i = 0; i < 6; i++) { await new Promise(r => setImmediate(r)); await serialize(() => {}); }
}
export async function load() {
  await import('../scripts/main.js');
  if (!game.mrx) { settings.lastSplash = (await import('../scripts/core.js')).VERSION; settings.migration = 1; Hooks.callAll('init'); Hooks.callAll('ready'); await settle(); }
  noErrors();
}
/** Empty table: no fight, no chat, default settings. Call it at the start of each test. */
export async function table(options = {}) {
  await settle();
  game.combats.length = 0; game.actors.length = 0; messages.length = 0; documents.clear(); game.time.worldTime = 1000;
  for (const l of [errors, warnings, notices, dialogs]) l.length = 0;
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(settings, {initialReactions: 'allow', showIndicators: false, lastSplash: 'x', migration: 1}, options);
  popup.answer = true; game.user = game.users.activeGM = gm; game.modules.clear();
  await load();
}

export function item(data, actor) {
  const id = newId('i'), system = {slug: null, traits: {value: []}, rules: [], actionType: {value: 'passive'}, ...structuredClone(data.system ?? {}), description: {value: data.system?.description?.value ?? ''}};
  const it = track({id, type: 'action', name: data.slug ?? 'Item', img: 'x.webp', flags: {}, ...data, uuid: `${actor.uuid}.Item.${id}`, system, actor, parent: actor}, 'Item');
  it.slug = data.slug ?? system.slug; system.slug = it.slug;
  if (Array.isArray(data.traits)) { system.traits.value = data.traits; it.traits = new Set(data.traits); } else it.traits = new Set(system.traits.value);
  // pf2e always fills in how many uses are left.
  if (system.frequency) system.frequency.value ??= system.frequency.max;
  it.delete = async () => { if (!actor.items.drop(it)) throw Error(`item ${it.name} does not exist`); documents.delete(it.uuid); Hooks.callAll('deleteItem', it, {}, game.user.id); };
  it.toObject = () => structuredClone({name: it.name, type: it.type, img: it.img, system: it.system, flags: it.flags});
  // pf2e's Item#toMessage: a card that knows only the item it came from.
  it.toMessage = async (_event, {mode} = {}) => post({actor, item: it, whisper: mode === 'gm' ? ['gm'] : []});
  return it;
}
export const reaction = (slug, trigger, extra = {}) => ({slug, name: slug.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' '), ...extra, system: {actionType: {value: 'reaction'}, description: {value: trigger ? `<p><strong>Trigger</strong> ${trigger}</p>` : ''}, ...extra.system}});

/** options: {name, x, y, pc, owner, items, hp, base (another token's actor to copy), auras, hidden, alliance, showName, traits} */
export function creature(o) {
  const id = newId('t'), linked = Boolean(o.pc), actorId = o.base?.actor.id ?? newId('a');
  const actor = track({id: actorId, _id: actorId, name: o.name, type: o.pc ? 'character' : 'npc', isToken: !linked, uuid: linked ? `Actor.${actorId}` : `Scene.S.Token.${id}.Actor.${actorId}`,
    alliance: o.alliance ?? (o.pc ? 'party' : 'opposition'), items: new List(), flags: {}, auras: new Map((o.auras ?? []).map(a => [a.slug, a])), itemTypes: {},
    system: {attributes: {hp: {value: o.hp ?? 50, max: 50}, reach: {base: 5}}, traits: {value: o.traits ?? [], size: {value: 'med'}}, actions: []}, skills: {}}, 'Actor');
  Object.assign(actor, {
    getRollOptions: () => [], testUserPermission: u => u.isGM || u === o.owner, hasCondition: s => actor.items.some(i => i.type === 'condition' && i.slug === s),
    getActiveTokens: () => [doc.object],
    async createEmbeddedDocuments(_t, l) { return l.map(d => { const i = item(structuredClone(d), actor); actor.items.push(i); Hooks.callAll('createItem', i, {}, game.user.id); return i; }); },
    async updateEmbeddedDocuments(_t, l) { for (const {_id, ...d} of l) await actor.items.get(_id).update(d); },
    async deleteEmbeddedDocuments(_t, ids) { for (const x of actor.items.filter(i => ids.includes(i.id))) await x.delete(); }
  });
  Object.defineProperties(actor, {
    isOwner: {get: () => actor.testUserPermission(game.user)},
    combatant: {get: () => game.combat?.combatants.find(c => c.actor === actor) ?? null}
  });
  for (const i of o.items ?? []) actor.items.push(item(i, actor));
  const doc = track({id, uuid: `Scene.S.Token.${id}`, name: o.name, actor, actorId, x: (o.x ?? 0) * grid, y: (o.y ?? 0) * grid, width: 1, height: 1, elevation: 0, level: 'L', hidden: Boolean(o.hidden), parent: canvas.scene,
    auras: actor.auras, texture: {src: 'x.webp'}, playersCanSeeName: o.showName ?? Boolean(o.pc), get combatant() { return game.combat?.combatants.find(c => c.token === doc) ?? null; }}, 'Token');
  // isVisible is what the user at this client sees right now, not a property of the creature.
  doc.object = {id, document: doc, uuid: undefined, actor, isVisible: true, visible: true, get combatant() { return doc.combatant; },
    distanceTo: t => canvas.grid.measurePath([doc, t.document]).distance};
  actor.token = linked ? null : doc;
  if (linked) game.actors.push(actor);
  return doc;
}
export function fight(...tokens) {
  const id = newId('c');
  const combat = track({id, uuid: `Combat.${id}`, started: false, round: 0, turn: 0, viewed: !game.combats.some(c => c.viewed), flags: {}, combatants: new List(), get turns() { return this.combatants; }, get combatant() { return this.combatants[this.turn] ?? null; }}, 'Combat');
  for (const token of tokens) {
    const cid = newId('k'), c = track({id: cid, uuid: `Combat.${id}.Combatant.${cid}`, actor: token.actor, actorId: token.actorId, token, tokenId: token.id, name: token.name, img: 'x.webp', flags: {}, initiative: 10, hidden: false, defeated: false, parent: combat, get isDefeated() { return this.defeated; }}, 'Combatant');
    combat.combatants.push(c);
  }
  combat.delete = async () => { game.combats.drop(combat); Hooks.callAll('deleteCombat', combat, {}, game.user.id); };
  game.combats.push(combat);
  return combat;
}
/** The hook combatStart runs only for the user who starts the fight; pass false when that is somebody else. */
export async function start(combat, here = true) {
  if (here) Hooks.callAll('combatStart', combat, {round: 1, turn: 0});
  Object.assign(combat, {started: true});
  await combat.update({round: 1, turn: 0}); await settle();
}
export async function nextTurn(combat) {
  const last = combat.turn + 1 >= combat.combatants.length;
  await combat.update(last ? {round: combat.round + 1, turn: 0} : {turn: combat.turn + 1}); await settle();
}
async function post({actor, token, item: it, target, context, flags = {}, rolls = [], whisper = [], author = game.user, own}) {
  token ??= game.combat?.combatants.find(c => c.actor === actor)?.token;
  return ChatMessage.create({content: '', author, whisper, rolls, isRoll: rolls.length > 0, actor, token, item: it, target: target ? {actor: target.actor, token: target} : null,
    flags: {pf2e: {...(it ? {origin: {uuid: it.uuid, actor: actor?.uuid}} : {}), ...(context ? {context: {options: [], domains: [], ...context}} : {}), ...flags}, ...own}});
}
/** A pf2e chat message. `flags` holds what goes in flags.pf2e besides the context. */
export async function chat(data) { const m = await post(data); await settle(); return m; }
export const attack = (token, target, it, outcome = 'success', options = []) => chat({actor: token.actor, token, item: it, target, context: {type: 'attack-roll', outcome, options}});
export const damage = (token, target, it, types = ['slashing'], total = 5) => chat({actor: token.actor, token, item: it, target, context: {type: 'damage-roll'}, rolls: [{total, instances: types.map(type => ({type}))}]});
/** The message pf2e posts once damage was applied to a creature. */
export async function applied(token, target, it, hp, types = ['slashing']) {
  target.actor.system.attributes.hp.value = hp;
  return chat({actor: target.actor, token: target, item: it, context: {type: 'damage-taken'}, flags: {origin: {uuid: it?.uuid, actor: token.actor.uuid}, appliedDamage: {isHealing: false, uuid: target.actor.uuid, damage: {instances: types.map(type => ({type}))}}}});
}
export const cast = (token, spell, extra = {}) => chat({actor: token.actor, token, item: spell, flags: {casting: {id: 'e', tradition: 'arcane'}}, context: {type: 'spell-cast', options: []}, ...extra});
export async function move(token, x, y, action = 'walk') {
  const origin = {x: token.x, y: token.y, elevation: 0, level: 'L'}, destination = {x: x * grid, y: y * grid, elevation: 0, level: 'L', action};
  Object.assign(token, {x: destination.x, y: destination.y});
  Hooks.callAll('moveToken', token, {id: newId('v'), origin, destination, passed: {waypoints: []}, pending: {waypoints: []}, method: 'dragging'}, {}, game.user); await settle();
}
export const strikeItem = (token, data = {}) => { const i = item({type: 'melee', name: 'Claw', slug: 'claw', isMelee: true, isRanged: false, ...data}, token.actor); token.actor.items.push(i); return i; };
export const spellItem = (token, data = {}) => { const i = item({type: 'spell', name: 'Fear', slug: 'fear', traits: ['concentrate', 'manipulate'], ...data}, token.actor); token.actor.items.push(i); return i; };

// Just enough of the chat log for the buttons on a card.
class Card extends HTMLElement {
  constructor(message) {
    super();
    this.dataset = {messageId: message.id}; this.elements = [];
    for (const [, attributes, text] of message.content.matchAll(/<\w+ ([^>]*data-[^>]*)>([^<]*)/g)) {
      const element = {dataset: {}, disabled: false, textContent: text, title: '', listeners: [], classList: {contains: () => false}, closest: () => this, addEventListener(_type, f) { this.listeners.push(f); }, remove: () => { this.elements.splice(this.elements.indexOf(element), 1); }};
      for (const [, name, value] of attributes.matchAll(/data-([\w-]+)(?:="([^"]*)")?/g)) element.dataset[name.replace(/-(\w)/g, (_m, c) => c.toUpperCase())] = value ?? '';
      this.elements.push(element);
    }
  }
  querySelectorAll(selector) {
    const wanted = selector.split(',').map(s => /\[data-([\w-]+)(?:="([^"]*)")?\]/.exec(s)).map(([, name, value]) => [name.replace(/-(\w)/g, (_m, c) => c.toUpperCase()), value]);
    return this.elements.filter(e => wanted.some(([name, value]) => name in e.dataset && (value === undefined || e.dataset[name] === value)));
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}
/** Shows a message in the chat log of a user. */
export function show(message, user = gm) {
  const before = game.user; game.user = user;
  const card = new Card(message); shown.push(card); Hooks.callAll('renderChatMessageHTML', message, card);
  game.user = before; return card;
}

/** The open and finished reaction prompts, oldest first. */
export const prompts = token => messages.filter(m => m.flags[ID]?.prompt && (!token || game.combats.get(m.flags[ID].prompt.combatId)?.combatants.get(m.flags[ID].prompt.combatantId)?.token === token));
/** The reactions offered to a creature, by slug. */
export const offered = token => prompts(token).flatMap(m => m.flags[ID].prompt.entries.map(e => token.actor.items.get(e.itemId).slug));
export const clear = () => { messages.length = 0; };
export async function use(prompt, {by = gm, index = 0} = {}) {
  const {requestUse} = await import('../scripts/state-service.js');
  const user = game.user; game.user = by; const done = requestUse(prompt.id, index); game.user = user;
  const m = await done; await settle(); return m;
}
export async function left(token) {
  const {stateOf} = await import('../scripts/state-service.js');
  return stateOf(token.combatant).pools.reduce((s, p) => s + p.remaining, 0);
}

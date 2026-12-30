// Cooperation with other modules. When another active module already provides a reaction's UI, this module must not
// offer a second copy of it (two buttons for one reaction); it only does the bookkeeping the other module does not.
import {ID, slug, items} from './core.js';

export const THAUM_ID = 'pf2e-thaum-vuln';
export const thaumVulnActive = () => Boolean(globalThis.game?.modules?.get(THAUM_ID)?.active);

// pf2e-thaum-vuln adds its own "Use Amulet's Abeyance" button to damage messages unless its setting
// "PF2e Reaction Checker Handles Amulet" is on, which hands the reaction over to a reaction module (this one).
// An older thaum-vuln without that setting always handles it itself.
export function thaumHandlesAbeyance() {
  if (!thaumVulnActive()) return false;
  try { return !game.settings.get(THAUM_ID, 'reactionCheckerHandlesAmulet'); } catch { return true; }
}

/** Reason a reaction is provided by another module (so no prompt is created here), or null. */
export function handledElsewhere(reactionSlug) {
  if (reactionSlug === 'amulets-abeyance' && thaumHandlesAbeyance()) return 'pf2e-thaum-vuln offers its own Amulet\'s Abeyance button';
  return null;
}

/**
 * pf2e-thaum-vuln applies "Effect: Amulet's Abeyance (<thaumaturge>)" to the protected ally and records the thaumaturge in
 * the effect's origin. Return the thaumaturge's actor UUID for such an effect, else null. The lingering-damage companion
 * effect is not the trigger (one use can create both).
 */
export function abeyanceOrigin(item) {
  if (item?.type !== 'effect') return null;
  const id = slug(item);
  if (!/^effect-amulets-abeyance-/.test(id) || /lingering/.test(id)) return null;
  return item.system?.context?.origin?.actor ?? null;
}

/** Spend the thaumaturge's reaction when thaum-vuln applied Amulet's Abeyance itself. `deps` is injectable for tests. */
export async function noteThaumAbeyance(item, deps) {
  const {activeGM, consume, turnKey, setting} = deps;
  if (!activeGM() || !setting('trackNativeUse') || !thaumHandlesAbeyance()) return false;
  const origin = abeyanceOrigin(item);
  if (!origin) return false;
  const combat = game.combat?.started ? game.combat : null;
  const c = combat?.combatants.find(x => x.actor?.uuid === origin);
  const reaction = items(c?.actor).find(i => slug(i) === 'amulets-abeyance');
  if (!c || !reaction) return false;
  // One use can create effects for several allies (paragon); the trigger id keeps it to a single reaction.
  const triggerId = `thaum-abeyance:${origin}:${turnKey(combat)}:${Math.floor(game.time.worldTime)}`;
  try { await consume(c, reaction, {triggerId, nativeFrequencySpent: false}); return true; }
  catch (error) { if (!/already used for this trigger/.test(error.message)) ui.notifications.warn(`Amulet's Abeyance use needs review: ${error.message}`); return false; }
}

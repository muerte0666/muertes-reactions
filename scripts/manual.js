import {escape,slug} from './core.js';
import {actorReactions} from './catalog.js';
import {requestManual} from './state-service.js';
export async function manualReaction(action='spend'){
  const selected=canvas.tokens.controlled;
  const actor=selected.length===1?selected[0].actor:game.user.character;
  const combatants=Array.from(game.combat?.combatants??[]);
  const matches=combatants.filter(c=>c.actor?.uuid===actor?.uuid);
  const token=selected[0]?.document??selected[0];
  const c=selected.length===1
    ? combatants.find(c=>c.token?.uuid&&c.token.uuid===token.uuid)
      ?? matches.find(c=>c.token?.id===token.id)
      ?? matches.find(c=>c===token.combatant||c===selected[0].combatant)
    : selected.length===0&&matches.length===1?matches[0]:null;
  if(!c)throw Error('Select one token in the active encounter.');
  if(action==='restore')return requestManual(action,c);
  const reactions=actorReactions(c.actor);
  if(!reactions.length)throw Error('This actor has no reaction abilities.');
  const id=await foundry.applications.api.DialogV2.wait({window:{title:`Spend reaction — ${c.actor.name}`},content:`<p>Record a reaction used manually. This also spends the ability’s frequency charge and required Mythic Points.</p><select name="reaction">${reactions.map(p=>`<option value="${escape(p.item.id)}">${escape(p.name||slug(p.item))}</option>`).join('')}</select>`,buttons:[{action:'spend',label:'Spend reaction',callback:(_e,b)=>b.form.elements.reaction.value},{action:'cancel',label:'Cancel',callback:()=>null}],rejectClose:false});
  if(id)return requestManual('spend',c,c.actor.items.get(id));
}

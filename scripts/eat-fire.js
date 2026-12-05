import {ID,items,slug} from './core.js';
const ending=new WeakSet();
export async function endEatFire(actor){
  if(!actor||ending.has(actor))return;
  ending.add(actor);
  try{
  const owned=items(actor).filter(i=>i.flags?.[ID]?.eatFire);
  if(owned.length)await actor.deleteEmbeddedDocuments('Item',owned.map(i=>i.id));
  }finally{ending.delete(actor);}
}
export async function grantBelchSmoke(c,item){
  await endEatFire(c.actor);
  const expiry={combatId:c.parent.id,round:c.parent.round+((c.parent.turns??[c]).findIndex(t=>t.id===c.id)<=c.parent.turn?1:0),combatantId:c.id,at:game.time.worldTime+12};
  const flags={[ID]:{eatFire:expiry,source:item.uuid}};
  await c.actor.createEmbeddedDocuments('Item',[
    {name:'Eat Fire — Holding Smoke',type:'effect',img:item.img,flags,system:{slug:'effect-mrx-eat-fire',duration:{value:1,unit:'rounds',expiry:'turn-end'},start:{value:game.time.worldTime,initiative:c.initiative??null},rules:[],description:{value:'<p>You can use Belch Smoke until the end of your next turn. End this effect if you inhale, exhale (including speaking), or fall unconscious.</p>'}}},
    {name:'Belch Smoke',type:'action',img:item.img,flags,system:{slug:'belch-smoke',actionType:{value:'action'},actions:{value:1},category:'interaction',traits:{value:['fire']},description:{value:'<p>Exhale the stored smoke and end Eat Fire. Create a @Template[burst|distance:5] within 20 feet. Creatures in the smoke are concealed, and all other creatures are concealed to them. The cloud lasts 1 minute or until dispersed by strong wind.</p>'}}}
  ]);
}
export async function expireEatFire(combat,ended){
  for(const c of combat.combatants??[]){
    const effect=items(c.actor).find(i=>i.flags?.[ID]?.eatFire);
    const expiry=effect?.flags[ID].eatFire;
    if(expiry&&(combat.started===false||c.actor.hasCondition?.('unconscious')||ended?.actor?.uuid===c.actor.uuid&&combat.round>=expiry.round))await endEatFire(c.actor);
  }
}
export async function eatFireNativeUse(message){
  if(![undefined,'action','spell-cast'].includes(message.flags?.pf2e?.context?.type)||message.flags?.pf2e?.appliedDamage)return;
  if(slug(message.item)==='belch-smoke'&&message.item.flags?.[ID]?.eatFire)await endEatFire(message.actor);
}

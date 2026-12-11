import {ID,has,items} from './core.js';

// A reaction card does not roll a Strike. Remember its target until that roll resolves.
export async function armDisorientingOpening(c,item,options={}){
  if(!['reactive-strike','attack-of-opportunity'].includes(item.slug??item.system?.slug)||!has(c.actor,'disorienting-opening'))return;
  await c.setFlag(ID,'disorientingOpening',{turn:`${c.parent.id}:${c.parent.round}:${c.parent.turn}`,targetUuid:options.sourceUuid??options.targetUuid??null});
}

export async function resolveDisorientingOpening(event){
  const combat=game.combat;
  if(event.kind==='turn-start'){
    for(const c of combat.combatants)for(const effect of items(c.actor)){
      if(effect.flags?.[ID]?.disorientingOpening?.source===event.actor?.uuid)await effect.delete();
    }
    return;
  }
  if(event.kind!=='attack'||!event.actor||!event.target||!has(event.actor,'disorienting-opening'))return;
  const c=event.token?.combatant??event.actor.combatant??Array.from(combat.combatants).find(c=>c.actor?.uuid===event.actor.uuid);
  const pending=c?.flags?.[ID]?.disorientingOpening;
  const options=event.message?.flags?.pf2e?.context?.options??[];
  const explicit=options.some(o=>['reactive-strike','attack-of-opportunity','action:reactive-strike','action:attack-of-opportunity'].includes(o));
  const matched=pending?.turn===`${combat.id}:${combat.round}:${combat.turn}`&&(!pending.targetUuid||[event.target.uuid,event.targetToken?.uuid].includes(pending.targetUuid));
  if(!explicit&&!matched)return;
  if(event.item?.isRanged||options.includes('item:ranged'))return;
  if(!['success','criticalSuccess','failure','criticalFailure'].includes(event.outcome))return;
  if(matched)await c.setFlag(ID,'disorientingOpening',null);
  if(!['success','criticalSuccess'].includes(event.outcome))return;
  if(items(event.target).some(i=>i.flags?.[ID]?.disorientingOpening?.message===event.id))return;
  await event.target.createEmbeddedDocuments('Item',[{
    name:'Disorienting Opening',type:'effect',img:'icons/skills/melee/strike-sword-slashing-red.webp',
    flags:{[ID]:{disorientingOpening:{source:event.actor.uuid,message:event.id}}},
    system:{slug:'effect-mrx-disorienting-opening',duration:{value:1,unit:'rounds',expiry:'turn-start'},
      start:{value:game.time.worldTime,initiative:c?.initiative??null},
      context:{origin:{actor:event.actor.uuid,token:event.token?.uuid??null}},
      description:{value:'<p>Off-guard until the start of the creature that used Disorienting Opening’s next turn.</p>'},
      rules:[{key:'GrantItem',uuid:'Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg'}]}
  }]);
}

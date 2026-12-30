// Which trigger is this? One Strike posts an attack roll, a damage roll and the applied damage, and all three can match
// the same reaction. They are one occasion, and a reaction is offered once for it. The next Strike is a new one.
const STAGE={action:0,spell:0,attack:1,save:1,skill:1,damage:2};
const uuidOf=(token,actor)=>(token?.document??token)?.uuid??actor?.uuid??'';
const LIMIT=500;
const remember=(map,key,value)=>{map.set(key,value);if(map.size>LIMIT)map.delete(map.keys().next().value);};

const byEvent=new Map(),current=new Map(),aims=new Map();
const stageOf=event=>event.applied?3:STAGE[event.kind];

/** The occasion of an event: {id, about, aim}. `about` is the creature it happens to, `aim` the targeting before it. */
export function occasionOf(event){
  const stage=event.message?stageOf(event):undefined;
  // For a save the message belongs to the creature that rolls; the one who asked for it is in its origin.
  const saving=event.kind==='save';
  const about=saving?uuidOf(event.token,event.actor):uuidOf(event.targetToken,event.target);
  if(stage===undefined)return {id:event.id,about};
  const flags=event.message.flags?.pf2e??{},item=event.item?.uuid??flags.origin?.uuid;
  const source=saving?flags.origin?.actor??'':event.actor?.uuid??'';
  let occasion=byEvent.get(event.id)??current.get(source);
  if(!byEvent.has(event.id)&&!flags.context?.isReroll){
    const stages=occasion?[...occasion.stages].filter(([who])=>!about||!who||who===about).map(([,s])=>s):[];
    const goesOn=occasion&&stage>Math.max(-1,...stages)&&!(occasion.cardOf&&occasion.cardOf!==item);
    if(!goesOn)occasion=null;
  }
  occasion??={id:event.id,stages:new Map(),aims:new Map(),cardOf:stage===0?item??event.id:null};
  if(stage>0)occasion.cardOf=null;
  occasion.stages.set(about,Math.max(stage,occasion.stages.get(about)??0));
  if(event.kind==='attack'&&about&&!occasion.aims.has(about)){occasion.aims.set(about,aimAt(about));remember(aims,about,occasion.id);}
  remember(byEvent,event.id,occasion);remember(current,source,occasion);
  return {id:occasion.id,about,aim:occasion.aims.get(about)};
}
/** Targeting a creature is one occasion until somebody has attacked it. */
export const aimAt=uuid=>`aim:${uuid}:${aims.get(uuid)??''}`;
export function sameOccasion(offer,{id,about,aim}){
  if(!offer?.id||(offer.id!==id&&offer.id!==aim))return false;
  return !offer.about||!about||offer.about===about;
}

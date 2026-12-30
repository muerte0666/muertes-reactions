// One reaction count for this module and Muerte's Auras. Auras asks here before it offers or spends the reaction of
// an aura. The answer null means "not counted here": outside of a fight, or while this module is switched off.
import {eligiblePools} from './core.js';
import {activeGM,available,consume,enabled,reactionOf,requestManual,serialize,stateOf} from './state-service.js';

function counted(token,item){
  const c=enabled()&&item?token?.combatant:null;
  return c?.actor&&c.parent?.started?c:null;
}
const remaining=(c,item)=>available(c,item)?eligiblePools(stateOf(c),c.actor,reactionOf(item)).reduce((n,p)=>n+p.remaining,0):0;

export const shared={
  /** How many reactions a creature has left for this ability. Waits for turns and uses that are still being worked on. */
  available:(token,item)=>serialize(()=>{const c=counted(token,item);return c?remaining(c,item):null;}),
  /** Spend one. false: there was none left. Auras posts the card for it. */
  async spend(token,item){
    if(!activeGM()){
      const c=counted(token,item);if(!c)return null;
      if(!remaining(c,item))return false;
      await requestManual('spend',c,item);return true;
    }
    return serialize(async()=>{
      const c=counted(token,item);if(!c)return null;
      if(!remaining(c,item))return false;
      await consume(c,item,{fromPrompt:true});return true;
    });
  }
};

const AURA_TRIGGERS={'turn-start':'turnStart',move:'enter'};
/** Whether Muerte's Auras offers this reaction itself for such an event. */
export function offeredByAuras(token,item,event){
  const trigger=AURA_TRIGGERS[event.kind];
  return Boolean(trigger&&globalThis.game?.muertesAuras?.reactionTriggers?.(token?.id,item?.id)?.includes(trigger));
}

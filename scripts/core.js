export const ID='muertes-reactions';
export const VERSION='14.0.19';
export const slug=item=>item?.slug??item?.system?.slug??String(item?.name??'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const traits=item=>[...new Set([...(item?.system?.traits?.value??[]),...(item?.traits instanceof Set?item.traits:[])])];
export const items=actor=>Array.from(actor?.items??[]);
export const has=(actor,id)=>items(actor).some(i=>slug(i)===id);
export const clone=value=>structuredClone(value);
export const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const integer=(value,min=0,max=20)=>{const n=Number(value);if(!Number.isInteger(n)||n<min||n>max)throw Error(`Enter a whole number from ${min} to ${max}.`);return n;};
export function allied(a,b){return Boolean(a&&b&&(a===b||a.uuid&&a.uuid===b.uuid||a.alliance&&b.alliance&&a.alliance===b.alliance));}
export function enemies(a,b){return Boolean(a&&b&&a.uuid!==b.uuid&&a.alliance&&b.alliance&&a.alliance!==b.alliance);}
const strike=['reactive-strike','attack-of-opportunity'];
const champion=['retributive-strike','glimpse-of-redemption','liberating-step','flash-of-grandeur','iron-command','selfish-shield','destructive-vengeance','desecrating-aura','shields-of-the-spirit'];
// Reactions that are taken when a creature is reduced to 0 HP, so they stay available to a downed or defeated creature.
export const DEATH_REACTIONS=['orc-ferocity','ferocity','cheat-death','entitys-resurgence','final-spite','ruby-resurrection'];
export const deathReaction=(actor,reaction)=>DEATH_REACTIONS.includes(reaction?.slug)&&Number(actor?.system?.attributes?.hp?.value)===0;
export const BUILTIN_POOLS=[
  {id:'combat-reflexes',feature:['combat-reflexes','tactical-reflexes'],label:'Tactical / Combat Reflexes',count:1,slugs:strike},
  {id:'quick-shield-block',feature:['quick-shield-block'],label:'Quick Shield Block',count:1,slugs:['shield-block','shield-of-reckoning']},
  {id:'divine-reflexes',feature:['divine-reflexes'],label:'Divine Reflexes',count:1,slugs:[...champion,'shield-of-reckoning']},
  {id:'reflexive-riposte',feature:['reflexive-riposte'],label:'Reflexive Riposte',count:1,slugs:['opportune-riposte']},
  {id:'improved-dueling-riposte',feature:['improved-dueling-riposte'],label:'Improved Dueling Riposte',count:1,slugs:['dueling-riposte']},
  {id:'improved-twin-riposte',feature:['improved-twin-riposte','improved-twin-riposte-fighter','improved-twin-riposte-ranger'],label:'Improved Twin Riposte',count:1,slugs:['twin-riposte']},
  {id:'reaction-time',feature:['reaction-time'],label:'Reaction Time',count:1,traits:['guardian'],slugs:['shield-block'],initiative:true},
  {id:'triple-opportunity',feature:['triple-opportunity'],label:'Triple Opportunity',count:2,slugs:strike},
  {id:'inexhaustible-countermoves',feature:['inexhaustible-countermoves'],label:'Inexhaustible Countermoves',count:1,slugs:['opportune-riposte',...strike],refresh:'enemy-turn'},
  {id:'slingers-reflexes',feature:['slingers-reflexes'],label:"Slinger's Reflexes",count:1,traits:['gunslinger'],refresh:'every-turn'},
  {id:'endless-return',feature:['endless-return'],label:'Endless Return',count:1,slugs:['inevitable-return']},
  {id:'esoteric-reflexes',feature:['esoteric-reflexes'],label:'Esoteric Reflexes',count:1,slugs:['amulets-abeyance','ring-bell','implements-interruption','chalices-adept-benefit']},
  {id:'aldoris-retort',feature:['aldoris-retort'],label:"Aldori's Retort",count:1,slugs:['aldori-riposte','saving-slash','dueling-riposte'],traits:['dueling']},
  {id:'instinctual-interception',feature:['instinctual-interception'],label:'Instinctual Interception',count:1,slugs:['interrupt-charge']}
];
export function validatePools(pools){
  if(!Array.isArray(pools)||pools.length>50)throw Error('Use an array of at most 50 reaction pools.');
  const ids=new Set();
  return pools.map(p=>{
    if(!p||typeof p.id!=='string'||!/^custom-[a-z0-9-]{1,50}$/.test(p.id)||ids.has(p.id))throw Error('Custom pool IDs must be unique and start with custom-.');
    ids.add(p.id);
    for(const field of ['slugs','traits'])if(p[field]!==undefined&&(!Array.isArray(p[field])||p[field].some(v=>typeof v!=='string'||v.length>100)))throw Error(`Invalid ${field} list.`);
    if(!['turn','enemy-turn'].includes(p.refresh??'turn'))throw Error('Invalid pool refresh timing.');
    return {id:p.id,label:String(p.label??p.id).slice(0,100),count:integer(p.count),slugs:p.slugs??[],traits:p.traits??[],refresh:p.refresh??'turn',initiative:Boolean(p.initiative)};
  });
}
export function poolDefinitions(actor,settings={}){
  const override=actor?.flags?.[ID]?.config??{};
  const base=integer(override.base??settings.base??1);
  const pools=[{id:'base',label:'General reactions',count:base,slugs:[],traits:[],refresh:'turn'}];
  for(const p of BUILTIN_POOLS)if(p.feature.some(f=>has(actor,f)))pools.push({...clone(p),refresh:p.refresh??'turn'});
  if(has(actor,'boundless-reprisals')){
    const selected=override.boundlessClass??(items(actor).some(i=>i.type==='class'&&slug(i)==='guardian')?'guardian':'fighter');
    pools.push({id:'boundless-reprisals',label:`Boundless Reprisals — ${selected}`,count:1,traits:[selected],slugs:selected==='guardian'?['shield-block']:[],refresh:'enemy-turn'});
  }
  if(has(actor,'stance-cenotaph-stance'))pools.push({id:'cenotaph-stance',label:'Cenotaph Stance',count:1,slugs:['shield-block'],refresh:'turn'});
  const activations=actor?.flags?.[ID]?.activations??{};
  if(Number(activations.legendOfCombatUntil)>Number(settings.now??0))pools.push({id:'legend-of-combat',label:'Legend of Combat',count:1,slugs:[],traits:[],refresh:'turn'});
  if((actor.getRollOptions?.(['all'])??[]).includes('ideaform'))pools.push({id:'ideaform',label:'Ideaform',count:2,slugs:[],traits:[],refresh:'turn'});
  const heads=items(actor).find(i=>slug(i)==='effect-hydra-heads')?.system?.badge?.value;
  if(Number.isInteger(heads)&&heads>1)pools.push({id:'hydra-heads',label:'Hydra heads',count:heads-1,slugs:['reactive-strike','attack-of-opportunity'],traits:[],refresh:'turn'});
  pools.push(...validatePools(settings.pools??[]),...validatePools(override.pools??[]));
  if(new Set(pools.map(p=>p.id)).size!==pools.length)throw Error('World and actor reaction pools need distinct IDs.');
  return pools;
}
export function everReady(actor){return has(actor,'ever-ready')||has(actor,'guardians-techniques')||items(actor).some(i=>slug(i)==='guardian'&&i.type==='class');}
export function initialState(actor,settings={},epoch=''){
  const policy=actor?.flags?.[ID]?.config?.initial??settings.initial??'deny';
  const ready=everReady(actor);
  const pools=poolDefinitions(actor,settings).map(p=>({...p,remaining:['enemy-turn','every-turn'].includes(p.refresh)?0:p.id==='base'?(policy==='allow'?p.count:0):(p.initiative&&ready?p.count:0)}));
  if(ready&&policy!=='allow')pools.push({id:'ever-ready',label:'Ever Ready — guardian reactions',count:1,remaining:1,traits:['guardian'],slugs:['shield-block'],refresh:'initiative'});
  return {version:1,epoch,started:false,lastTurn:null,pools,usedTriggers:[],history:[],revision:0};
}
export function refreshTurn(state,actor,settings,turnKey){
  if(state.lastTurn===turnKey)return state;
  const next=clone(state);next.pools=poolDefinitions(actor,settings).map(p=>({...p,remaining:['enemy-turn','every-turn'].includes(p.refresh)?0:p.count}));
  next.started=true;next.lastTurn=turnKey;next.usedTriggers=[];next.revision++;return next;
}
export function refreshEnemyTurn(state,actor,actingActor,turnKey){
  if(state.enemyTurn===turnKey)return state;
  if(!state.pools.some(p=>['enemy-turn','every-turn'].includes(p.refresh)))return state;
  const next=clone(state);next.enemyTurn=turnKey;
  for(const p of next.pools)if(['enemy-turn','every-turn'].includes(p.refresh))p.remaining=p.refresh==='every-turn'||enemies(actor,actingActor)?p.count:0;
  next.revision++;return next;
}
export function incapacitated(actor,token){
  return Boolean(actor?.isDead||token?.combatant?.defeated||token?.combatant?.isDefeated||
    token?.hasStatusEffect?.('dead')||actor?.statuses?.has('dead')||
    actor?.statuses?.has('unconscious')||actor?.hasCondition?.('unconscious')||
    items(actor).some(i=>i.type==='condition'&&i.isActive!==false&&['dead','unconscious'].includes(slug(i))));
}
export function restriction(actor,reaction={}){
  const active=items(actor).filter(i=>i.isActive!==false&&(i.type==='condition'||i.type==='effect'));
  // Reactions triggered by dropping to 0 HP (Ferocity, ...) are the only ones a downed creature can still use.
  if(incapacitated(actor)&&!deathReaction(actor,reaction))return 'Dead or unconscious';
  const blocked=active.find(i=>['stunned','paralyzed','petrified','confused'].includes(slug(i))&&!(reaction.mentalOnly&&slug(i)==='paralyzed'));
  if(blocked)return blocked.name??slug(blocked);
  const config=actor.flags?.[ID]?.config;
  if((actor.getRollOptions?.(['all'])??[]).includes('ideaform')&&!reaction.mentalOnly)return 'Ideaform: confirm this is a purely mental reaction';
  if(config?.blocked)return 'GM restriction';
  const options=actor.getRollOptions?.(['all'])??[];
  if(options.some(o=>['self:condition:no-reactions','self:cannot-react','self:effect:no-reactions'].includes(o)))return 'Reactions disabled by an effect';
  if(active.some(i=>['no-reactions','effect-no-reactions','effect-tactical-debilitations-no-reactions','effect-stunning-finisher'].includes(slug(i))))return 'Reactions disabled by an effect';
  if(active.some(i=>/\byou (?:cannot|can['’]t) (?:use|take) (?:any )?reactions\b/i.test(String(i.system?.description?.value??'').replace(/<[^>]*>/g,' '))))return 'Reactions disabled by an effect';
  if(active.some(i=>slug(i)==='fascinated')&&reaction.traits?.includes('concentrate')&&!reaction.focusOfAttention)return 'Fascinated: concentrate reactions need to concern your focus';
  return null;
}
export function accepts(pool,reaction){
  const names=reaction.aliases??[];
  if(!(pool.slugs?.length||pool.traits?.length))return true;
  return pool.slugs?.some(s=>s===reaction.slug||names.includes(s))||pool.traits?.some(t=>reaction.traits?.includes(t));
}
export function eligiblePools(state,actor,reaction){
  if(!state||restriction(actor,reaction))return [];
  return state.pools.filter(p=>p.remaining>0&&accepts(p,reaction)).sort((a,b)=>{
    const score=p=>['enemy-turn','every-turn'].includes(p.refresh)?0:p.id==='ever-ready'?1:p.id==='base'?4:2;
    return score(a)-score(b);
  });
}
export function spend(state,actor,reaction,{triggerId,poolId,now=0}={}){
  const reason=restriction(actor,reaction);if(reason)throw Error(`Cannot react: ${reason}.`);
  if(triggerId&&state.usedTriggers.includes(triggerId))throw Error('A reaction was already used for this trigger.');
  const pools=eligiblePools(state,actor,reaction);const pool=poolId?pools.find(p=>p.id===poolId):pools[0];
  if(!pool)throw Error('No eligible reaction remains.');
  const next=clone(state);next.pools.find(p=>p.id===pool.id).remaining--;
  if(triggerId)next.usedTriggers.push(triggerId);
  next.history.push({slug:reaction.slug,poolId:pool.id,triggerId,now,revision:next.revision+1});next.history=next.history.slice(-100);next.revision++;return next;
}
export function reactionData(item){
  const id=slug(item);const ts=traits(item);
  // General feats granted by guardian class features need explicit eligibility too.
  return {slug:id,traits:ts,aliases:['reactive-strike','attack-of-opportunity'].includes(id)?strike:id.startsWith('shield-warden')?['shield-block']:[]};
}
// pf2e gives uses back at the start of a turn or round, with the daily preparations or a rest. It leaves these to the table.
const TIMED={PT1M:60,PT10M:600,PT1H:3600};
/** The uses counted by pf2e are out of date: the minutes of the frequency have passed since the first of them. */
export function frequencyRenewed(item,now=0,uses=item?.actor?.flags?.[ID]?.uses??{}){
  const seconds=TIMED[item?.system?.frequency?.per],record=uses[item?.id];
  return Boolean(seconds&&record&&now-record.at>=seconds);
}
export function frequencyAvailable(item,now=0,uses=item?.actor?.flags?.[ID]?.uses??{}){
  const f=item?.system?.frequency;if(f&&typeof f.value==='number')return f.value>0||frequencyRenewed(item,now,uses);
  const record=uses[item.id];if(!record)return true;
  const durations={round:6,minute:60,hour:3600,day:86400,'PT1M':60,'PT10M':600,'PT1H':3600,'PT24H':86400};
  const parsed=frequencyWindow(item);
  const duration=durations[f?.per]??parsed?.seconds;return !duration||now-record.at>=duration||record.count<(f?.max??parsed?.max??1);
}
export function frequencyWindow(item){
  const text=String(item?.system?.description?.value??'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  const match=/\bFrequency\s*:?\s*(once|twice|\d+ times?)\s+per\s+(?:(\d+)\s+)?(round|minute|hour|day)/i.exec(text);
  if(!match){const f=item?.system?.frequency;const seconds={round:6,minute:60,hour:3600,day:86400,PT1M:60,PT10M:600,PT1H:3600,PT24H:86400}[f?.per];return seconds?{max:f.max??1,seconds}:null;}
  return {max:match[1].toLowerCase()==='once'?1:match[1].toLowerCase()==='twice'?2:parseInt(match[1]),seconds:Number(match[2]??1)*({round:6,minute:60,hour:3600,day:86400}[match[3].toLowerCase()])};
}

export function reconcileState(state,actor,settings={}){
  const definitions=poolDefinitions(actor,settings);
  const next=clone(state);
  next.pools=definitions.map(def=>{
    const old=state.pools.find(p=>p.id===def.id);
    const used=old?Math.max(0,old.count-old.remaining):def.count;
    return {...def,remaining:Math.max(0,def.count-used)};
  });
  for(const pool of state.pools){
    if(pool.refresh==='temporary')next.pools.push(clone(pool));
    else if(pool.id==='ever-ready'&&!state.started&&everReady(actor))next.pools.push(clone(pool));
  }
  return next;
}

export const chatPill=()=>`<div class="mrx-chat-version"><span class="mrx-version-pill">MR v${VERSION}</span></div>`;

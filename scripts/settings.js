import {ID,VERSION,validatePools} from './core.js';
import {validateHomebrew} from './catalog.js';
export function registerSettings(Home,Manager){
  const definitions={
    debugLogging:{name:'Enable reaction diagnostic logging',hint:'Records event context, candidate checks, rejection reasons, detector errors and prompt recipients. Export with !mr debug export. Session only; bounded to 2,000 entries.',type:Boolean,default:false},
    enabled:{name:'Enable reaction tracking and prompts',type:Boolean,default:true},
    baseReactions:{name:'Base general reactions',hint:'Default per actor. Actor overrides and restricted pools are additional.',type:Number,default:1,range:{min:0,max:20,step:1}},
    initialReactions:{name:'Reactions before the first turn',hint:'GM ruling. Guardian Ever Ready still grants its restricted initiative reaction.',type:String,default:'deny',choices:{deny:'Wait until the first turn',allow:'Grant general reactions at initiative'}},
    showToPlayers:{name:'Send reaction prompts to actor owners',hint:'Prompts also go to GMs. Prompts contain ability rules only; private source roll details remain private.',type:Boolean,default:true},
    targetNotifications:{name:'Pre-roll targeting reminders',hint:'Optional broad reminders for defensive reactions. Confirm the attack and other requirements.',type:Boolean,default:false},
    uiNotifications:{name:'Show UI notifications',type:Boolean,default:false},
    showIndicators:{name:'Show available / used reaction token effects',type:Boolean,default:true,onChange:()=>void game.mrx?.indicators?.()},
    reactionIcon:{name:'Reaction token icon',hint:'Leave empty for the default icon.',type:String,default:''},
    postUsedMessages:{name:'Post reaction usage messages',type:Boolean,default:true},
    postAbilityCard:{name:'Post ability rules when a prompt is used',type:Boolean,default:false},
    trackNativeUse:{name:'Track reaction cards posted directly',hint:'Posting a reaction ability counts as using it. Prompt-created cards are excluded.',type:Boolean,default:true},
    promptTimeout:{name:'Delete reaction prompts after seconds',hint:'0 keeps prompts. Old prompts cannot spend reactions after the turn changes.',type:Number,default:0,range:{min:0,max:3600,step:5}},
    useHomebrew:{name:'Enable custom trigger rules',type:Boolean,default:true},
    recallKnowledge:{name:'Add Recall Knowledge identification helpers',type:Boolean,default:false},
    recallHideDefault:{name:'Hide the original identification labels',type:Boolean,default:false},
    recallEasyLore:{name:'Show easy broad Lore DC',type:Boolean,default:true},
    recallVeryEasyLore:{name:'Show very easy specific Lore DC',type:Boolean,default:true},
    showSplash:{name:'Show Home every startup',scope:'client',type:Boolean,default:false},
    lastSplash:{scope:'client',type:String,default:'',config:false},
    customPools:{type:Array,default:[],config:false},homebrew:{type:Array,default:[],config:false},disabledReactions:{type:Array,default:[],config:false},packScan:{type:Object,default:{found:[],errors:[]},config:false},migration:{type:Number,default:0,config:false}
  };
  for(const [key,definition] of Object.entries(definitions))game.settings.register(ID,key,{scope:'world',config:true,...definition});
  game.settings.registerMenu(ID,'home',{name:"Muerte's Reactions — Home / Splash",label:'Open Home',icon:'fas fa-bolt',type:Home,restricted:false});
  game.settings.registerMenu(ID,'manager',{name:'Reaction Manager',label:'Open Reaction Manager',icon:'fas fa-list-check',type:Manager,restricted:true});
  game.keybindings.register(ID,'skipMovement',{name:'Suppress reaction prompts for movement',hint:'Hold while moving a token for a Step, teleport, forced move, or correction.',editable:[{key:'KeyV'}],onDown:()=>{game.mrx.skipMovement=true;return true;},onUp:()=>{game.mrx.skipMovement=false;return true;}});
}
export async function migrateReferenceSettings(){
  if(!game.user.isGM||game.users.activeGM?.id!==game.user.id||game.settings.get(ID,'migration'))return;
  const store=game.settings.storage.get('world');
  const read=key=>{let value=store.get(`pf2e-reaction.${key}`)?.value;try{return typeof value==='string'?JSON.parse(value):value;}catch{return undefined;}};
  const mapping={'show-to-players':'showToPlayers','on_notification':'targetNotifications','allReactionEffect':'showIndicators','postMessage':'postAbilityCard','timeoutDelete':'promptTimeout','customReactionIcon':'reactionIcon','recall-knowledge':'recallKnowledge','recall-knowledge-hide-def':'recallHideDefault','recall-knowledge-easyLore':'recallEasyLore','recall-knowledge-veryEasyLore':'recallVeryEasyLore','useHomebrew':'useHomebrew'};
  for(const [old,key] of Object.entries(mapping)){const value=read(old);if(value!==undefined)await game.settings.set(ID,key,value);}
  // The old homebrew format is retained for review rather than silently changing its meaning.
  const homebrew=read('homebrewReactions');
  if(Array.isArray(homebrew)&&homebrew.length)await game.settings.set(ID,'packScan',{found:[],errors:[],legacyHomebrew:homebrew});
  await game.settings.set(ID,'migration',1);
}

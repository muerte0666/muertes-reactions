// Trigger detectors adapted from PF2e Reaction Checker 1.4.3 by Reyzor.
// Apache-2.0; modified for Muerte's Reactions. See THIRD-PARTY-NOTICES.md.
import {damageTypesOf,calculateDegreeOfSuccess,hasEffect,heldItems,messageType,failureMessageOutcome,criticalFailureMessageOutcome,successMessageOutcome,criticalSuccessMessageOutcome,anyFailureMessageOutcome,anySuccessMessageOutcome,hasOption,actorActionBySource,actorSpellBySource,actorFeatBySource,canReachEnemy,passesReach,adjacentEnemy,getEnemyDistance,nonReach,actorHeldWeapon,hasReachWeapon,isTargetCharacter,isActorCharacter,isNPC,_uuid,hasReaction,characterWithReaction,npcWithReaction,alliesWithReaction,foesWithReaction,hasCondition,hasEffectBySource,hasEffectStart,actorAction,actorSpell,actorFeat,actorFeats,postTargetInChatTemplate,postInChatTemplate,hasLoadedFirearmOrCrossbow,spellWithTrait,messageWithTrait,messageWithAnyTrait,hasExploitVulnerabilityEffect} from "./detector-context.js";
import {enemies} from "./core.js";
/** A saving throw against something that comes from an enemy. An unknown source counts, the player can still pass. */
async function againstEnemy(message) {
    const origin = message?.flags?.pf2e?.origin;
    const source = (origin?.uuid ? await fromUuid(origin.uuid) : null)?.actor ?? (origin?.actor ? await fromUuid(origin.actor) : null);
    return !source || enemies(message.actor, source);
}
async function youreNext(message) {
 if(!message.flags?.pf2e?.appliedDamage||message.flags.pf2e.appliedDamage.isHealing||message.actor?.system?.attributes?.hp?.value!==0)return;
 const origin=message.flags?.pf2e?.origin;
 const source=origin?.uuid?await fromUuid(origin.uuid):null;
 const combatant=source?.actor?.combatant, item=actorFeat(combatant?.actor,'youre-next');
 if(item)postInChatTemplate(item.uuid,combatant,undefined,false,false,combatant.actor.skills?.intimidation?.rank===4);
}
async function ringBell(message) {
    if (messageType(message, "spell-attack-roll") || messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const ring_bell = actorAction(message?.target?.actor, "ring-bell");
            if (ring_bell
                && getEnemyDistance(message.token, message.target?.token) <= 30
                && hasExploitVulnerabilityEffect(message.actor, message?.target?.actor)) {
                await postInChatTemplate(_uuid(ring_bell), message.target?.token.combatant);
            }
        }
        if (isTargetCharacter(message)) {
            characterWithReaction()
                .forEach(cc => {
                    if (!hasExploitVulnerabilityEffect(message.actor, cc.actor)) {
                        return;
                    }
                    const ring_bell_ = actorAction(cc?.actor, "ring-bell");
                    if (ring_bell_ && getEnemyDistance(cc?.token, message.token) <= 30) {
                        postInChatTemplate(_uuid(ring_bell_), cc);
                    }
                })
        }
    } else if (messageType(message, "saving-throw")) {
        const origin = await fromUuid(message?.flags?.pf2e?.origin?.uuid);
        if (origin && hasReaction(message?.token?.combatant)) {
            const rb__ = actorAction(message?.actor, "ring-bell");
            if (rb__
                && getEnemyDistance(message.token, origin?.actor?.token) <= 30
                && hasExploitVulnerabilityEffect(origin?.actor, message.actor)
            ) {
                await postInChatTemplate(_uuid(rb__), message?.actor?.combatant);
            }
        }
        if (isActorCharacter(message?.actor)) {
            characterWithReaction()
                .filter(a => a.actor?.uuid !== message.actor?.uuid)
                .forEach(cc => {
                    const rb = actorAction(cc?.actor, "ring-bell");
                    if (rb
                        && getEnemyDistance(cc?.token, origin?.actor?.token) <= 30
                        && hasExploitVulnerabilityEffect(origin?.actor, cc.actor)
                    ) {
                        postTargetInChatTemplate(_uuid(rb), cc);
                    }
                })
        }
    }
}

async function ferocity(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0 && hasReaction(message?.token?.combatant)) {
            const ferocity = actorAction(message?.actor, "ferocity");
            if (ferocity) {
                await postInChatTemplate(_uuid(ferocity), message?.token?.combatant, undefined, true);
            }
        }
    }
}

async function entitysResurgence(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0 && hasReaction(message?.token?.combatant)) {
            const entitys_resurgence = actorAction(message?.actor, "entitys-resurgence");
            if (entitys_resurgence) {
                await postInChatTemplate(_uuid(entitys_resurgence), message?.token?.combatant, undefined, true);
            }
        }
    }
}

async function finalSpite(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0 && hasReaction(message?.token?.combatant)) {
            const final_spite = actorAction(message?.actor, "final-spite");
            if (final_spite) {
                await postInChatTemplate(_uuid(final_spite), message?.token?.combatant, undefined, true);
            }
        }
    }
}

async function amuletsAbeyance(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const amulets_abeyance = actorAction(message?.target?.actor, "amulets-abeyance");
            if (amulets_abeyance && hasExploitVulnerabilityEffect(message.actor, message?.target?.actor)) {
                await postInChatTemplate(_uuid(amulets_abeyance), message?.target?.token?.combatant);
            }
        }

        //ally damaged
        if (message?.target) {
            (isTargetCharacter(message) ? characterWithReaction() : npcWithReaction())
                .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                .forEach(cc => {
                    if (getEnemyDistance(message.target?.token, cc.token) <= 15 && hasExploitVulnerabilityEffect(message.actor, cc.actor)) {
                        const aab = actorAction(cc.actor, "amulets-abeyance");
                        if (aab) {
                            postTargetInChatTemplate(_uuid(aab), cc);
                        }
                    }
                })
        }
    }
}

async function retributiveStrike(message) {
    if (messageType(message, 'damage-roll')) {
        //ally damaged
        if (message?.target) {
            (isTargetCharacter(message) ? characterWithReaction() : npcWithReaction())
            .filter(a=>a.actor?.uuid !== message.target?.actor?.uuid)
            .forEach(cc => {
                if (getEnemyDistance(message.target?.token, cc.token) <= 15 && getEnemyDistance(message.token, cc.token) <= 15) {
                    const retributivestrike = actorAction(cc.actor, "retributive-strike");
                    if (retributivestrike) {
                        postTargetInChatTemplate(_uuid(retributivestrike), cc);
                    }
                }
            })
        }
    }
}

async function denierOfDestruction(message) {
    if (messageType(message, 'damage-roll')) {
        //ally damaged
        if (message?.target) {
            (isTargetCharacter(message) ? characterWithReaction() : npcWithReaction())
                .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                .forEach(cc => {
                    if (getEnemyDistance(message.target?.token, cc.token) <= 30) {
                        const dod = actorAction(cc.actor, "denier-of-destruction");
                        if (dod) {
                            postTargetInChatTemplate(_uuid(dod), cc);
                        }
                    }
                })
        }
    }
}

async function glimpseOfRedemption(message) {
    if (messageType(message, 'damage-roll')) {
        //ally damaged
        if (message?.target) {
            (isTargetCharacter(message) ? characterWithReaction() : npcWithReaction())
                .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                .forEach(cc => {
                    let radius = 15;
                    if (foundry.utils.isNewerVersion(game.version, 12)) {
                        radius = cc.token.auras.get("champions-aura")?.radius
                    }
                    if (!radius) {
                        return
                    }
                    if (getEnemyDistance(message.target?.token, cc.token) <= radius && getEnemyDistance(message.token, cc.token) <= radius) {
                        const gor = actorAction(cc.actor, "glimpse-of-redemption");
                        if (gor) {
                            postTargetInChatTemplate(_uuid(gor), cc);
                        }
                    }
                })
        }
    }
}

async function flashOfGrandeur(message) {
    if (messageType(message, 'damage-roll')) {
        //ally damaged
        if (message?.target) {
            (isTargetCharacter(message) ? characterWithReaction() : npcWithReaction())
                .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                .forEach(cc => {
                    let radius = 15;
                    if (foundry.utils.isNewerVersion(game.version, 12)) {
                        radius = cc.token.auras.get("champions-aura")?.radius
                    }
                    if (!radius) {
                        return
                    }
                    if (getEnemyDistance(message.target?.token, cc.token) <= radius && getEnemyDistance(message.token, cc.token) <= radius) {
                        const gor = actorAction(cc.actor, "flash-of-grandeur");
                        if (gor) {
                            postTargetInChatTemplate(_uuid(gor), cc);
                        }
                    }
                })
        }
    }
}

async function liberatingStep(message) {
    if (messageType(message, 'damage-roll')) {
        //ally damaged
        if (message?.target) {
            (isTargetCharacter(message) ? characterWithReaction() : npcWithReaction())
                .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                .forEach(cc => {
                    if (getEnemyDistance(message.target?.token, cc.token) <= 15 && getEnemyDistance(message.token, cc.token) <= 15) {
                        const liberatingstep = actorAction(cc.actor, "liberating-step");
                        if (liberatingstep) {
                            postTargetInChatTemplate(_uuid(liberatingstep), cc);
                        }
                    }
                })
        }
    } else if (messageType(message, 'skill-check')) {
        if (isTargetCharacter(message) && anySuccessMessageOutcome(message)) {
            characterWithReaction()
                .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                .forEach(cc => {
                    if (message?.flags?.pf2e?.context?.options.find(bb => bb === "action:grapple")) {
                        if (getEnemyDistance(message.target?.token, cc.token) <= 15 && getEnemyDistance(message.token, cc.token) <= 15) {
                            const liberating_step = actorAction(cc.actor, "liberating-step");
                            if (liberating_step) {
                                postTargetInChatTemplate(_uuid(liberating_step), cc);
                            }
                        }
                    }
                })
        }
    }
}

async function vengefulSpite(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalSuccessMessageOutcome(message)) {
            if (hasReaction(message?.target?.token?.combatant)) {
                const vs = actorAction(message?.target?.actor, "vengeful-spite");
                if (vs) {
                    await postInChatTemplate(_uuid(vs), message.target?.token?.combatant);
                }
            }
        }
    } else if (messageType(message, "saving-throw") && criticalFailureMessageOutcome(message) && hasReaction(message?.token?.combatant)) {
        const vs = actorAction(message.actor, "vengeful-spite");
        if (vs && damageTypesOf(message).length > 0 && await againstEnemy(message)) {
            postInChatTemplate(_uuid(vs), message.token.combatant);
        }
    }
}

async function reactiveGnaw(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant) && adjacentEnemy(message.target?.token, message.token)) {
            const rg = actorAction(message?.target?.actor, "reactive-gnaw");
            if (rg && message?.item?.system?.damage?.damageType === "slashing") {
                await postInChatTemplate(_uuid(rg), message.target?.token.combatant);
            }
        }
    }
}

async function ironCommand(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            let radius = 15;
            if (foundry.utils.isNewerVersion(game.version, 12)) {
                radius = message?.target?.token.auras.get("champions-aura")?.radius
            }
            if (!radius) {
                return
            }

            if (!(getEnemyDistance(message?.target?.token, message.token) <= radius)) {return}

            const iron_command = actorAction(message?.target?.actor, "iron-command");
            if (iron_command) {
                await postInChatTemplate(_uuid(iron_command), message.target?.token.combatant);
            }
        }
    }
}

async function selfishShield(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            let radius = 15;
            if (foundry.utils.isNewerVersion(game.version, 12)) {
                radius = message?.target?.token.auras.get("champions-aura")?.radius
            }
            if (!radius) {
                return
            }

            if (!(getEnemyDistance(message?.target?.token, message.token) <= radius)) {return}

            const selfish_shield = actorAction(message?.target?.actor, "selfish-shield");
            if (selfish_shield) {
                await postInChatTemplate(_uuid(selfish_shield), message.target?.token.combatant);
            }
        }
    }
}

async function destructiveVengeance(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            let radius = 15;
            if (foundry.utils.isNewerVersion(game.version, 12)) {
                radius = message?.target?.token.auras.get("champions-aura")?.radius
            }
            if (!radius) {
                return
            }

            if (!(getEnemyDistance(message?.target?.token, message.token) <= radius)) {return}

            const destructive_vengeance = actorAction(message?.target?.actor, "destructive-vengeance");
            if (destructive_vengeance) {
                await postInChatTemplate(_uuid(destructive_vengeance), message.target?.token.combatant);
            }
        }
    }
}

async function avengingBite(message) {
    if (messageType(message, 'attack-roll')) {
        if (isActorCharacter(message.actor)) {
            npcWithReaction()
                .forEach(cc => {
                    if (adjacentEnemy(message.token, cc.token)) {
                        const ab = actorAction(cc.actor, "avenging-bite");
                        if (ab) {
                            postInChatTemplate(_uuid(ab), cc?.token?.combatant);
                        }
                    }
                })
        }
    }
}

function implementsInterruption(message) {
    if (!isActorCharacter(message.actor)
        && messageWithAnyTrait(message, ["concentrate", "manipulate", "move"])
    ) {
        characterWithReaction()
            .forEach(cc => {
                const implements_interruption = actorAction(cc.actor, "implements-interruption");
                if (implements_interruption) {
                    if (hasExploitVulnerabilityEffect(message.actor, cc.actor)) {
                        if (passesReach(message, cc)
                            || ((message.movementPath ?? [message.token]).some(position => getEnemyDistance(position, cc.token) <= 10) && actorHeldWeapon(cc.actor).filter(a => a?.item?.isRanged).length >= 1)
                        ) {
                            postInChatTemplate(_uuid(implements_interruption), cc);
                        }
                    }
                }
            });
    }
}

function fastSwallow(message) {
    if (messageType(message, 'attack-roll')) {
        if (anySuccessMessageOutcome(message)) {
            if (hasReaction(message?.token?.combatant)) {
                if (message?.item?.system?.attackEffects?.value.includes("improved-grab")) {
                    const fs = actorAction(message?.actor, "fast-swallow");
                    if (fs) {
                        postInChatTemplate(_uuid(fs), message?.token?.combatant);
                    }
                }
            }
        }
    }
}

async function wickedThorns(message) {
    if (messageType(message, 'attack-roll')) {
        if (anySuccessMessageOutcome(message)) {
            if (hasReaction(message?.target?.token?.combatant)) {
                const wicked_thorns = actorAction(message?.target?.actor, "wicked-thorns");
                if (wicked_thorns) {
                    if (message?.item?.traits.has("unarmed") || (message?.item?.isMelee && nonReach(message?.item?.traits))) {
                        await postInChatTemplate(_uuid(wicked_thorns), message.target?.token.combatant);
                    }
                }
            }
        }
    }
}

async function bansheeCry(message) {
    if (message?.item?.type !== 'spell' || !(message.flags?.pf2e?.casting || messageType(message, 'spell-cast'))) {
        return
    }

    (isActorCharacter(message.actor) ? npcWithReaction() : characterWithReaction())
        .forEach(cc => {
            if (getEnemyDistance(message.token, cc.token) <= 30) {
                const bc = actorAction(cc.actor, "banshee-cry");
                if (bc) {
                    postInChatTemplate(_uuid(bc), cc);
                }
            }
        })
}

async function opportuneBackstab(message) {
    if (!messageType(message, 'damage-roll')) {
        return
    }
    if (!message.item?.isMelee) {
        return
    }

    alliesWithReaction(message.actor)
        .filter(a => enemies(a.actor, message.target?.actor))
        .forEach(cc => {
            const opportune_backstab = actorFeat(cc.actor, "opportune-backstab");
            if (opportune_backstab && canReachEnemy(message.target?.token, cc.token, cc.actor)) {
                postInChatTemplate(_uuid(opportune_backstab), cc);
            }
        })
}

async function disarmingBlock(message) {
    const applied=message.flags?.pf2e?.appliedDamage;
    if(!applied||applied.isHealing||applied.isReverted||!applied.shield?.damage)return;
    const origin=message.flags?.pf2e?.origin?.uuid;
    const source=origin?await fromUuid(origin):null;
    const item=actorFeat(message.actor,'disarming-block');
    if(item&&source?.isMelee&&hasReaction(message.token?.combatant))postInChatTemplate(item.uuid,message.token.combatant);
}

async function convincingIllusion(message) {
    if (messageType(message, 'perception-check') || messageType(message, "saving-throw")) {
        if (message?.flags?.pf2e?.origin?.uuid) {
            const origin = await fromUuid(message?.flags?.pf2e?.origin?.uuid);
            if (hasReaction(origin?.actor?.combatant)) {
                if (successMessageOutcome(message)) {
                    const convincing_illusion = actorFeat(origin?.actor, "convincing-illusion");
                    if (convincing_illusion && origin?.traits?.has("illusion")) {
                        postInChatTemplate(_uuid(convincing_illusion), origin?.actor?.combatant);
                    }
                }
            }
        }
    }
}

async function mentalStatic(message) {
    if (messageType(message, "saving-throw") && hasReaction(message?.token?.combatant)) {
        if (criticalSuccessMessageOutcome(message)) {
            const mStatic = actorFeat(message.actor, "mental-static")
            if (mStatic && hasOption(message, "check:statistic:will") && hasOption(message, "item:trait:mental")) {
                await postTargetInChatTemplate(_uuid(mStatic), message?.actor?.combatant);
            }
        }
    }
}

async function premonitionOfClarity(message) {
    if (messageType(message, "saving-throw")) {
        if (hasReaction(message?.token?.combatant) && anyFailureMessageOutcome(message)) {
            const origin = await fromUuid(message?.flags?.pf2e?.origin?.uuid);
            const poc = actorFeat(message.actor, "premonition-of-clarity");
            if (poc && origin?.traits?.has("mental")) {
                postInChatTemplate(_uuid(poc), message.token.combatant);
            }
        }
    }
}

async function gritAndTenacity(message) {
    if (messageType(message, "saving-throw")) {
        if (hasReaction(message?.token?.combatant) && anyFailureMessageOutcome(message)) {
            const gat = actorFeat(message.actor, "grit-and-tenacity");
            if (gat) {
                postInChatTemplate(_uuid(gat), message.token.combatant);
            }
        }
    }
}

async function orcFerocity(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0 && hasReaction(message?.token?.combatant)) {
            const orc_ferocity = actorFeat(message?.actor, "orc-ferocity");
            if (orc_ferocity) {
                postInChatTemplate(_uuid(orc_ferocity), message?.token?.combatant, "orc-ferocity", true);
            }
        }
    }
}

async function cheatDeath(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0 && hasReaction(message?.token?.combatant)) {
            const cheat_death = actorFeat(message?.actor, "cheat-death");
            if (cheat_death) {
                postInChatTemplate(_uuid(cheat_death), message?.token?.combatant, undefined, true);
            }
        }
    }
}

async function cleave(message) {
    const applied = message.flags?.pf2e?.appliedDamage;
    if (!applied || applied.isHealing || message.actor?.system?.attributes?.hp?.value !== 0) return;
    const origin = message.flags.pf2e.origin?.uuid, strike = origin ? await fromUuid(origin) : null, combatant = strike?.actor?.combatant;
    if (!strike?.isMelee || !enemies(strike.actor, message.actor) || !hasReaction(combatant)) return;
    const cleave = actorFeat(strike.actor, "cleave");
    const next = (game.combat?.turns ?? []).some(a => enemies(strike.actor, a.actor) && a.actor.uuid !== message.actor.uuid
        && a.actor.system?.attributes?.hp?.value > 0 && adjacentEnemy(message.token, a.token));
    if (cleave && next) postInChatTemplate(_uuid(cleave), combatant);
}

async function shieldBlock(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant, "shield-block")) {
            const dTypes = damageTypesOf(message);
            if (dTypes.filter(a => a === "bludgeoning" || a === "piercing" || a === "slashing").length > 0) {
                const sblock = actorFeat(message?.target?.actor, "shield-block");
                if (sblock && hasEffect(message.target?.actor, "effect-raise-a-shield")) {
                    postInChatTemplate(_uuid(sblock), message.target?.token.combatant, "shield-block");
                }
            }
        }
    }
}

async function electricCounter(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const electric_counter = actorFeat(message?.target?.actor, "electric-counter");
            if (electric_counter && hasEffect(message?.target?.actor, "stance-wild-winds-stance")) {
                postInChatTemplate(_uuid(electric_counter), message?.target?.token?.combatant);
            }
        }
    }
}

async function allInMyHead(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const all_in = actorFeat(message?.target?.actor, "all-in-my-head");
            if (all_in && !message?.item?.traits.has("death")) {
                postInChatTemplate(_uuid(all_in), message.target?.token.combatant);
            }
        }
    }
}

async function unexpectedShift(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const unexpecteds = actorFeat(message?.target?.actor, "unexpected-shift");
            if (unexpecteds) {
                postInChatTemplate(_uuid(unexpecteds), message.target?.token.combatant);
            }
        }
    }
}

async function resoundingFinale(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const dTypes = damageTypesOf(message);
            if (dTypes.filter(a => a === "sonic").length > 0) {
                const resounding = actorFeat(message?.target?.actor, "resounding-finale");
                if (resounding) {
                    postInChatTemplate(_uuid(resounding), message.target?.token.combatant);
                }
            }
        }
    }
}

async function reverberate(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const dTypes = damageTypesOf(message);
            if (dTypes.filter(a => a === "sonic").length > 0) {
                const reverberate = actorFeat(message?.target?.actor, "reverberate");
                if (reverberate && message.item.type === "spell") {
                    postInChatTemplate(_uuid(reverberate), message.target?.token.combatant);
                }
            }
        }
    }
}

async function verdantPresence(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const verdantp = actorFeat(message?.target?.actor, "verdant-presence");
            if (verdantp) {
                postInChatTemplate(_uuid(verdantp), message.target?.token.combatant);
            }
        }
    }
    if (message?.flags?.pf2e?.casting || messageType(message, 'spell-cast')) {
        if (message?.item && isActorCharacter(message?.actor)) {
            if (hasReaction(message?.token?.combatant)) {
                const verdant_presence = actorFeat(message?.actor, "verdant-presence");
                if (verdant_presence && (message.flags.pf2e.casting?.tradition ?? message.item.system?.traits?.traditions?.[0]) === "primal") {
                    postInChatTemplate(_uuid(verdant_presence), message?.token?.combatant);
                }
            }
        }
    }
}

async function alignKi(message) {
    if (message?.flags?.pf2e?.casting || messageType(message, 'spell-cast')) {
        if (message?.item && isActorCharacter(message?.actor)) {
            if (hasReaction(message?.token?.combatant)) {
                const align_ki = actorFeat(message?.actor, "align-qi") ?? actorFeat(message?.actor, "align-ki");
                if (align_ki && messageWithTrait(message, "monk")) {
                    postInChatTemplate(_uuid(align_ki), message?.token?.combatant);
                }
            }
        }
    }
}

async function mageHunter(message) {
    if (message?.flags?.pf2e?.casting || messageType(message, 'spell-cast')) {
        (isActorCharacter(message?.actor) ? npcWithReaction() : characterWithReaction())
            .forEach(cc => {
                if (canReachEnemy(message.token, cc.token, cc.actor)) {
                    const mage_hunter = actorFeat(cc.actor, "mage-hunter");
                    if (mage_hunter) {
                        postInChatTemplate(_uuid(mage_hunter), cc);
                    }
                }

                if (getEnemyDistance(message.token, cc.token) <= 30) {
                    const counter_thought = actorFeat(cc.actor, "counter-thought");
                    if (counter_thought && spellWithTrait(message?.item, "mental")) {
                        postInChatTemplate(_uuid(counter_thought), cc);
                    }
                }
            })
    }
}

async function counterThought(message) {
    if (message?.flags?.pf2e?.casting || messageType(message, 'spell-cast')) {
        (isActorCharacter(message?.actor) ? npcWithReaction() : characterWithReaction())
            .forEach(cc => {
                if (getEnemyDistance(message.token, cc.token) <= 30) {
                    const counter_thought = actorFeat(cc.actor, "counter-thought");
                    if (counter_thought && spellWithTrait(message?.item, "mental")) {
                        postInChatTemplate(_uuid(counter_thought), cc);
                    }
                }
            })
    }
}

async function accompany(message) {
    if (message?.flags?.pf2e?.casting || messageType(message, 'spell-cast')) {
        if (message?.item && isActorCharacter(message?.actor)) {
            if (!message?.item?.isCantrip) {
                characterWithReaction()
                    .filter(a => a.actor?.uuid !== message.actor?.uuid)
                    .filter(a => getEnemyDistance(message.token, a.token) <= 30)
                    .forEach(cc => {
                        const accompany = actorFeat(cc.actor, "accompany");
                        if (accompany) {
                            postInChatTemplate(_uuid(accompany), cc);
                        }
                    })
            }
        }
    }
}

async function spellRelay(message) {
    if (message?.flags?.pf2e?.casting || messageType(message, 'spell-cast')) {
        if (message?.item && isActorCharacter(message?.actor)) {
            let spellRange = message?.item?.system?.range?.value?.match(/\d+/g);
            spellRange = spellRange ? spellRange[0] : 0;

            characterWithReaction()
                .filter(a => a.actor?.uuid !== message.actor?.uuid)
                .filter(a => getEnemyDistance(message.token, a.token) <= spellRange)
                .forEach(cc => {
                    const spell_relay = actorFeat(cc.actor, "spell-relay");
                    if (spell_relay) {
                        postInChatTemplate(_uuid(spell_relay), cc);
                    }
                })
        }
    }
}

async function youFailedToAccountForThis(message) {
    if (messageType(message, "spell-attack-roll") || messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const you_failed_to = actorFeat(message?.target?.actor, "you-failed-to-account-for-this");
            if (you_failed_to) {
                postInChatTemplate(_uuid(you_failed_to), message.target?.token.combatant);
            }
        }
    }
}

async function suspectOfOpportunity(message) {
    if (messageType(message, "spell-attack-roll") || messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const suspect_of_opportunity = actorFeat(message?.target?.actor, "suspect-of-opportunity");
            if (suspect_of_opportunity) {
                postInChatTemplate(_uuid(suspect_of_opportunity), message.target?.token.combatant);
            }
        }
    }
}

async function foreseeDanger(message) {
    if (messageType(message, "spell-attack-roll") || messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const foresee_danger = actorFeat(message?.target?.actor, "foresee-danger");
            if (foresee_danger) {
                postInChatTemplate(_uuid(foresee_danger), message.target?.token.combatant);
            }
        }
    }
}

async function mirrorShield(message) {
    // pf2e rolls every attack as "attack-roll"; the domains and the item tell a spell attack.
    if (messageType(message, 'attack-roll') && (message.item?.type === 'spell' || message.flags.pf2e.context.domains?.includes("spell-attack-roll"))) {
        if (hasReaction(message?.target?.token?.combatant) && criticalFailureMessageOutcome(message)) {
            const mirror_shield = actorFeat(message?.target?.actor, "mirror-shield");
            if (mirror_shield) {
                postInChatTemplate(_uuid(mirror_shield), message?.target?.token?.combatant);
            }
        }
    }
}

async function spiritualGuides(message) {
    if (messageType(message, 'perception-check') || messageType(message, 'skill-check')) {
        if (failureMessageOutcome(message) && hasReaction(message?.token?.combatant)) {
            const spiritual_guides = actorFeat(message?.actor, "spiritual-guides")
            if (spiritual_guides) {
                postInChatTemplate(_uuid(spiritual_guides), message.token.combatant);
            }
        }
    }
}

async function squawk(message) {
    if (messageType(message, 'skill-check')) {
        if (hasReaction(message?.token?.combatant)) {
            if (criticalFailureMessageOutcome(message)) {
                const squawk = actorFeat(message?.actor, "squawk");
                if (squawk && !message?.target?.actor?.system?.traits?.value?.includes("tengu")
                    && ["deception", "diplomacy", "intimidation"].some(a => message.flags?.pf2e?.context?.domains?.includes(a))
                ) {
                    postInChatTemplate(_uuid(squawk), message.token.combatant);
                }
            }
        }
    }
}

async function sacrificeArmor(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const dTypes = damageTypesOf(message);

            if (dTypes.filter(a => a === "bludgeoning" || a === "piercing" || a === "slashing").length > 0) {
                const sarmor = actorFeat(message?.target?.actor, "sacrifice-armor");
                if (sarmor) {
                    postInChatTemplate(_uuid(sarmor), message.target?.token.combatant);
                }
            }
        }
    }
}

async function reactiveTransformation(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const dTypes = damageTypesOf(message);

            if (dTypes.filter(a => ["acid", "cold", "electricity", "fire", 'poison'].includes(a)).length > 0) {
                const reactivet = actorFeat(message?.target?.actor, "reactive-transformation");
                if (reactivet) {
                    postInChatTemplate(_uuid(reactivet), message.target?.token.combatant);
                }
            }
        }
    }
}

async function fakeOut(message) {
    if ((messageType(message, 'skill-check') && isActorCharacter(message?.actor) && messageWithTrait(message, "attack"))
        || (messageType(message, 'attack-roll') && isActorCharacter(message?.actor))
    ) {
        characterWithReaction()
            .filter(a => a.actor?.uuid !== message.actor?.uuid)
            .forEach(cc => {
                const fake_out = actorFeat(cc?.actor, "fake-out");
                if (fake_out) {
                    const weapon = hasLoadedFirearmOrCrossbow(cc.actor);
                    if (weapon.length > 0) {
                        const range = Math.max(...weapon.map(a => a.item.rangeIncrement));
                        if (getEnemyDistance(cc?.token, message.target?.token) <= range) {
                            postInChatTemplate(_uuid(fake_out), cc);
                        }
                    }
                }
            })
    }
}

async function rubyResurrection(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0) {
            if (hasReaction(message?.token?.combatant)) {
                const ruby_resurrection = actorFeat(message?.actor, "ruby-resurrection");
                if (ruby_resurrection) {
                    postInChatTemplate(_uuid(ruby_resurrection), message?.token?.combatant, undefined, true);
                }
            }
        }
    }
}

async function rapidResponse(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0) {
            // ally
            if (isActorCharacter(message?.actor)) {
                characterWithReaction()
                    .filter(a => a.actor?.uuid !== message.actor?.uuid)
                    .forEach(cc => {
                        const rapid_response = actorFeat(cc.actor, "rapid-response");
                        if (rapid_response) {
                            postInChatTemplate(_uuid(rapid_response), cc);
                        }
                    });
            }
        }
    }
}

async function no(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value === 0) {
            // ally
            if (isActorCharacter(message?.actor)) {
                characterWithReaction()
                    .filter(a => a.actor?.uuid !== message.actor?.uuid)
                    .forEach(cc => {
                        const no = actorFeat(cc.actor, "no");
                        if (no && message?.actor?.combatant && getEnemyDistance(message.token, cc.token) <= 60) {
                            postInChatTemplate(_uuid(no), cc);
                        }
                    });
            }
        }
    }
}

async function woundedRage(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value !== 0 && hasReaction(message?.token?.combatant)) {
            const wounded_rage = actorFeat(message?.actor, "wounded-rage");
            if (wounded_rage && !hasCondition(message?.actor, "encumbered") && !hasEffect(message.actor, "effect-rage")) {
                postInChatTemplate(_uuid(wounded_rage), message?.token?.combatant);
            }
        }
    }
}

async function negateDamage(message) {
    if (message?.flags?.pf2e?.appliedDamage && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
        if (message.actor.system?.attributes?.hp?.value !== 0 && hasReaction(message?.token?.combatant)) {
            const negate_damage = actorFeat(message?.actor, "negate-damage");
            if (negate_damage) {
                postInChatTemplate(_uuid(negate_damage), message?.token?.combatant);
            }
        }
    }
}

async function distractingExplosion(message) {
    if (!isActorCharacter(message?.actor) && messageWithTrait(message, "concentrate")) {
        characterWithReaction()
            .filter(cc => canReachEnemy(message.token, cc.token, cc.actor))
            .forEach(cc => {
                const distracting_explosion = actorFeat(cc.actor, "distracting-explosion");
                if (distracting_explosion) {
                    postInChatTemplate(_uuid(distracting_explosion), cc);
                }
            });
    }
}

async function embraceThePain(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const embracethepain = actorFeat(message?.target?.actor, "embrace-the-pain");
            if (message?.item?.isMelee && embracethepain) {
                postInChatTemplate(_uuid(embracethepain), message.target?.token.combatant);
            }
        }
    }
}

async function retaliatoryCleansing(message) {
    if (messageType(message, 'damage-roll')) {
        if (hasReaction(message?.target?.token?.combatant) && adjacentEnemy(message.target?.token, message.token)) {
            const rc = actorFeat(message?.target?.actor, "retaliatory-cleansing");
            if (rc) {
                if (actorHeldWeapon(message?.target?.actor).filter(a => a.slug === "holy-water" || (a.weaponTraits.filter(b => b.name === "bomb").length > 0 && a.weaponTraits.filter(b => b.name === "positive").length > 0)).length > 0) {
                    postInChatTemplate(_uuid(rc), message.target?.token.combatant);
                }
            }
        }
    }
}

async function ectoplasmicShield(message) {
    if (messageType(message, 'attack-roll') && hasOption(message, "ranged")) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const ectoplasmic_shield = actorAction(message?.target?.actor, "ectoplasmic-shield");
            if (ectoplasmic_shield) {
                postInChatTemplate(_uuid(ectoplasmic_shield), message.target?.token.combatant);
            }
        }
    }
}

async function nimbleDodge(message) {
    if (messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const nimble_dodge = actorFeat(message?.target?.actor, "nimble-dodge") ?? actorAction(message?.target?.actor, "nimble-dodge");
            if (nimble_dodge && !hasCondition(message?.target?.actor, "encumbered")) {
                postInChatTemplate(_uuid(nimble_dodge), message.target?.token.combatant);
            }
        }
    }
}

async function airyStep(message) {
    if (messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const airy_step = actorFeat(message?.target?.actor, "airy-step") ?? actorAction(message?.target?.actor, "airy-step");
            if (airy_step) {
                postInChatTemplate(_uuid(airy_step), message.target?.token.combatant);
            }
        }
    }
}

async function farabellusFlip(message) {
    if (messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const farabellus_flip = actorFeat(message?.target?.actor, "farabellus-flip");
            if (farabellus_flip) {
                postInChatTemplate(_uuid(farabellus_flip), message.target?.token.combatant);
            }
        }
    }
}

async function reactiveShield(message) {
    if (messageType(message, 'attack-roll') && anySuccessMessageOutcome(message)) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const reactive_shield = actorFeat(message?.target?.actor, "reactive-shield");
            if (reactive_shield && message?.target?.actor?.heldShield && !hasEffect(message?.target?.actor, "effect-raise-a-shield") && message?.item?.isMelee) {
                postInChatTemplate(_uuid(reactive_shield), message.target?.token.combatant);
            }
        }
    }
}

async function pirouette(message) {
    if (messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const pirouette = actorFeat(message?.target?.actor, "pirouette");
            if (pirouette && hasEffect(message?.target?.actor, "stance-masquerade-of-seasons-stance")) {
                postInChatTemplate(_uuid(pirouette), message.target?.token.combatant);
            }
        }
    }
}

async function fieryRetort(message) {
    if (messageType(message, 'attack-roll') && anySuccessMessageOutcome(message)) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const fiery_retort = actorFeat(message?.target?.actor, "fiery-retort");
            if (fiery_retort && adjacentEnemy(message.token, message.target?.token)
                && (message?.item?.isMelee || message?.item?.traits?.has("unarmed"))) {
                postInChatTemplate(_uuid(fiery_retort), message.target?.token.combatant);
            }
        }
    }
}

async function knightsRetaliation(message) {
    if (messageType(message, 'attack-roll')) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const knights_retaliation = actorFeat(message?.target?.actor, "knights-retaliation");
            if (knights_retaliation
                && message?.actor?.system.traits.value.includes("undead")
                && criticalFailureMessageOutcome(message)
            ) {
                postInChatTemplate(_uuid(knights_retaliation), message.target?.token.combatant);
            }
        }
    }
}

async function tangleOfBattle(message) {
    if (messageType(message, 'attack-roll') && criticalSuccessMessageOutcome(message)) {
        if (hasReaction(message?.token?.combatant)) {
            const tob = actorFeat(message?.actor, "tangle-of-battle");
            if (tob && adjacentEnemy(message.target?.token, message?.token)) {
                postInChatTemplate(_uuid(tob), message.token.combatant);
            }
        }
    }
}

async function cleverGambit(message) {
    if (messageType(message, 'attack-roll') && criticalSuccessMessageOutcome(message)) {
        if (hasReaction(message?.token?.combatant)) {
            const clever_gambit = actorFeat(message?.actor, "clever-gambit");
            if (clever_gambit && hasEffect(message?.target?.actor, "effect-recall-knowledge-identified")) {
                postInChatTemplate(_uuid(clever_gambit), message.token.combatant);
            }
        }
    }
}

async function opportuneRiposte(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalFailureMessageOutcome(message) && hasReaction(message?.target?.token?.combatant, "opportune-riposte")) {
            const opportune_riposte = actorFeat(message?.target?.actor, "opportune-riposte") ?? actorAction(message?.target?.actor, "opportune-riposte");
            if (canReachEnemy(message.token, message?.target?.token, message?.target?.actor) && opportune_riposte) {
                postInChatTemplate(_uuid(opportune_riposte), message.target?.token.combatant, "opportune-riposte");
            }
        }
    }
}

async function duelingRiposte(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalFailureMessageOutcome(message) && hasReaction(message?.target?.token?.combatant)) {
            const dueling_riposte = actorFeat(message?.target?.actor, "dueling-riposte");
            if (dueling_riposte && hasEffect(message.target?.actor, "effect-dueling-parry")) {
                postInChatTemplate(_uuid(dueling_riposte), message.target?.token.combatant);
            }
        }
    }
}

async function twinRiposte(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalFailureMessageOutcome(message) && hasReaction(message?.target?.token?.combatant)) {
            const twin_riposte = actorFeat(message?.target?.actor, "twin-riposte");
            if (twin_riposte && canReachEnemy(message.token, message?.target?.token, message?.target?.actor)
                && (hasEffect(message.target?.actor, "effect-twin-parry") || hasEffect(message.target?.actor, "effect-twin-parry-parry-trait"))) {
                postInChatTemplate(_uuid(twin_riposte), message.target?.token.combatant);
            }
        }
    }
}

async function perfectClarity(message) {
    if (messageType(message, 'attack-roll') || (messageType(message, "saving-throw") && (hasOption(message, "check:statistic:will") || message.flags.pf2e.context.domains?.includes("will")))) {
        if (anyFailureMessageOutcome(message)) {
            if (hasReaction(message?.token?.combatant)) {
                const perfect_clarity = actorFeat(message?.actor, "perfect-clarity");
                if (perfect_clarity) {
                    postInChatTemplate(_uuid(perfect_clarity), message?.token?.combatant);
                }
            }
        }
    }
}

async function furiousVengeance(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalSuccessMessageOutcome(message)) {
            if (hasReaction(message?.target?.token?.combatant)) {
                const fv = actorFeat(message?.target?.actor, "furious-vengeance")
                if (canReachEnemy(message.token, message?.target?.token, message?.target?.actor) && fv) {
                    postInChatTemplate(_uuid(fv), message.target?.token.combatant);
                }
            }
        }
    }
}

async function cringe(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalSuccessMessageOutcome(message)) {
            if (hasReaction(message?.target?.token?.combatant)) {
                const cringe = actorFeat(message?.target?.actor, "cringe");
                if (cringe) {
                    postInChatTemplate(_uuid(cringe), message.target?.token.combatant);
                }
            }
        }
    }
}

function stormRetribution(message) {
    if (messageType(message, 'attack-roll')) {
        if (criticalSuccessMessageOutcome(message)) {
            if (adjacentEnemy(message.token, message?.target?.token, message?.target?.actor)) {
                if (message?.item?.isMelee || message?.item?.traits?.has("unarmed")) {
                    if (message?.target?.actor?.system?.resources?.focus?.value > 0) {
                        const sr = actorFeat(message?.target?.actor, "storm-retribution")
                        if (sr) {
                            postInChatTemplate(_uuid(sr), message.target?.token.combatant);
                        }
                    }
                }
            }
        }
    }
}

function courageousOpportunity(message) {
    if (isActorCharacter(message.actor)) {
        return
    }
    if (
        messageWithAnyTrait(message, ["manipulate", "move", "auditory"])
        || (messageType(message, 'attack-roll') && (message?.item?.isRanged===true || hasOption(message,"item:ranged") || message?.flags?.pf2e?.context?.domains?.includes("ranged-attack-roll")))
    ) {
        characterWithReaction()
            .filter(cc => passesReach(message, cc))
            .filter(a => hasEffect(a.actor, "spell-effect-inspire-courage"))
            .forEach(cc => {
                const courageous_opportunity = actorFeat(cc.actor, "courageous-opportunity");
                if (courageous_opportunity) {
                    postInChatTemplate(_uuid(courageous_opportunity), cc);
                }
            });
    }
}

function attackOfOpportunity(message) {
    if (
        (messageType(message, 'attack-roll') && (message?.item?.isRanged===true || hasOption(message,"item:ranged") || message?.flags?.pf2e?.context?.domains?.includes("ranged-attack-roll")))
        || messageWithAnyTrait(message, ["manipulate", "move"])
    ) {
        (isActorCharacter(message.actor) ? npcWithReaction("attack-of-opportunity") : characterWithReaction("attack-of-opportunity"))
            .forEach(cc => {
                const aoo = actorAction(cc.actor, "attack-of-opportunity") ?? actorFeat(cc.actor, "attack-of-opportunity");
                if (aoo) {
                    let specificWeapon = undefined;
                    if (isNPC(cc.actor)) {
                        const match = aoo.name.match('\(([A-Za-z]{1,}) Only\)');
                        if (match && match.length === 3) {
                            specificWeapon = match[2]
                        }
                    }
                    if (passesReach(message, cc, specificWeapon)) {
                        postInChatTemplate(_uuid(aoo), cc, "attack-of-opportunity");
                    }
                }
            })
    }
}

function reactiveStrike(message) {
    if (
        (messageType(message, 'attack-roll') && (message?.item?.isRanged===true || hasOption(message,"item:ranged") || message?.flags?.pf2e?.context?.domains?.includes("ranged-attack-roll")))
        || messageWithAnyTrait(message, ["manipulate", "move"])
    ) {
        [...characterWithReaction("reactive-strike"), ...npcWithReaction("reactive-strike")].filter(c => c.actor?.uuid !== message.actor?.uuid && c.actor?.alliance !== message.actor?.alliance)
            .forEach(cc => {
                const aoo = actorAction(cc.actor, "reactive-strike") ?? actorFeat(cc.actor, "reactive-strike");
                if (aoo) {
                    let specificWeapon = undefined;
                    if (isNPC(cc.actor)) {
                        const match = aoo.name.match(/\((.+?) Only\)/i);
                        if (match && match.length === 2) {
                            specificWeapon = match[1]
                        }
                    }
                    if (passesReach(message, cc, specificWeapon)) {
                        postInChatTemplate(_uuid(aoo), cc, "reactive-strike");
                    }
                }
            })
    }
}

async function emergencyTarge(message) {
    if (messageType(message, "saving-throw")) {
        if (hasReaction(message?.token?.combatant) && anyFailureMessageOutcome(message)) {
            const emergency_targe = actorFeat(message?.actor, "emergency-targe")
            if (emergency_targe && message?.flags?.pf2e?.origin?.type === 'spell') {
                postInChatTemplate(_uuid(emergency_targe), message.token.combatant);
            }
        }
    } else if (messageType(message, 'attack-roll') && anySuccessMessageOutcome(message)) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const emergency_targe = actorFeat(message?.target?.actor, "emergency-targe");
            if (emergency_targe) {
                postInChatTemplate(_uuid(emergency_targe), message.target?.token.combatant);
            }
        }
    }
}

async function impossibleTechnique(message) {
    const hit = messageType(message, 'attack-roll') && anySuccessMessageOutcome(message);
    const failed = messageType(message, "saving-throw") && anyFailureMessageOutcome(message) && await againstEnemy(message);
    if (!hit && !failed) return;
    const actor = hit ? message.target?.actor : message.actor, combatant = (hit ? message.target?.token : message.token)?.combatant;
    if (!hasReaction(combatant)) return;
    const impossible_technique = actorFeat(actor, "impossible-technique");
    if (impossible_technique && !hasCondition(actor, "fatigued") && actor?.armorClass?.parent?.item?.type !== "armor") {
        postInChatTemplate(_uuid(impossible_technique), combatant);
    }
}

async function ripplingSpin(message) {
    if (messageType(message, 'attack-roll') && anySuccessMessageOutcome(message)) {
        if (hasReaction(message?.target?.token?.combatant)) {
            const rippling_spin = actorFeat(message?.target?.actor, "rippling-spin");
            if (rippling_spin && message?.item?.isMelee
                && canReachEnemy(message.token, message?.target?.token, message?.target?.actor)
                && hasEffect(message?.target?.actor, "stance-reflective-ripple-stance")
            ) {
                postInChatTemplate(_uuid(rippling_spin), message.target?.token.combatant);
            }
        }
    }
}

async function guardiansDeflectionFighter(message) {
    if (messageType(message, 'attack-roll') && anySuccessMessageOutcome(message)) {
        if (isTargetCharacter(message)) {
            const rr = message.rolls.at(0);
            const newR = calculateDegreeOfSuccess(message?.flags?.pf2e?.context?.dc?.value, rr._total - 2, rr.dice?.at(0)?.total);

            if (rr.degreeOfSuccess !== newR) {
                characterWithReaction()
                    .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                    .filter(cc => canReachEnemy(message?.target?.token, cc.token, cc.actor))
                    .forEach(cc => {
                        const guardians_def = actorFeat(cc.actor, "guardians-deflection-fighter");
                        if (guardians_def) {
                            postInChatTemplate(_uuid(guardians_def), cc);
                        }
                    })
            }
        }
    }
}

async function guardiansDeflectionSwashbuckler(message) {
    if (messageType(message, 'attack-roll') && anySuccessMessageOutcome(message)) {
        if (isTargetCharacter(message)) {
            const rr = message.rolls.at(0);
            const newR = calculateDegreeOfSuccess(message?.flags?.pf2e?.context?.dc?.value, rr._total - 2, rr.dice?.at(0)?.total);

            if (rr.degreeOfSuccess !== newR) {
                characterWithReaction()
                    .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
                    .filter(cc => canReachEnemy(message?.target?.token, cc.token, cc.actor))
                    .forEach(cc => {
                        const guardians_def = actorFeat(cc.actor, "guardians-deflection-swashbuckler");
                        if (guardians_def) {
                            postInChatTemplate(_uuid(guardians_def), cc);
                        }
                    })
            }
        }
    }
}

async function shieldWardenFighter(message) {
    if (!messageType(message, 'damage-roll')) {
        return
    }
    if (!isTargetCharacter(message)) {
        return
    }
    const dTypes = damageTypesOf(message);
    if (dTypes.filter(a => a === "bludgeoning" || a === "piercing" || a === "slashing").length === 0) {
        return;
    }

    characterWithReaction()
        .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
        .filter(a => hasEffect(a.actor, "effect-raise-a-shield"))
        .filter(a => adjacentEnemy(message.target?.token, a.token))
        .forEach(cc => {
            const shield_warden = actorFeat(cc.actor, "shield-warden-fighter");
            if (shield_warden) {
                postTargetInChatTemplate(_uuid(shield_warden), cc, undefined);
            }
        })
}

async function shieldWardenChampion(message) {
    if (!messageType(message, 'damage-roll')) {
        return
    }
    if (!isTargetCharacter(message)) {
        return
    }
    const dTypes = damageTypesOf(message);
    if (dTypes.filter(a => a === "bludgeoning" || a === "piercing" || a === "slashing").length === 0) {
        return;
    }

    characterWithReaction()
        .filter(a => a.actor?.uuid !== message.target?.actor?.uuid)
        .filter(a => hasEffect(a.actor, "effect-raise-a-shield"))
        .filter(a => adjacentEnemy(message.target?.token, a.token))
        .forEach(cc => {
            const shield_warden = actorFeat(cc.actor, "shield-warden-champion");
            if (shield_warden) {
                postTargetInChatTemplate(_uuid(shield_warden), cc);
            }
        })
}

function standStill(message) {
    if (messageWithTrait(message, "move")) {
        foesWithReaction(message.actor)
            .forEach(cc => {
                const stand_still = actorFeat(cc.actor, "stand-still");
                if (stand_still && passesReach(message, cc)) {
                    postInChatTemplate(_uuid(stand_still), cc);
                }
            });
    }
}

function noEscape(message) {
    if (messageWithTrait(message, "move")) {
        foesWithReaction(message.actor)
            .forEach(cc => {
                const no_escape = actorFeat(cc.actor, "no-escape");
                if (no_escape && canReachEnemy(message?.token, cc.token, cc.actor)) {
                    postInChatTemplate(_uuid(no_escape), cc);
                }
            });
    }
}

function verdistantDefense(message) {
    if (!isActorCharacter(message.actor) && messageWithTrait(message, "move")) {
        characterWithReaction()
            .filter(a => a.actor?.auras?.size > 0)
            .forEach(cc => {
                const everdistant_defense = actorFeat(cc.actor, "everdistant-defense");
                if (everdistant_defense) {
                    const radius = Math.max(...Array.from(cc.actor.auras.values()).map(a => a.radius));
                    if (getEnemyDistance(message.token, cc.token) <= radius) {
                        postInChatTemplate(_uuid(everdistant_defense), cc);
                    }
                }
            })
    }
}

function eerieFlicker(message) {
    if (messageType(message, "attack-roll") && anySuccessMessageOutcome(message)) {
        if (hasReaction(message?.target?.token?.combatant)) {
            let eerieFlicker = actorFeat(message?.target?.actor, "eerie-flicker");
            if (eerieFlicker
                && !hasCondition(message?.target?.actor, "concealed")
                && !hasCondition(message?.target?.actor, "hidden")
                && !hasCondition(message?.target?.actor, "undetected")
            ) {
                postInChatTemplate(_uuid(eerieFlicker), message.target.token.combatant);
            }
        }
    }
}

async function scarsOfSteel(message) {
    if (!messageType(message, 'damage-roll')) {
        return
    }
    if (!hasReaction(message?.target?.token?.combatant)) {
        return
    }

    if (game.pf2e.Predicate.test([
        "check:outcome:critical-success",
        "item:damage:category:physical"
    ], message?.flags?.pf2e?.context?.options || [])) {
        let scarsOfSteel = actorFeat(message?.target?.actor, "scars-of-steel");
        if (scarsOfSteel) {
            postInChatTemplate(_uuid(scarsOfSteel), message.target.token.combatant);
        }
    }
}

async function senseTheUnseen(message) {
    if (!message.isRoll) {
        return
    }
    if (!hasReaction(message?.token?.combatant)) {
        return
    }
    if (message?.flags?.pf2e?.context?.outcome === 'failure' || message?.flags?.pf2e?.context?.outcome === 'criticalFailure') {
        if (game.pf2e.Predicate.test([
            "action:seek"
        ], message?.flags?.pf2e?.context?.options || [])) {
            let feat = actorFeat(message?.actor, "sense-the-unseen");
            if (feat) {
                postInChatTemplate(_uuid(feat), message.token.combatant);
            }
        }
    }
}

function shovingSweep(message) {
    if (messageWithAnyTrait(message, ["move"])) {
        (isActorCharacter(message.actor) ? npcWithReaction() : characterWithReaction())
            .forEach(cc => {
                const aoo = actorFeat(cc.actor, "shoving-sweep");
                if (aoo) {
                    let specificWeapon = undefined;
                    if (isNPC(cc.actor)) {
                        const match = aoo.name.match('\(([A-Za-z]{1,}) Only\)');
                        if (match && match.length === 3) {
                            specificWeapon = match[2]
                        }
                    }
                    if (passesReach(message, cc, specificWeapon)) {
                        postInChatTemplate(_uuid(aoo), cc, "shoving-sweep");
                    }
                }
            })
    }
}

function interceptAttack(message) {
    if (!messageType(message, 'damage-roll')) {
        return
    }
    alliesWithReaction(message.target?.actor)
        .filter(a => getEnemyDistance(message.target.token, a.token) <= 10)
        .forEach(cc => {
            const ia = actorAction(cc.actor, "intercept-attack");
            if (ia) {
                postInChatTemplate(_uuid(ia), cc);
            }
        })

}

function reflexiveCourage(message) {
    let traits = ["manipulate", "move", "auditory"];

    if (traits.some(a => messageWithTrait(message, a))
        || (messageType(message, 'attack-roll') && (message?.item?.isRanged===true || hasOption(message,"item:ranged") || message?.flags?.pf2e?.context?.domains?.includes("ranged-attack-roll")))
    ) {
        characterWithReaction()
            .filter(c=>c?.actor)
            .filter(c=>hasEffect(c.actor, "spell-effect-courageous-anthem"))
            .filter(c=>passesReach(message, c))
            .forEach(cc => {
                const rc = actorFeat(cc.actor, "reflexive-courage");
                if (rc) {
                    postInChatTemplate(_uuid(rc), cc);
                }
            });
    }
}

async function schadenfreude(message) {
    if (messageType(message, "saving-throw")) {
        if (hasReaction(message?.token?.combatant) && criticalFailureMessageOutcome(message)) {
            const _s = actorSpell(message.actor, "schadenfreude");
            if (_s) {
                // Only prepared spells are listed in the slots; a spontaneous caster needs any slot, an innate spell none.
                const entry = _s.spellcasting, slots = Object.values(entry?.system?.slots ?? {});
                const ready = entry?.isPrepared ? slots.flatMap(i => i.prepared ?? []).some(p => p?.id === _s.id && !p.expended)
                    : !entry?.isSpontaneous || slots.some(i => i.value > 0);
                if (ready) {
                    await postInChatTemplate(_uuid(_s), message.token.combatant)
                }
            }
        }
    }
};
export const referenceDetectors={"opportune-backstab":opportuneBackstab,"disarming-block":disarmingBlock,"convincing-illusion":convincingIllusion,"ring-bell":ringBell,"youre-next":youreNext,"mental-static":mentalStatic,"premonition-of-clarity":premonitionOfClarity,"grit-and-tenacity":gritAndTenacity,"emergency-targe":emergencyTarge,"schadenfreude":schadenfreude,"ferocity":ferocity,"orc-ferocity":orcFerocity,"entitys-resurgence":entitysResurgence,"final-spite":finalSpite,"cheat-death":cheatDeath,"cleave":cleave,"shield-block":shieldBlock,"banshee-cry":bansheeCry,"electric-counter":electricCounter,"all-in-my-head":allInMyHead,"unexpected-shift":unexpectedShift,"resounding-finale":resoundingFinale,"reverberate":reverberate,"verdant-presence":verdantPresence,"align-ki":alignKi,"align-qi":alignKi,"mage-hunter":mageHunter,"counter-thought":counterThought,"accompany":accompany,"spell-relay":spellRelay,"you-failed-to-account-for-this":youFailedToAccountForThis,"suspect-of-opportunity":suspectOfOpportunity,"foresee-danger":foreseeDanger,"mirror-shield":mirrorShield,"spiritual-guides":spiritualGuides,"squawk":squawk,"sacrifice-armor":sacrificeArmor,"reactive-transformation":reactiveTransformation,"amulets-abeyance":amuletsAbeyance,"retributive-strike":retributiveStrike,"denier-of-destruction":denierOfDestruction,"glimpse-of-redemption":glimpseOfRedemption,"flash-of-grandeur":flashOfGrandeur,"liberating-step":liberatingStep,"fake-out":fakeOut,"ruby-resurrection":rubyResurrection,"rapid-response":rapidResponse,"no":no,"wounded-rage":woundedRage,"negate-damage":negateDamage,"distracting-explosion":distractingExplosion,"embrace-the-pain":embraceThePain,"reactive-gnaw":reactiveGnaw,"retaliatory-cleansing":retaliatoryCleansing,"iron-command":ironCommand,"selfish-shield":selfishShield,"destructive-vengeance":destructiveVengeance,"nimble-dodge":nimbleDodge,"ectoplasmic-shield":ectoplasmicShield,"airy-step":airyStep,"farabellus-flip":farabellusFlip,"reactive-shield":reactiveShield,"pirouette":pirouette,"fiery-retort":fieryRetort,"knights-retaliation":knightsRetaliation,"tangle-of-battle":tangleOfBattle,"clever-gambit":cleverGambit,"opportune-riposte":opportuneRiposte,"dueling-riposte":duelingRiposte,"twin-riposte":twinRiposte,"perfect-clarity":perfectClarity,"avenging-bite":avengingBite,"vengeful-spite":vengefulSpite,"furious-vengeance":furiousVengeance,"cringe":cringe,"storm-retribution":stormRetribution,"courageous-opportunity":courageousOpportunity,"implements-interruption":implementsInterruption,"attack-of-opportunity":attackOfOpportunity,"reactive-strike":reactiveStrike,"fast-swallow":fastSwallow,"wicked-thorns":wickedThorns,"impossible-technique":impossibleTechnique,"rippling-spin":ripplingSpin,"guardians-deflection-fighter":guardiansDeflectionFighter,"guardians-deflection-swashbuckler":guardiansDeflectionSwashbuckler,"stand-still":standStill,"no-escape":noEscape,"verdistant-defense":verdistantDefense,"shield-warden-fighter":shieldWardenFighter,"shield-warden-champion":shieldWardenChampion,"eerie-flicker":eerieFlicker,"scars-of-steel":scarsOfSteel,"sense-the-unseen":senseTheUnseen,"shoving-sweep":shovingSweep,"intercept-attack":interceptAttack,"reflexive-courage":reflexiveCourage};

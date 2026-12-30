## 14.1.1

Thanks to Umek for contributing this change.

- Share one reaction count with Muerte's Auras during an encounter. Needs a version of Auras that supports it; with any other version, each module counts for itself as before.
- Leave a reaction to Auras when Auras offers it itself, so that only one card appears.

## 14.1.0

Thanks to Umek for reviewing Reactions and contributing fixes and test coverage.

- Read the triggers of monsters, which name themselves instead of saying "you", and many more wordings. Check every alternative of a trigger, whose roll it is, and who is attacked.
- Offer monsters the reactions that characters have as feats, such as Orc Ferocity, Reactive Shield, Stand Still, and Opportune Backstab. Tell two monsters of one kind apart.
- See the damage type of spells in Shield Block and similar reactions, and correct several detectors that stopped with an error.
- Use the champion's aura for every champion reaction, or 15 feet without one. Offer Stand Still and similar reactions when a creature passes through the reach.
- Offer Ferocity and similar reactions at 0 Hit Points, including to defeated combatants. Allow purely mental reactions while paralyzed.
- Store limited uses so that a reaction such as "once per day" is not offered again after use. Offer reactions with a limit in minutes or hours again when the time has passed.
- Keep the same turn when combatants are added, removed, or rerolled. Refresh the reaction of a creature whose turn is skipped quickly. Keep the turns of two encounters apart.
- Show the optional ability card to GMs only, and do not count it as a second use.
- Hide the names of creatures that players do not know. Send prompts caused by a hidden token to GMs only.
- Ask the Nimble Dodge question without blocking other reactions, and end the bonus when its effect ends.
- Offer reactions to the start of an encounter and the end of a turn after a reload or with a second GM.
- Remove expired prompts after a reload, disable the buttons of old prompts, and remove the reaction marker of creatures that leave the encounter.
- Offer free actions without spending a reaction. Do not offer two-action activities as reactions.
- Leave Amulet's Abeyance to PF2e Exploit Vulnerability when that module offers it, and spend one reaction when it protects two allies.
- Find the settings and homebrew reactions of PF2e Reaction Checker when importing. Restore the saved "Before first turn" choice in Actor Settings.
- Add twelve reactions to the Library, and use the skills PF2e lists for a creature in the Recall Knowledge helper.
- Stop writing to the encounter on every turn, build trigger patterns once, and show at most 300 Library rows at a time.

## 14.0.19 - 2026-12-17

- Keep Use, Pass, and Mute results on the original reaction prompt, including the GM Undo button for tracked spending. Remove the completed prompt's decision controls.
- Use PF2e-supported duration units for reaction cooldowns and temporary immunity effects.
- Synchronize the runtime version with the install manifest.

## 14.0.18 - 2026-12-13

- Declare the Foundry v14 verified compatibility field while retaining the minimum 14.360 and maximum v14 requirements, correcting the missing-verification warning.
- Refresh the installation README to the current version. Includes the catalog, detector, chat-scan and unchanged-state performance changes from 14.0.17.
- No reaction runtime changes in this release. Live multiplayer compatibility and GM turn latency remain unverified.

## 14.0.17 - 2026-12-11

- Index static reaction catalogs once instead of repeatedly scanning them for every owned item during combat events.
- Skip reference detectors when no combatant owns the matching ability; build the ownership index once per event.
- Scan persisted chat prompts once per event for duplicate suppression, and once per posted card instead of once per candidate entry.
- Avoid combatant state writes, indicator checks, and state-change notifications when turn advancement leaves state unchanged. Preserve enemy-turn and every-turn pool refreshes and pool configuration reconciliation.
- Add regression coverage for unchanged combatants, detector ownership, and chat-history scan counts. All 112 tests pass; live Foundry FPS and network latency have not been measured.

## 14.0.15

- One opportunity per reaction, creature, and encounter turn; target names on cards.
- Movement reach uses occupied squares and elevation, and checks squares being left.
- Stricter damage recipient checks across reference detectors.
- Configured PF2e self effects keep their durations and receive a fresh start; frequency cooldown effects display the reset time.
- Explicit unconditional temporary immunity is source-specific. Save-dependent immunity still needs separate save resolution.
- Nimble Dodge enables the PF2e AC toggle and clears after the incoming attack.

## 14.0.14 - 2026-12-02

- Stop retrying a failed reaction indicator for the affected combatant until reload, preventing repeated embedded-item errors on turn changes. Show one warning and continue saving reaction counts and notifying the UI. Other combatants' indicators continue updating. This contains stale token-item failures; it does not repair Foundry's underlying token data.

## 14.0.13 - 2026-12-02

- Recheck reaction resources before posting a prompt and suppress empty cards.
- Require the actual defender for Eviscerating Thorns, with successful Grapple or qualifying Strike evidence.
- Match Interposing Earth to an incoming Strike or the caster's Reflex save against a damaging area. Reject Fortitude, Will, unrelated creatures, and unknown save types.
- Match Wooden Double to a critical hit against its caster.
- Eat Fire grants a linked one-action Belch Smoke through the end of the caster's next turn. Using the action, deleting Holding Smoke, unconsciousness, or combat end removes the granted items. Its action card describes the smoke burst and concealment; resolve the cloud using its rules. Remove Holding Smoke when speaking or breathing ends the spell.
- Correct the chat card version badge to the installed release.

## 14.0.12 - 2026-11-23

- Keep one reaction prompt per reacting combatant and trigger action, updating its choices as further movement segments or event stages qualify.
- Collapse duplicate copies of the same reaction into one choice and preserve passed or used cards.
- Enforce self-damage and self-condition trigger requirements across reference and generic detectors.
- Highlight Use with green borders, Pass with red borders, and Mute prompts with yellow borders.

## 14.0.11

- Suppress reaction prompts and use for hidden/non-visible tokens and dead/defeated token, actor or combatant flags, independently of conditions.
- Recheck availability when using older prompts, including free actions.

## 14.0.10 - 2026-11-16

- Block reactions by dead, defeated, and unconscious creatures. Reactive Strike also ignores incapacitated triggering creatures.
- Match Battering Frill to the enemy Strike and its actual defender. Limit movement prompts to one card per reacting combatant per movement.
- Apply Nimble Dodge before the incoming attack and clear it when that roll posts.
- Resolve Restore Reaction against the selected encounter token and allow a missing general reaction to be restored when no spend is recorded.
- Put the MR version at the top of prompt and result cards and remove the extra confirmation card.

## 14.0.9 - 2026-11-11

- Reactive Strike and Attack of Opportunity read Foundry V14 token movement events and check departed spaces along the reported path. A path can trigger once per reaction even when Foundry processes it in multiple updates.
- Movement reminders honor Step, displacement, teleport and the movement suppression key.

## 14.0.8 - 2026-11-11

- Added a targeted Share Life activation for the Potion of Shared Life. Both drinkers gain a one-minute link, and the reaction prompts only when the linked partner takes applied damage within 60 feet.
- Pending Share Life prompts expire with the link.

## 14.0.7 - 2026-11-10

- Chat commands recognize V14 chat data and rich text input, including formatted commands and nonbreaking spaces. Command input is cancelled synchronously before asynchronous actions run.
- Added regression checks for Home, Manager, manual spend/restore, debug permissions, and ordinary chat passthrough.

## 14.0.6 - 2026-11-10

- The shared reaction card changes its Pass button to Passed after the player passes.
- Owners and GMs can mute automatic prompts for one ability for 1 to 99 combat rounds. Other reactions still prompt, and the muted ability remains available through manual spending.

## 14.0.5 - 2026-11-09

- Damage reactions now prompt on damage rolls, with duplicate application prompts suppressed.
- Reactive Strike includes wielded inventory weapon reach and recovers source tokens from roll context.
- Pass persists and highlights the decision for the GM without spending a reaction.
- Targeting asks the GM to confirm an attack before offering Nimble Dodge. Use applies +2 circumstance AC until the next attack against that creature. Wait for the player decision before rolling.

# 14.0.4

- Added a compact GM-only Undo button to reaction-use results, restoring that exact spend once within the same combat turn. Requests are authenticated by the active GM; expired, forged and already-restored results are rejected.
- Added module/version pills to reaction prompts and result cards.
- Documented the existing Enable reaction diagnostic logging toggle in Module Settings.

# 14.0.3

- Owner prompts remain visible for private/blind triggering rolls without copying roll details. Lightened reaction cards and controls.
- Enforced effect traits, damage types, critical-failure wording, melee/ranged modes and explicit ridden-mount targeting across trigger candidates. Fixed “against your mount” being read as “against you”.
- Reactive Strike / Attack of Opportunity tolerate missing context domains and recognize ranged item/options; detector availability checks require the requested ability rather than an unrelated reaction. Held strike reach values supplement weapon reach traits.
- Separated damage-roll and per-target damage-application deduplication so applied damage and additional victims are checked.
- Added authenticated manual spend/GM restore macros, commands and APIs. Restore returns one spent reaction to its original pool; other costs require separate correction.
- Added optional bounded session diagnostics and JSON export for event context, decisions, resource checks, errors and prompt recipients.
- Added regression tests for the reported false positives, player delivery, manual permissions, restoration, logging and Reactive Strike.

## 14.0.2

- Stop Recall Spell reminders for allied casting and stop treating spell rolls as fresh casts.
- Restrict Reactive Flare and other damage reminders to the damaged actor and enforce third-person reach wording. Resolve the source from PF2e origin data; unknown sources cannot pass reach checks.
- Keep specific reference detectors authoritative instead of bypassing their requirements with broad text matching. Suppress repeated choices across message updates, linked cast messages and repeated targeting.
- Ignore reverted damage and ignore-reaction updates. Avoid charging reaction attack/damage cards as another native activation.
- Correct You're Next source credit and Disarming Block's damage-source lookup.
- Restore the PF2e reaction symbol with green/full, yellow/partly spent and red/empty variants and a zero badge.
- Compact reaction prompts with readable dark links, inline buttons and collapsed trigger details. Remove boilerplate from use receipts.

# Changelog

## 14.0.1 — 2026-11-01

- Compact creator pills and content buttons.
- Use Foundry body typography consistently for splash text and headings.
- Reduce Home to four concise cards and a smaller default window.
- Scope button and form styling to window content, preserving native toggle/close controls and their icon fonts.


## 14.0.0 — Initial test release — 2026-11-01

### Added

- Muerte's Reactions module scaffold for Foundry VTT V14 and PF2e.
- Shared Muerte Home/splash styling, creator links, and a GM Reaction Manager. The discount/referral pill is omitted.
- Configurable general reaction capacity, actor overrides, restricted ability/trait pools, and temporary GM-granted reactions.
- Initiative, actor-turn, enemy-turn, and every-turn pool refresh models, including Guardian Ever Ready and Reaction Time.
- Grouped reaction opportunity cards, owner/GM recipients, usage requests, resource checks, and optional token indicators.
- Correct the Story critical attack/save reminders and mythic reaction catalog entries.
- Condition and no-reactions effect checks, native frequency support, and textual frequency cooldown handling.
- Installed item-pack scanning, reaction toggles, custom trigger definitions, and rule import/export controls.
- Recall Knowledge identification helpers and reference-setting migration.
- Conflict handling that disables PF2e Reaction Checker for the world through the active GM and requests a client reload.

### Reference and coverage audit

- Reviewed PF2e Reaction Checker 1.4.3; migrated 96 trigger detectors and retained its 112-entry reference catalog.
- Scanned 30,079 official PF2e item documents, identifying 737 reaction documents and 82 reaction-grant/restriction matches.
- Imported 648 captured reaction entries from the supplied Reactions.odt. Its search header advertises 665 results; that is not the number of captured reaction headings.
- Combined the sources into 773 distinct reaction names/slugs. The official data contributes 126 names absent from the ODT; the ODT contributes 29 absent from the official set.
- Catalog inclusion does not mean every trigger has been fully automated. Candidate reminders and manual-review entries are distinguished in the manager.

### Validation and remaining work

- Draft module imports checked with Foundry API stubs.
- Fixed the Ferocity unconsciousness exception so it cannot mask a separate stunned restriction.
- Separated damage-roll and per-target damage-application deduplication so applied damage and additional victims are checked.
- Added authenticated owner requests, forged/expired/duplicate request checks, mythic/frequency spending and rollback tests.
- Fixed originating-client movement suppression/context, optional versus mandatory Mythic Point costs, stale source pools, and first-turn reaction reminders.
- Automated request/resource checks pass; live Foundry multiplayer validation, movement path interruption, and complex conditional grants still need review.
- Some conditional/immediate reaction grants currently require the GM's temporary-grant controls.
- Added licensing notices, README, visual previews, and validated release packaging. Live Foundry verification remains outstanding.
- Package layout: one unpacked muertes-reactions/ module, latest install ZIP/checksum in dist/, and older release ZIPs in archive/. No current/ or builds/ copies are maintained.
## 14.0.16

- Disorienting Opening applies off-guard on a Reactive Strike or Attack of Opportunity hit, until the start of the reacting creature's next turn. Confirm reaction use before rolling the melee Strike against the triggering creature.


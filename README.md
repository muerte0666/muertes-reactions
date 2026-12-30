# Muerte's Reactions

**Current release 14.1.1** · [Module profile](https://www.muertesrpg.com/foundry/modules/muertes-reactions)

Track PF2e reaction opportunities, general and restricted reaction pools, and GM/player prompts. Requires Foundry VTT v14. Requires Foundry VTT 14.360+ and PF2e 8.1.2+.

## Install and update

In Foundry Setup, open **Add-on Modules → Install Module** and paste this public manifest URL.

```text
https://raw.githubusercontent.com/muerte0666/muertes-reactions/main/manifest.json
```

Enable the module under **Manage Modules**. Use Foundry's package update control for manifest installs. For a manual install, get the [release ZIP](https://github.com/muerte0666/muertes-reactions/releases/download/v14.1.1/muertes-reactions-14.1.1.zip).

## At the table

When the second willing creature drinks from a **Potion of Shared Life**, select one drinker's token, target the other, and run **Link Share Life** or enter `!mr share-life`. The link grants the reaction to both drinkers for one minute of Foundry world time, including time advanced outside combat. Applied damage to the linked token can prompt the other drinker if they're within 60 feet. Each drinker can have one active link. Delete either link effect to end it early.

Open Home through Module Settings, the generated Home macro, or `!mr`. GMs can use `!mr manager`. Opportunities are private to GMs and optionally the actor's owners. Confirm the trigger, requirements, perception and range, then choose **Use reaction** or **Pass**. Confirmed use records a matching reaction and required Mythic Point/frequency costs. Resolve the actual reaction's attacks, damage, movement, rerolls, spell slots and other effects through normal PF2e workflows. A reminder does not interrupt an attack or apply its effect automatically.

Choose **Mute prompts** next to an ability and enter a number of combat rounds. The mute starts immediately and expires when the encounter reaches the current round plus that number. It applies to that ability for that combatant. Other reactions can still prompt. Use the **Spend Reaction** macro or `!mr spend` to record the muted ability manually.

General reactions default to 1 and refresh at the start of the actor's turn. The default before-first-turn policy is to wait, with a world setting and actor override for the GM's ruling. Guardian Ever Ready grants a guardian-restricted initial reaction, and Reaction Time grants its additional guardian pool. Pools restricted to abilities or traits spend before general reactions. Shield Block is recognized as a guardian class-granted option.

Supported pool sources include Tactical/Combat Reflexes, Quick Shield Block, Divine Reflexes, Reflexive Riposte, Improved Dueling/Twin Riposte, Reaction Time, Triple Opportunity, Hydra heads, Inexhaustible Countermoves, Slinger's Reflexes, Endless Return, Esoteric Reflexes, Aldori's Retort, Instinctual Interception, Boundless Reprisals and active Cenotaph Stance. Ideaform uses the native `ideaform` toggle. Source/activation handling for complex conditional grants remains under review; use the manager's temporary grant controls when needed.

## Manager and customization

The Encounter tab shows each combatant's general and restricted pools. GMs can correct remaining counts, set actor base/initiative overrides, block reactions and grant temporary reactions that expire at that actor's next turn. Use temporary grants for Commander Drilled Reactions, Preparation, Seasoned Command and other situational grants whose eligibility needs adjudication.

The Library tab has 785 distinct names/slugs merged from 113 reference entries, 749 official PF2e reaction documents, and 648 captured AoN export entries. Source documents and name counts differ because of duplicate and legacy variants. Catalog inclusion is not a claim of full trigger automation. The manager distinguishes retained reference detectors, candidate trigger reminders and manual-review triggers.

Use Coverage & Scan to read installed item-pack indexes for additional reactions. Actor-owned reaction items are discovered independently. Complex perception, target relationships, item activations, companion links and prerequisites may still require manual review. Configure a companion's owner actor UUID in Actor Settings for companion-save reminders.

World/actor custom pools use JSON such as:

```json
[{"id":"custom-mythic","label":"Mythic reactions","count":1,"traits":["mythic"],"slugs":[],"refresh":"turn"}]
```

`slugs` and `traits` are alternative eligibility matches. Empty lists allow any reaction. Actor Settings can increase the base count instead. Use unique custom IDs across world and actor pools.

Homebrew triggers use JSON such as:

```json
[{"id":"custom-counterspell","itemSlug":"counterspell","trigger":"An enemy casts a spell.","range":60,"ownerRequirements":[{"kind":"held","slug":"staff"}]}]
```

Requirements accept `kind: effect` with a `slug`, or `kind: held` with a `slug` and optional `trait`. Subjects can be `owner`, `actor` or `target`. The English trigger parser recognizes common event families; use the manual opportunity controls for unsupported triggers. Original legacy homebrew definitions are retained for review; only simple safe conversions are enabled automatically.

## Movement and timing limits

Hold V while moving a token to suppress movement reminders for a Step, forced movement, teleport or correction. Integration callers can pass `mrxSkip: true` in the token movement operation. Reactive Strike checks the departed spaces along the path Foundry reports. On gridless maps it checks departure waypoints. Prompts appear after the movement update. Center-based measurements can require range adjudication for large tokens.

Correct the Story recognizes an enemy's critical success on either an attack or saving throw. Its confirmed prompt use costs a reaction and 1 Mythic Point. Resolve the forced reroll and fortune/misfortune interaction with the GM. Before-roll defenses may be reminded only after a roll unless targeting reminders are enabled; confirm applicability before changing a result.

Token indicators are optional and include pool breakdowns. A total can include restricted reactions that cannot pay for the desired ability. Stunned, paralyzed, petrified, confused, unconscious and no-reactions effects restrict use. Paralyzed still allows purely mental reactions. Ferocity-like reactions can be offered for their zero-HP transition without bypassing a separate stunned restriction. Slowed/quickened do not alter reaction capacity. In an encounter, a version of Muerte's Auras that supports it spends its aura reactions from the same pools.

## Validation

Automated tests cover the pure pool model, source catalogs, common mythic triggers, conflict handling and selected integration workflows. The module has not been verified in a live multiplayer Foundry world. Treat this as a testing release, not a claim that all catalog entries are fully automated. See CHANGELOG.md and THIRD-PARTY-NOTICES.md.


## Manual corrections and diagnostic logging (14.0.4)

Select one encounter token, then run the generated **Spend Reaction** or **Restore Reaction** macro. The commands are `!mr spend` and `!mr restore`; script equivalents are `game.mrx.spend()` and `game.mrx.restore()`. Spend opens an ability picker and records the chosen ability using its eligible pool, frequency and Mythic Point costs. Actor owners may spend; only GMs may restore. Requests are authenticated and resolved by the active GM.

Restore returns the most recently spent reaction to its original pool and permits its trigger to be used again. It does **not** refund Mythic Points, frequency charges, spell slots or resolved effects; correct those separately on the sheet. Manager remaining-count fields can correct other pool mistakes, including a missing history entry. The actor's normal next-turn refresh remains unchanged.

Enable **Send reaction prompts to actor owners** in Module Settings. Owners receive ability-only prompts even when a triggering roll is private or blind; private source results are not copied into the prompt. A migrated setting may still be disabled from the older module.

For Defend Mount, set **Currently ridden mount actor UUID** in the rider's Manager → Actor Settings and clear it when dismounted. The module requires this explicit relationship rather than assuming an attacked ally is a mount.

As GM, run `!mr debug on`, reproduce the issue, then `!mr debug export`. Send the resulting `muertes-reactions-debug.json` with what you expected to happen. Run `!mr debug off` afterward; `!mr debug clear` clears this session's buffer. The Manager Coverage & Scan tab also exports logs. Enable logging on the active GM client: automatic detection runs there. Logs retain at most 2,000 session entries with time, actor IDs, event kinds, traits, damage types, outcomes, positions, candidate decisions, resource checks, detector errors, duplicate suppression and recipients. Logs can contain encounter information.

The shared checks now reject missing qualifying effect traits, damage types and attack modes. Raw saves do not establish a qualifying effect or a critical failure. Complex prerequisites and perception still need table confirmation; the catalog is broader than the supported automatic checks. Movement checks use the prior position and do not interrupt movement or inspect each square in its path.


### Result-card Undo and logging setting

In **Configure Settings → Module Settings → Muerte’s Reactions**, toggle **Enable reaction diagnostic logging** on or off. It is off by default and applies to the world; the active GM records the automatic checks.

Reaction-use result cards have a small GM-only **Undo** button. It restores the exact reaction spent by that card, once, during the same combat turn. After the turn changes, use `!mr restore` or Manager for corrections. As with the restore command, Undo restores only the reaction pool, not Mythic Points, frequency charges or ability effects. Free-action results have no reaction to restore. Prompt and result cards include a module/version pill.

### Eat Fire and Belch Smoke

Confirming Eat Fire, or posting its native spell card with native reaction tracking enabled, adds Belch Smoke and a linked Holding Smoke effect. Belch Smoke is one action, available through the end of your next turn. Post its action card to consume the stored smoke. The card includes the 5-foot burst within 20 feet and the cloud's one-minute concealment rules; cloud placement and concealment are resolved at the table. Remove Holding Smoke if you speak, inhale, or exhale. Unconsciousness and expiration remove the action automatically. Eat Fire's fire resistance and spell resource costs remain part of normal spell resolution.

[Changelog](CHANGELOG.md)

// Types for the game data format (see the top of data.ts).

// What a skill or item multiplies by its effect
export type TargetedStat = "xp" | "income" | "expense"
export type GlobalStat = "happiness" | "lifespan" | "gameSpeed" | "evilGain" | "soulGain" | "echoGain" | "maxLevelBonus" | "insightGain"
export type Stat = TargetedStat | GlobalStat

// xp, income and expense boosts say what they apply to ("all", "jobs",
// "skills", "items", a category name or a task id); global stats don't.
export type Boost =
    | {readonly stat: TargetedStat, readonly of: string}
    | {readonly stat: GlobalStat, readonly of?: never}

// One condition for unlocking something. A definition's conditions are all
// of the same kind.
// Each spec rules out the other kinds' keys, so a mix fails the typecheck.
type SpecKey = "task" | "level" | "coins" | "age" | "evil" | "souls" | "echoes" | "divinity"
type None<Keys extends SpecKey> = {readonly [Key in Keys]?: never}
export type TaskRequirementSpec = {readonly task: string, readonly level: number} & None<Exclude<SpecKey, "task" | "level">>
export type CoinRequirementSpec = {readonly coins: number} & None<Exclude<SpecKey, "coins">>
export type AgeRequirementSpec = {readonly age: number} & None<Exclude<SpecKey, "age">>
export type EvilRequirementSpec = {readonly evil: number} & None<Exclude<SpecKey, "evil">>
export type SoulsRequirementSpec = {readonly souls: number} & None<Exclude<SpecKey, "souls">>
export type EchoesRequirementSpec = {readonly echoes: number} & None<Exclude<SpecKey, "echoes">>
export type DivinityRequirementSpec = {readonly divinity: number} & None<Exclude<SpecKey, "divinity">>
export type RequirementSpec = TaskRequirementSpec | CoinRequirementSpec | AgeRequirementSpec | EvilRequirementSpec
    | SoulsRequirementSpec | EchoesRequirementSpec | DivinityRequirementSpec

// Replaces a skill's default effect of 1 + effect * level
export type EffectCurve =
    | {readonly type: "log", readonly base: number, readonly divisor?: number}
    | {readonly type: "logReduction", readonly base: number, readonly divisor: number, readonly minimum: number}

interface Definition {
    readonly id: string
    readonly name: string
    readonly requires: readonly RequirementSpec[]
}

interface TaskDefinition extends Definition {
    readonly category: string
    readonly maxXp: number
    readonly tooltip: string
}

export interface JobDefinition extends TaskDefinition {
    readonly income: number
}

export interface SkillDefinition extends TaskDefinition {
    readonly effect: number
    readonly description: string
    readonly effectCurve?: EffectCurve
    readonly boosts: readonly Boost[]
}

export interface ItemDefinition extends Definition {
    readonly category: string
    readonly expense: number
    readonly effect: number
    readonly tooltip: string
    // Properties have neither: their effect is always happiness
    readonly description?: string
    readonly boosts?: readonly Boost[]
}

// Reveals a category's rows, or a part of the page the page chooses.
// reveals: categories kept wholly out of sight (header and all) until this
//   unlock is reached. Until then the game doesn't hint they exist.
// hidesNext (category unlocks): once unlocked, the category doesn't preview
//   what its next locked row needs, so each one arrives as a surprise.
export interface UnlockDefinition extends Definition {
    readonly category?: string
    readonly reveals?: readonly string[]
    readonly hidesNext?: boolean
    readonly permanent?: boolean
}

// Anything with its own unlock requirement
export type AnyDefinition = JobDefinition | SkillDefinition | ItemDefinition | UnlockDefinition

// The four prestige shops, one per layer above Rebirth I: Tithes (paid in
// evil), Contracts (souls), Vessels (souls) and Laws (echoes). See prestige.ts.
export type PrestigeShop = "tithes" | "contracts" | "vessels" | "laws"

// What an owned offer does: multiplies a stat like a skill's boost, or
// switches on a feature the game checks for by the offer's id (ownsOffer)
export type OfferEffect =
    | {readonly boost: Boost, readonly multiplier: number, readonly feature?: never}
    | {readonly feature: true, readonly boost?: never, readonly multiplier?: never}

// When an offer is shown: once the shop's reset has happened this many times,
// or once the most ever held of the currency the shop is paid in reaches this
// much, and then only after the offer named by after (an id) is owned
export type OfferOpening =
    | {readonly resets: number, readonly held?: never, readonly after?: never}
    | {readonly held: number, readonly after?: string, readonly resets?: never}

export interface OfferDefinition {
    readonly id: string
    readonly name: string
    readonly description: string // its effect, as the Prestige tab shows it
    readonly layer: PrestigeShop
    readonly cost: number // in the shop's currency
    readonly opensAt: OfferOpening
    readonly effect: OfferEffect
}

// What earns an achievement (data.ts). Each condition has one kind:
// resets: that reset has happened at least once (a count in state.ts)
// age: this life has reached that age, in years
// reached: the job (by id) is unlocked in this life
// living: the property (by id) is the one lived in
// allOffers: every offer of that prestige shop is owned at once
// bound: a category (Tithes) or a Contract (Vessels) is bound and counts
// fullVessel: a Vessel holds a task at the most levels Vessels can hold
export type AchievementCondition =
    | {readonly resets: "rebirthOneCount" | "rebirthTwoCount" | "pactCount" | "unmakeCount"}
    | {readonly age: number}
    | {readonly reached: string}
    | {readonly living: string}
    | {readonly allOffers: PrestigeShop}
    | {readonly bound: "category" | "contract"}
    | {readonly fullVessel: true}

export interface AchievementDefinition {
    readonly id: string
    readonly name: string
    readonly hint: string // what to do, shown while it is locked
    readonly flavour: string // shown once it is earned
    // The unlock (by id) that shows it while locked, so a layer's
    // achievements stay out of sight until the layer is glimpsed. Earned
    // ones always show.
    readonly shownAfter?: string
    readonly condition: AchievementCondition
}

// Trials of the Eye (trials.ts): a life lived under a vow, a restriction,
// to reach a goal. Keeping the vow clears the tier and grants its boon for
// good.

// What a vow rules out for the life. Every part is optional.
// forsworn: categories, or job, skill or item ids, that can't be taken up.
//   The starting property never is: there is always somewhere to sleep.
// noMaxLevelBonus: max levels give no xp bonus
// noSoulsPassive: souls don't multiply the evil gained
// lifespan: the life ends at this age, in years, whatever boosts lifespan
export interface TrialRestriction {
    readonly forsworn?: readonly string[]
    readonly noMaxLevelBonus?: true
    readonly noSoulsPassive?: true
    readonly lifespan?: number
}

// One condition of a Trial's goal: a requirement, as an unlock has, or a
// job (by id) reached in this life, its unlock requirement met
export type TrialGoal = RequirementSpec | {readonly reached: string}

// A kept tier's boon. Every kind is optional but one of them is needed.
// boosts: multiplies each stat by multiplier, like a prestige offer; with
//   beforeAge, only while the life is younger than that (years)
// effectOf: multiplies what these skills' (by id) levels add to their
//   effect, the share past ×1
// feature: switches on a feature the game checks for by name (hasBoon)
export type TrialBoon =
    | {readonly boosts: readonly Boost[], readonly multiplier: number, readonly beforeAge?: number, readonly effectOf?: never, readonly feature?: never}
    | {readonly effectOf: readonly string[], readonly multiplier: number, readonly boosts?: never, readonly beforeAge?: never, readonly feature?: never}
    | {readonly feature: string, readonly boosts?: never, readonly effectOf?: never, readonly multiplier?: never, readonly beforeAge?: never}

// When a tier opens: once that reset has happened this many times
export interface TrialOpening {
    readonly resets: "rebirthTwoCount" | "pactCount" | "unmakeCount" | "apotheosisCount"
    readonly count: number
}

export interface TrialTier {
    // What must be reached in the life, all at once
    readonly goal: readonly TrialGoal[]
    readonly boon: TrialBoon
    readonly boonText: string // the boon, as the Amulet shows it
    readonly opensAt: TrialOpening
}

export interface TrialDefinition {
    readonly id: string
    readonly name: string
    readonly vow: string // the restriction, as the Amulet shows it
    readonly restriction: TrialRestriction
    readonly tiers: readonly TrialTier[] // I, II and III, at most three
}

// The Scriptorium's five branches of studies (scriptorium.ts)
export type StudyBranch = "annals" | "ledgers" | "martial" | "grimoires" | "notes"

// The resets a study can wait for, as their counts in state.ts
export type StudyReset = "rebirthOneCount" | "rebirthTwoCount" | "pactCount" | "unmakeCount" | "apotheosisCount"

// What a study needs before a scribe can work on it. All of a study's
// requirements must be met.
// study: that study (by id) is finished
// resets: that reset has happened at least count times
// trial: at least that many tiers of that Trial (by id) were kept
// tiersKept: at least that many tiers were kept, of any Trials
export type StudyRequirement =
    | {readonly study: string, readonly resets?: never, readonly count?: never, readonly trial?: never, readonly tiers?: never, readonly tiersKept?: never}
    | {readonly resets: StudyReset, readonly count: number, readonly study?: never, readonly trial?: never, readonly tiers?: never, readonly tiersKept?: never}
    | {readonly trial: string, readonly tiers: number, readonly study?: never, readonly resets?: never, readonly count?: never, readonly tiersKept?: never}
    | {readonly tiersKept: number, readonly study?: never, readonly resets?: never, readonly count?: never, readonly trial?: never, readonly tiers?: never}

// A study's cost beyond Insight, in a prestige currency, paid when a scribe
// first starts on it
export interface StudyExtraCost {
    readonly currency: "evil" | "souls" | "echoes"
    readonly amount: number
}

// A study can have volumes: once one is finished, the next can be studied,
// each costing more (scriptorium.ts, getVolumeCost) and adding the boost
// again. A feature study has one volume.
export interface StudyDefinition {
    readonly id: string
    readonly name: string
    readonly description: string // the first volume's effect, as the Scriptorium tab shows it
    readonly branch: StudyBranch
    readonly cost: number // Insight, for the first volume
    readonly volumes?: number // the most volumes, 1 if left out
    readonly extraCost?: StudyExtraCost // for each volume
    readonly requires: readonly StudyRequirement[]
    // The same shapes as a prestige offer's effect
    readonly effect: OfferEffect
}

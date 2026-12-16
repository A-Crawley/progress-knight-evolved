// Static game data. Each job, skill and item is defined once, with a stable
// id that saves can refer to even if its display name changes.
//
// requires: what must be reached before it is shown and can be used. Task
//   requirements refer to other jobs/skills by id.
// effectCurve (skills, optional): replaces the default effect of
//   1 + effect * level.
//   {type: "log", base, divisor?}: 1 + log_base(level + 1) / divisor
//     (divisor 1 if left out)
//   {type: "logReduction", base, divisor, minimum}:
//     1 - log_base(level + 1) / divisor, but never below minimum
// boosts: what a skill or item multiplies by its effect. (A property's effect
//   is always happiness, so properties don't list boosts.)
//   stat: "xp", "income", "expense", "happiness", "lifespan", "gameSpeed"
//     "evilGain", "soulGain", "echoGain" or "maxLevelBonus" (scales the max
//     level's share of the xp multiplier, 1 + maxLevel / 10)
//   of: which tasks or items it applies to (xp, income and expense only):
//     "all", "jobs", "skills", "items", a category name, or a task id
//
// The older lookup tables the rest of the game uses (jobBaseData,
// jobCategories, tooltips, ...) are derived from these definitions.
//
// The definitions are checked against the types in types.ts, and the ids
// they refer to are checked against the ids that exist (see the end of
// this file), so a typo fails npm run typecheck.

import type { JobDefinition, SkillDefinition, ItemDefinition, UnlockDefinition, OfferDefinition, AchievementDefinition, StudyBranch, StudyDefinition, TrialDefinition } from "./types.ts"

function definitionsByName<T extends {name: string}>(definitions: readonly T[]): Record<string, T> {
    const byName: Record<string, T> = {}
    for (const definition of definitions) byName[definition.name] = definition
    return byName
}

// Category name -> entity names, in definition order
function namesByCategory(definitions: readonly {name: string, category: string}[]): Record<string, string[]> {
    const categories: Record<string, string[]> = {}
    for (const definition of definitions) {
        if (!categories[definition.category]) categories[definition.category] = []
        categories[definition.category].push(definition.name)
    }
    return categories
}

const jobList = [
    // Common work
    {id: "beggar", name: "Beggar", category: "Common work", maxXp: 50, income: 5, requires: [],
        tooltip: "Struggle day and night for a couple of copper coins. It feels like you are at the brink of death each day."},
    {id: "farmer", name: "Farmer", category: "Common work", maxXp: 100, income: 9, requires: [{task: "beggar", level: 10}],
        tooltip: "Plow the fields and grow the crops. It's not much but it's honest work."},
    {id: "fisherman", name: "Fisherman", category: "Common work", maxXp: 200, income: 15, requires: [{task: "farmer", level: 10}],
        tooltip: "Reel in various fish and sell them for a handful of coins. A relaxing but still a poor paying job."},
    {id: "miner", name: "Miner", category: "Common work", maxXp: 400, income: 40, requires: [{task: "strength", level: 10}, {task: "fisherman", level: 10}],
        tooltip: "Delve into dangerous caverns and mine valuable ores. The pay is quite meager compared to the risk involved."},
    {id: "blacksmith", name: "Blacksmith", category: "Common work", maxXp: 800, income: 80, requires: [{task: "strength", level: 30}, {task: "miner", level: 10}],
        tooltip: "Smelt ores and carefully forge weapons for the military. A respectable and OK paying commoner job."},
    {id: "merchant", name: "Merchant", category: "Common work", maxXp: 1600, income: 150, requires: [{task: "bargaining", level: 50}, {task: "blacksmith", level: 10}],
        tooltip: "Travel from town to town, bartering fine goods. The job pays decently well and is a lot less manually-intensive."},

    // Military
    {id: "squire", name: "Squire", category: "Military", maxXp: 100, income: 5, requires: [{task: "strength", level: 5}],
        tooltip: "Carry around your knight's shield and sword along the battlefield. Very meager pay but the work experience is quite valuable."},
    {id: "footman", name: "Footman", category: "Military", maxXp: 1000, income: 50, requires: [{task: "strength", level: 20}, {task: "squire", level: 10}],
        tooltip: "Put down your life to battle with enemy soldiers. A courageous, respectable job but you are still worthless in the grand scheme of things."},
    {id: "veteran_footman", name: "Veteran footman", category: "Military", maxXp: 10000, income: 120, requires: [{task: "battle_tactics", level: 40}, {task: "footman", level: 10}],
        tooltip: "More experienced and useful than the average footman, take out the enemy forces in battle with your might. The pay is not that bad."},
    {id: "knight", name: "Knight", category: "Military", maxXp: 100000, income: 300, requires: [{task: "strength", level: 100}, {task: "veteran_footman", level: 10}],
        tooltip: "Slash and pierce through enemy soldiers with ease, while covered in steel from head to toe. A decently paying and very respectable job."},
    {id: "veteran_knight", name: "Veteran knight", category: "Military", maxXp: 1000000, income: 1000, requires: [{task: "battle_tactics", level: 150}, {task: "knight", level: 10}],
        tooltip: "Utilising your unmatched combat ability, slaughter enemies effortlessly. Most footmen in the military would never be able to acquire such a well paying job like this."},
    {id: "elite_knight", name: "Elite knight", category: "Military", maxXp: 7500000, income: 3000, requires: [{task: "strength", level: 300}, {task: "veteran_knight", level: 10}],
        tooltip: "Obliterate squadrons of enemy soldiers in one go with extraordinary proficiency, while equipped with the finest gear. Such a feared unit on the battlefield is paid extremely well."},
    {id: "holy_knight", name: "Holy knight", category: "Military", maxXp: 40000000, income: 15000, requires: [{task: "mana_control", level: 500}, {task: "elite_knight", level: 10}],
        tooltip: "Collapse entire armies in mere seconds with your magically imbued blade. The handful of elite knights who attain this level of power are showered with coins."},
    {id: "legendary_knight", name: "Legendary knight", category: "Military", maxXp: 150000000, income: 50000, requires: [{task: "mana_control", level: 1000}, {task: "battle_tactics", level: 1000}, {task: "holy_knight", level: 10}],
        tooltip: "Feared worldwide, obliterate entire nations in a blink of an eye. Roughly every century, only one holy knight is worthy of receiving such an esteemed title."},

    // The Arcane Association
    {id: "student", name: "Student", category: "The Arcane Association", maxXp: 100000, income: 100, requires: [{task: "concentration", level: 200}, {task: "meditation", level: 200}],
        tooltip: "Study the theory of mana and practice basic spells. There is minor pay to cover living costs, however, this is a necessary stage in becoming a mage."},
    {id: "apprentice_mage", name: "Apprentice mage", category: "The Arcane Association", maxXp: 1000000, income: 1000, requires: [{task: "mana_control", level: 400}, {task: "student", level: 10}],
        tooltip: "Under the supervision of a mage, perform basic spells against enemies in battle. Generous pay will be provided to cover living costs."},
    {id: "mage", name: "Mage", category: "The Arcane Association", maxXp: 10000000, income: 7500, requires: [{task: "mana_control", level: 700}, {task: "apprentice_mage", level: 10}],
        tooltip: "Turn the tides of battle through casting intermediate spells and mentor other apprentices. The pay for this particular job is extremely high."},
    {id: "wizard", name: "Wizard", category: "The Arcane Association", maxXp: 100000000, income: 50000, requires: [{task: "mana_control", level: 1000}, {task: "mage", level: 10}],
        tooltip: "Utilise advanced spells to ravage and destroy entire legions of enemy soldiers. Only a small percentage of mages deserve to attain this role and are rewarded with an insanely high pay."},
    {id: "master_wizard", name: "Master wizard", category: "The Arcane Association", maxXp: 10000000000, income: 250000, requires: [{task: "mana_control", level: 1500}, {task: "wizard", level: 10}],
        tooltip: "Blessed with unparalleled talent, perform unbelievable feats with magic at will. It is said that a master wizard has enough destructive power to wipe an empire off the map."},
    {id: "chairman", name: "Chairman", category: "The Arcane Association", maxXp: 1000000000000, income: 1000000, requires: [{task: "mana_control", level: 2000}, {task: "master_wizard", level: 10}],
        tooltip: "Spend your days administrating The Arcane Association and investigate the concepts of true immortality. The chairman receives ludicrous amounts of pay daily."},

    // The Infernal Court: opened by the first soul (the_infernal_court unlock),
    // the tier above the Arcane Association
    {id: "cultist", name: "Cultist", category: "The Infernal Court", maxXp: 10000000, income: 2500000, requires: [{task: "chairman", level: 100}],
        tooltip: "Kneel in the ash before the Court and chant the old names. The pit pays its faithful better than any academy ever paid its chairman."},
    {id: "warlock", name: "Warlock", category: "The Infernal Court", maxXp: 100000000, income: 10000000, requires: [{task: "cultist", level: 10}],
        tooltip: "Bargain with lesser fiends on the Court's behalf, and keep a share of every deal you strike."},
    {id: "hellbinder", name: "Hellbinder", category: "The Infernal Court", maxXp: 1000000000, income: 50000000, requires: [{task: "warlock", level: 10}],
        tooltip: "Chain the demons that would not bargain. The Court rewards those who keep its servants in line."},
    {id: "duke_of_the_pit", name: "Duke of the Pit", category: "The Infernal Court", maxXp: 10000000000, income: 250000000, requires: [{task: "hellbinder", level: 10}],
        tooltip: "Take a seat at the Court itself. A whole circle of the pit now answers to you, and pays you tribute."},

    // The Hourwardens: opened by the first echo (the_hourwardens unlock), the
    // tier above the Infernal Court. A new cycle has no souls, so it signs
    // the Pact and climbs the Court again before Timekeeper opens, unless a
    // Vessel holds Duke of the Pit at 10. Timekeeper pays 200 times Duke of
    // the Pit (GAME-132): the Court's own pay boosts make a levelled Duke
    // earn ~30 times its base, and at 4 times it Timekeeper was never worth
    // taking.
    {id: "timekeeper", name: "Timekeeper", category: "The Hourwardens", maxXp: 100000000, income: 50000000000, requires: [{task: "duke_of_the_pit", level: 10}],
        tooltip: "Tend the great clocks in the spire where time was unmade. Every hour that passes there is counted, and paid for in gold."},
    {id: "chronomancer", name: "Chronomancer", category: "The Hourwardens", maxXp: 1000000000, income: 250000000000, requires: [{task: "timekeeper", level: 10}],
        tooltip: "Turn the hours back and forth at the Wardens' bidding. Kings pay dearly for a day they could live again."},
    {id: "keeper_of_hours", name: "Keeper of Hours", category: "The Hourwardens", maxXp: 10000000000, income: 1250000000000, requires: [{task: "chronomancer", level: 10}],
        tooltip: "Hold the keys to every hour that was, and every hour that will be. Nothing in the world is older than your wealth."},
] as const satisfies readonly JobDefinition[]
export const jobs: readonly JobDefinition[] = jobList

const skillList = [
    // Fundamentals
    {id: "concentration", name: "Concentration", category: "Fundamentals", maxXp: 100, effect: 0.01, description: "Skill xp", boosts: [{stat: "xp", of: "skills"}], requires: [],
        tooltip: "Improve your learning speed through practising intense concentration activities."},
    {id: "productivity", name: "Productivity", category: "Fundamentals", maxXp: 100, effect: 0.01, description: "Job xp", boosts: [{stat: "xp", of: "jobs"}], requires: [{task: "concentration", level: 5}],
        tooltip: "Learn to procrastinate less at work and receive more job experience per day."},
    {id: "bargaining", name: "Bargaining", category: "Fundamentals", maxXp: 100, effect: -0.01, description: "Expenses", effectCurve: {type: "logReduction", base: 7, divisor: 10, minimum: 0.1}, boosts: [{stat: "expense", of: "items"}], requires: [{task: "concentration", level: 20}],
        tooltip: "Study the tricks of the trade and persuasive skills to lower any type of expense."},
    {id: "meditation", name: "Meditation", category: "Fundamentals", maxXp: 100, effect: 0.01, description: "Happiness", boosts: [{stat: "happiness"}], requires: [{task: "concentration", level: 30}, {task: "productivity", level: 20}],
        tooltip: "Fill your mind with peace and tranquility to tap into greater happiness from within."},

    // Combat
    {id: "strength", name: "Strength", category: "Combat", maxXp: 100, effect: 0.01, description: "Military pay", boosts: [{stat: "income", of: "Military"}], requires: [],
        tooltip: "Condition your body and strength through harsh training. Stronger individuals are paid more in the military."},
    {id: "battle_tactics", name: "Battle tactics", category: "Combat", maxXp: 100, effect: 0.01, description: "Military xp", boosts: [{stat: "xp", of: "Military"}], requires: [{task: "concentration", level: 20}],
        tooltip: "Create and revise battle strategies, improving experience gained in the military."},
    {id: "muscle_memory", name: "Muscle memory", category: "Combat", maxXp: 100, effect: 0.01, description: "Strength xp", boosts: [{stat: "xp", of: "strength"}], requires: [{task: "concentration", level: 30}, {task: "strength", level: 30}],
        tooltip: "Strengthen your neurons through habit and repetition, improving strength gains throughout the body."},

    // Magic
    {id: "mana_control", name: "Mana control", category: "Magic", maxXp: 100, effect: 0.01, description: "Arcane xp", boosts: [{stat: "xp", of: "The Arcane Association"}], requires: [{task: "concentration", level: 200}, {task: "meditation", level: 200}],
        tooltip: "Strengthen your mana channels throughout your body, aiding you in becoming a more powerful magical user."},
    {id: "immortality", name: "Immortality", category: "Magic", maxXp: 100, effect: 0.01, description: "Longer lifespan", effectCurve: {type: "log", base: 33}, boosts: [{stat: "lifespan"}], requires: [{task: "apprentice_mage", level: 10}],
        tooltip: "Lengthen your lifespan through the means of magic. However, is this truly the immortality you have tried seeking for...?"},
    {id: "time_warping", name: "Time warping", category: "Magic", maxXp: 100, effect: 0.01, description: "Gamespeed", effectCurve: {type: "log", base: 13}, boosts: [{stat: "gameSpeed"}], requires: [{task: "mage", level: 10}],
        tooltip: "Bend space and time through forbidden techniques, resulting in a faster gamespeed."},
    {id: "super_immortality", name: "Super immortality", category: "Magic", maxXp: 100, effect: 0.01, description: "Longer lifespan", boosts: [{stat: "lifespan"}], requires: [{task: "chairman", level: 1000}],
        tooltip: "Through harnessing ancient, forbidden techniques, lengthen your lifespan drastically beyond comprehension."},

    // Dark magic
    {id: "dark_influence", name: "Dark influence", category: "Dark magic", maxXp: 100, effect: 0.01, description: "All xp", boosts: [{stat: "xp", of: "all"}], requires: [{evil: 1}],
        tooltip: "Encompass yourself with formidable power bestowed upon you by evil, allowing you to pick up and absorb any job or skill with ease."},
    {id: "evil_control", name: "Evil control", category: "Dark magic", maxXp: 100, effect: 0.01, description: "Evil gain", boosts: [{stat: "evilGain"}], requires: [{evil: 1}],
        tooltip: "Tame the raging and growing evil within you, improving evil gain in-between rebirths."},
    {id: "intimidation", name: "Intimidation", category: "Dark magic", maxXp: 100, effect: -0.01, description: "Expenses", effectCurve: {type: "logReduction", base: 7, divisor: 10, minimum: 0.1}, boosts: [{stat: "expense", of: "items"}], requires: [{evil: 1}],
        tooltip: "Learn to emit a devilish aura which strikes extreme fear into other merchants, forcing them to give you heavy discounts."},
    {id: "demon_training", name: "Demon training", category: "Dark magic", maxXp: 100, effect: 0.01, description: "All xp", boosts: [{stat: "xp", of: "all"}], requires: [{evil: 25}],
        tooltip: "A mere human body is too feeble and weak to withstand evil. Train with forbidden methods to slowly manifest into a demon, capable of absorbing knowledge rapidly."},
    {id: "life_drain", name: "Life drain", category: "Dark magic", maxXp: 100, effect: 0.01, description: "Longer lifespan", effectCurve: {type: "log", base: 10, divisor: 12}, boosts: [{stat: "lifespan"}], requires: [{evil: 50}],
        tooltip: "Siphon the years from those around you and weave them into your own, holding old age at bay a little longer."},
    {id: "blood_meditation", name: "Blood meditation", category: "Dark magic", maxXp: 100, effect: 0.01, description: "Evil gain", boosts: [{stat: "evilGain"}], requires: [{evil: 75}],
        tooltip: "Grow and culture the evil within you through the sacrifice of other living beings, drastically increasing evil gain."},
    {id: "forbidden_lore", name: "Forbidden lore", category: "Dark magic", maxXp: 100, effect: 0.01, description: "Magic and Arcane xp", boosts: [{stat: "xp", of: "Magic"}, {stat: "xp", of: "The Arcane Association"}], requires: [{evil: 150}],
        tooltip: "Study the tomes the Arcane Association keeps locked away. What they teach of magic, they were right to hide."},
    {id: "hex_of_haste", name: "Hex of haste", category: "Dark magic", maxXp: 100, effect: 0.01, description: "Gamespeed", effectCurve: {type: "log", base: 10, divisor: 8}, boosts: [{stat: "gameSpeed"}], requires: [{evil: 250}],
        tooltip: "Lay a curse upon time itself, so that the days hurry past at your command."},
    {id: "demons_wealth", name: "Demon's wealth", category: "Dark magic", maxXp: 100, effect: 0.002, description: "Job pay", boosts: [{stat: "income", of: "jobs"}], requires: [{evil: 500}],
        tooltip: "Through the means of dark magic, multiply the raw matter of the coins you receive from your job."},
    {id: "lingering_memories", name: "Lingering memories", category: "Dark magic", maxXp: 100, effect: 0.0005, description: "Max level bonus", boosts: [{stat: "maxLevelBonus"}], requires: [{evil: 1000}],
        tooltip: "Bind the memories of your past lives to your soul, so that what you once mastered returns all the faster."},
    {id: "undying", name: "Undying", category: "Dark magic", maxXp: 100, effect: 0.01, description: "Longer lifespan", effectCurve: {type: "log", base: 10, divisor: 8}, boosts: [{stat: "lifespan"}], requires: [{evil: 2500}],
        tooltip: "Offer your mortality to the evil within. Death will still come for you, but it will have to wait."},

    // Infernal arts: opened by souls, as Dark magic is by evil, and fuelled by
    // them (engine.ts)
    {id: "soul_harvest", name: "Soul harvest", category: "Infernal arts", maxXp: 100, effect: 0.01, description: "Soul gain", effectCurve: {type: "log", base: 10, divisor: 4}, boosts: [{stat: "soulGain"}], requires: [{souls: 1}],
        tooltip: "Learn to reap what the Pact leaves behind, so that every signature yields more souls."},
    {id: "infernal_oratory", name: "Infernal oratory", category: "Infernal arts", maxXp: 100, effect: 0.01, description: "Infernal Court pay", boosts: [{stat: "income", of: "The Infernal Court"}], requires: [{souls: 1}],
        tooltip: "Speak in the tongue of the pit. The Court pays more to those who can argue their worth in it."},
    {id: "hellfire_vigour", name: "Hellfire vigour", category: "Infernal arts", maxXp: 100, effect: 0.01, description: "Longer lifespan", effectCurve: {type: "log", base: 10, divisor: 8}, boosts: [{stat: "lifespan"}], requires: [{souls: 10}],
        tooltip: "Let the fires of the pit burn in your veins. They keep the cold of the grave a while longer."},
    {id: "abyssal_insight", name: "Abyssal insight", category: "Infernal arts", maxXp: 100, effect: 0.01, description: "All xp", boosts: [{stat: "xp", of: "all"}], requires: [{souls: 25}],
        tooltip: "Gaze into the abyss and learn what it knows. Everything else becomes easier to learn by comparison."},
    {id: "pact_craft", name: "Pact craft", category: "Infernal arts", maxXp: 100, effect: 0.01, description: "Evil gain", effectCurve: {type: "log", base: 10, divisor: 4}, boosts: [{stat: "evilGain"}], requires: [{souls: 50}],
        tooltip: "Study the wording of your contracts with the pit, and find the clauses that pay you more evil."},
] as const satisfies readonly SkillDefinition[]
export const skills: readonly SkillDefinition[] = skillList

const itemList = [
    // Properties
    {id: "homeless", name: "Homeless", category: "Properties", expense: 0, effect: 1, requires: [{coins: 0}],
        tooltip: "Sleep on the uncomfortable, filthy streets while almost freezing to death every night. It cannot get any worse than this."},
    {id: "tent", name: "Tent", category: "Properties", expense: 15, effect: 1.4, requires: [{coins: 0}],
        tooltip: "A thin sheet of tattered cloth held up by a couple of feeble, wooden sticks. Horrible living conditions but at least you have a roof over your head."},
    {id: "wooden_hut", name: "Wooden hut", category: "Properties", expense: 100, effect: 2, requires: [{coins: 10000}],
        tooltip: "Shabby logs and dirty hay glued together with horse manure. Much more sturdy than a tent, however, the stench isn't very pleasant."},
    {id: "cottage", name: "Cottage", category: "Properties", expense: 750, effect: 3.5, requires: [{coins: 75000}],
        tooltip: "Structured with a timber frame and a thatched roof. Provides decent living conditions for a fair price."},
    {id: "house", name: "House", category: "Properties", expense: 3000, effect: 6, requires: [{coins: 300000}],
        tooltip: "A building formed from stone bricks and sturdy timber, which contains a few rooms. Although quite expensive, it is a comfortable abode."},
    {id: "large_house", name: "Large house", category: "Properties", expense: 25000, effect: 12, requires: [{coins: 2500000}],
        tooltip: "Much larger than a regular house, which boasts even more rooms and multiple floors. The building is quite spacious but comes with a hefty price tag."},
    {id: "small_palace", name: "Small palace", category: "Properties", expense: 300000, effect: 25, requires: [{coins: 30000000}],
        tooltip: "A very rich and meticulously built structure rimmed with fine metals such as silver. Extremely high expenses to maintain for a lavish lifestyle."},
    {id: "grand_palace", name: "Grand palace", category: "Properties", expense: 5000000, effect: 60, requires: [{coins: 500000000}],
        tooltip: "A grand residence completely composed of gold and silver. Provides the utmost luxurious and comfortable living conditions possible for a ludicrous price."},
    // Gated by souls: the first property after the Pact
    {id: "brimstone_keep", name: "Brimstone keep", category: "Properties", expense: 60000000, effect: 150, requires: [{souls: 10}],
        tooltip: "A fortress of black stone above a vent of the pit itself. The air reeks of sulphur, but the Court's favoured live nowhere finer."},
    // Gated by echoes: the first property after Unmake Time
    {id: "hourglass_spire", name: "Hourglass spire", category: "Properties", expense: 12000000000, effect: 400, requires: [{echoes: 10}],
        tooltip: "A tower of glass and brass where the sand runs upwards. From its top you can watch the years go by, and none of them touch you."},

    // Misc
    {id: "book", name: "Book", category: "Misc", expense: 10, effect: 1.5, description: "Skill xp and Insight", boosts: [{stat: "xp", of: "skills"}, {stat: "insightGain"}], requires: [{coins: 0}],
        tooltip: "A place to write down all your thoughts and discoveries, allowing you to learn a lot more quickly."},
    {id: "dumbbells", name: "Dumbbells", category: "Misc", expense: 50, effect: 1.5, description: "Strength xp", boosts: [{stat: "xp", of: "strength"}], requires: [{coins: 5000}],
        tooltip: "Heavy tools used in strenuous exercise to toughen up and accumulate strength even faster than before. "},
    {id: "personal_squire", name: "Personal squire", category: "Misc", expense: 200, effect: 2, description: "Job xp", boosts: [{stat: "xp", of: "jobs"}], requires: [{coins: 20000}],
        tooltip: "Assists you in completing day to day activities, giving you more time to be productive at work."},
    {id: "steel_longsword", name: "Steel longsword", category: "Misc", expense: 1000, effect: 2, description: "Military xp", boosts: [{stat: "xp", of: "Military"}], requires: [{coins: 100000}],
        tooltip: "A fine blade used to slay enemies even quicker in combat and therefore gain more experience."},
    {id: "butler", name: "Butler", category: "Misc", expense: 7500, effect: 1.5, description: "Happiness", boosts: [{stat: "happiness"}], requires: [{coins: 750000}],
        tooltip: "Keeps your household clean at all times and also prepares three delicious meals per day, leaving you in a happier, stress-free mood."},
    {id: "sapphire_charm", name: "Sapphire charm", category: "Misc", expense: 50000, effect: 3, description: "Magic xp", boosts: [{stat: "xp", of: "Magic"}], requires: [{coins: 5000000}],
        tooltip: "Embedded with a rare sapphire, this charm activates more mana channels within your body, providing a much easier time learning magic."},
    {id: "study_desk", name: "Study desk", category: "Misc", expense: 1000000, effect: 2, description: "Skill xp and Insight", boosts: [{stat: "xp", of: "skills"}, {stat: "insightGain"}], requires: [{coins: 100000000}],
        tooltip: "A dedicated area which provides many fine stationery and equipment designed for furthering your progress in research."},
    {id: "library", name: "Library", category: "Misc", expense: 10000000, effect: 1.5, description: "Skill xp and Insight", boosts: [{stat: "xp", of: "skills"}, {stat: "insightGain"}], requires: [{coins: 1000000000}],
        tooltip: "Stores a collection of books, each containing vast amounts of information from basic life skills to complex magic spells."},
    // Gated by souls
    {id: "soul_lantern", name: "Soul lantern", category: "Misc", expense: 20000000, effect: 1.5, description: "Infernal arts xp", boosts: [{stat: "xp", of: "Infernal arts"}], requires: [{souls: 1}],
        tooltip: "A lamp that burns on a captured soul. In its cold green light, the infernal arts come easier."},
    {id: "pact_ledger", name: "Pact ledger", category: "Misc", expense: 50000000, effect: 2, description: "Infernal Court pay", boosts: [{stat: "income", of: "The Infernal Court"}], requires: [{souls: 10}],
        tooltip: "A ledger of every contract signed with the Court, kept by a clerk who never sleeps. Your claims on its treasury are always paid."},
    // Gated by echoes, priced against Timekeeper's pay as Brimstone keep and
    // Pact ledger are against Duke of the Pit's
    {id: "stilled_clock", name: "Stilled clock", category: "Misc", expense: 5000000000, effect: 1.1, description: "Gamespeed", boosts: [{stat: "gameSpeed"}], requires: [{echoes: 1}],
        tooltip: "A clock whose hands stopped the moment time was unmade. Keep it near, and the days slip past a little quicker."},
    {id: "wardens_tome", name: "Wardens' tome", category: "Misc", expense: 10000000000, effect: 2, description: "Hourwardens xp", boosts: [{stat: "xp", of: "The Hourwardens"}], requires: [{echoes: 10}],
        tooltip: "The Hourwardens' own record of every hour they have kept. Read it, and their work comes to you as if you had always known it."},
] as const satisfies readonly ItemDefinition[]
export const items: readonly ItemDefinition[] = itemList

// Parts of the game that are hidden until their requirements are met. A
// category unlock reveals that category's rows; until then its header shows
// what unlocks it. A reveals unlock keeps categories out of sight entirely
// until it is reached, so they only appear as the game opens up. The page
// decides what the others reveal, asking isUnlocked(id) (engine.ts).
const unlockList = [
    {id: "the_arcane_association", name: "The Arcane Association", category: "The Arcane Association", requires: [{task: "concentration", level: 200}, {task: "meditation", level: 200}]},
    {id: "dark_magic", name: "Dark magic", category: "Dark magic", hidesNext: true, requires: [{evil: 1}]},
    {id: "infernal_arts", name: "Infernal arts", category: "Infernal arts", hidesNext: true, requires: [{souls: 1}]},
    {id: "the_infernal_court", name: "The Infernal Court", category: "The Infernal Court", requires: [{souls: 1}]},
    {id: "the_hourwardens", name: "The Hourwardens", category: "The Hourwardens", requires: [{echoes: 1}]},
    // The Scriptorium's tab is glimpsed halfway to the Arcane glimpse, which
    // opens it (scriptorium.ts)
    {id: "scriptorium_glimpse", name: "Scriptorium glimpse", permanent: true, requires: [{task: "concentration", level: 50}, {task: "meditation", level: 50}]},
    {id: "arcane_glimpse", name: "Arcane glimpse", reveals: ["The Arcane Association", "Magic"], permanent: true, requires: [{task: "concentration", level: 100}, {task: "meditation", level: 100}]},
    {id: "dark_glimpse", name: "Dark glimpse", reveals: ["Dark magic"], permanent: true, requires: [{age: 200}]},
    // Once the Pact can first be signed
    {id: "infernal_glimpse", name: "Infernal glimpse", reveals: ["Infernal arts", "The Infernal Court"], permanent: true, requires: [{evil: 2500}]},
    // Once time can first be unmade
    {id: "hourwardens_glimpse", name: "Hourwardens glimpse", reveals: ["The Hourwardens"], permanent: true, requires: [{souls: 100}]},
    {id: "military_glimpse", name: "Military glimpse", reveals: ["Military"], permanent: true, requires: [{task: "strength", level: 1}]},
    // 100 times the Book's upkeep, the rule the other items follow
    {id: "misc_glimpse", name: "Misc glimpse", reveals: ["Misc"], permanent: true, requires: [{coins: 1000}]},
    {id: "shop", name: "Shop", permanent: true, requires: [{coins: 750}]},
    {id: "rebirth_tab", name: "Rebirth tab", permanent: true, requires: [{age: 25}]},
    {id: "rebirth_note_1", name: "Rebirth note 1", requires: [{age: 45}]},
    {id: "rebirth_note_2", name: "Rebirth note 2", permanent: true, requires: [{age: 65}]},
    {id: "rebirth_note_3", name: "Rebirth note 3", requires: [{age: 200}]},
    {id: "evil_info", name: "Evil info", requires: [{evil: 1}]},
    // The Pact's gate: both in the same life (engine.ts, isPactReady). A
    // requirement holds one kind of condition, so the gate is two unlocks.
    {id: "pact_evil", name: "Pact evil", requires: [{evil: 2500}]},
    {id: "pact_age", name: "Pact age", requires: [{age: 300}]},
    // Unmake Time's gate, the same way (engine.ts, isUnmakeReady)
    {id: "unmake_souls", name: "Unmake souls", requires: [{souls: 100}]},
    {id: "unmake_age", name: "Unmake age", requires: [{age: 500}]},
    // With the shop, when the first property can be bought
    {id: "happiness_info", name: "Happiness info", permanent: true, requires: [{coins: 750}]},
    {id: "time_warping_info", name: "Time warping info", requires: [{task: "mage", level: 10}]},
    {id: "automation", name: "Automation", permanent: true, requires: [{age: 20}]},
    {id: "quick_task_display", name: "Quick task display", permanent: true, requires: [{age: 20}]},
] as const satisfies readonly UnlockDefinition[]
export const unlocks: readonly UnlockDefinition[] = unlockList

// The prestige shops' offers (prestige.ts), each shop's in its own order.
// opensAt: {resets: n} after the shop's reset has happened n times (Tithes:
//   Embrace evil), or {held: n} once n of its currency has been held, with
//   after: id also waiting for that offer of the shop to be owned. In
//   Vessels and Laws, held only counts from the shop's first reset.
// The bindings, Inheritance, Steward's ledger, Half-remembered dark, the
// Vessels and the bound contracts are features: the engine checks for them
// by id.
const offerList = [
    // Tithes, paid in evil and lost at the Pact
    {id: "bound_memories", name: "Bound memories", description: "One chosen category keeps its max levels through Embrace evil",
        layer: "tithes", cost: 100, opensAt: {resets: 5}, effect: {feature: true}},
    {id: "borrowed_years", name: "Borrowed years", description: "Lifespan ×1.1",
        layer: "tithes", cost: 500, opensAt: {held: 250}, effect: {boost: {stat: "lifespan"}, multiplier: 1.1}},
    {id: "second_binding", name: "Second binding", description: "A second bound category",
        layer: "tithes", cost: 1500, opensAt: {resets: 10}, effect: {feature: true}},
    {id: "ember_of_greed", name: "Ember of greed", description: "Job pay ×1.5",
        layer: "tithes", cost: 1000, opensAt: {held: 1000}, effect: {boost: {stat: "income", of: "jobs"}, multiplier: 1.5}},
    {id: "black_candles", name: "Black candles", description: "Dark magic XP ×2",
        layer: "tithes", cost: 2000, opensAt: {resets: 15}, effect: {boost: {stat: "xp", of: "Dark magic"}, multiplier: 2}},
    {id: "blood_price", name: "Blood price", description: "Evil gain ×1.25",
        layer: "tithes", cost: 3000, opensAt: {held: 2500}, effect: {boost: {stat: "evilGain"}, multiplier: 1.25}},
    {id: "stolen_decades", name: "Stolen decades", description: "Lifespan ×1.15",
        layer: "tithes", cost: 5000, opensAt: {resets: 20}, effect: {boost: {stat: "lifespan"}, multiplier: 1.15}},
    {id: "forbidden_ledger", name: "Forbidden ledger", description: "Arcane Association XP ×2",
        layer: "tithes", cost: 8000, opensAt: {held: 7500}, effect: {boost: {stat: "xp", of: "The Arcane Association"}, multiplier: 2}},
    {id: "hollow_crown", name: "Hollow crown", description: "Happiness ×1.5",
        layer: "tithes", cost: 12000, opensAt: {resets: 30}, effect: {boost: {stat: "happiness"}, multiplier: 1.5}},
    {id: "third_binding", name: "Third binding", description: "A third bound category",
        layer: "tithes", cost: 20000, opensAt: {held: 15000}, effect: {feature: true}},
    // Contracts, paid in souls and lost at Unmake Time
    {id: "evils_due", name: "Evil's due", description: "Evil gain ×2",
        layer: "contracts", cost: 5, opensAt: {resets: 1}, effect: {boost: {stat: "evilGain"}, multiplier: 2}},
    {id: "inheritance", name: "Inheritance", description: "Start every life with some coins",
        layer: "contracts", cost: 10, opensAt: {held: 20}, effect: {feature: true}},
    {id: "stewards_ledger", name: "Steward's ledger", description: "Shop auto-purchase",
        layer: "contracts", cost: 15, opensAt: {resets: 2}, effect: {feature: true}},
    {id: "half_remembered_dark", name: "Half-remembered dark", description: "Dark magic keeps half its max levels through Embrace evil",
        layer: "contracts", cost: 25, opensAt: {held: 40}, effect: {feature: true}},
    {id: "infernal_tutor", name: "Infernal tutor", description: "Infernal arts XP ×2",
        layer: "contracts", cost: 30, opensAt: {resets: 3}, effect: {boost: {stat: "xp", of: "Infernal arts"}, multiplier: 2}},
    {id: "soul_interest", name: "Soul interest", description: "Soul gain ×1.5",
        layer: "contracts", cost: 50, opensAt: {held: 75}, effect: {boost: {stat: "soulGain"}, multiplier: 1.5}},
    {id: "demonic_stamina", name: "Demonic stamina", description: "Lifespan ×1.1",
        layer: "contracts", cost: 75, opensAt: {resets: 5}, effect: {boost: {stat: "lifespan"}, multiplier: 1.1}},
    {id: "courtly_favour", name: "Courtly favour", description: "Infernal Court pay ×2",
        layer: "contracts", cost: 100, opensAt: {held: 150}, effect: {boost: {stat: "income", of: "The Infernal Court"}, multiplier: 2}},
    {id: "deeper_pact", name: "Deeper pact", description: "Soul gain ×2",
        layer: "contracts", cost: 150, opensAt: {resets: 8}, effect: {boost: {stat: "soulGain"}, multiplier: 2}},
    {id: "ever_burning", name: "Ever-burning", description: "Evil gain ×3",
        layer: "contracts", cost: 250, opensAt: {held: 300}, effect: {boost: {stat: "evilGain"}, multiplier: 3}},
    // Vessels, paid in souls and lost at Apotheosis. The slots and level caps
    // are features the engine reads by id (engine.ts, vesselSlotOffers and
    // vesselCaps), as are the bound contracts.
    {id: "first_vessel", name: "First vessel", description: "A Vessel: bind souls to a job or skill, up to level 10",
        layer: "vessels", cost: 10, opensAt: {resets: 1}, effect: {feature: true}},
    {id: "deeper_vessel", name: "Deeper vessel", description: "Vessels hold up to level 25",
        layer: "vessels", cost: 25, opensAt: {held: 50, after: "first_vessel"}, effect: {feature: true}},
    {id: "second_vessel", name: "Second vessel", description: "A second Vessel",
        layer: "vessels", cost: 40, opensAt: {resets: 2}, effect: {feature: true}},
    {id: "bound_contract", name: "Bound contract", description: "One chosen Contract survives Unmake Time",
        layer: "vessels", cost: 60, opensAt: {held: 100}, effect: {feature: true}},
    {id: "third_vessel", name: "Third vessel", description: "A third Vessel",
        layer: "vessels", cost: 80, opensAt: {resets: 3}, effect: {feature: true}},
    {id: "wider_vessel", name: "Wider vessel", description: "Vessels hold up to level 50",
        layer: "vessels", cost: 100, opensAt: {held: 150, after: "deeper_vessel"}, effect: {feature: true}},
    {id: "echoing_hollow", name: "Echoing hollow", description: "Echo gain ×1.5",
        layer: "vessels", cost: 150, opensAt: {resets: 5}, effect: {boost: {stat: "echoGain"}, multiplier: 1.5}},
    {id: "fourth_vessel", name: "Fourth vessel", description: "A fourth Vessel",
        layer: "vessels", cost: 200, opensAt: {held: 250}, effect: {feature: true}},
    {id: "brimmed_vessel", name: "Brimmed vessel", description: "Vessels hold up to level 100",
        layer: "vessels", cost: 300, opensAt: {resets: 8}, effect: {feature: true}},
    {id: "second_bound_contract", name: "Second bound contract", description: "A second Contract survives Unmake Time",
        layer: "vessels", cost: 400, opensAt: {held: 500}, effect: {feature: true}},
] as const satisfies readonly OfferDefinition[]
export const prestigeOffers: readonly OfferDefinition[] = offerList

// The Scriptorium (scriptorium.ts): its branches, in the order the tab shows
// them, and the studies its scribes work on. Insight pays for a study; some
// also cost a prestige currency (extraCost). A study's effect is a boost or a
// feature the engine checks for by id, like an offer's.
export const studyBranches: Record<StudyBranch, string> = {
    annals: "Annals",
    ledgers: "Ledgers",
    martial: "Martial treatises",
    grimoires: "Grimoires",
    notes: "Scribe's notes",
}

// Costs climb along each branch and with each layer. Every study that
// boosts a stat has volumes, so there is always more to study: 8 for those
// open from the start, 6 for those that open with Embrace evil and 5 for
// those that open with the Pact or Unmake Time. Tuned with the bot
// (GAME-136) to finish a volume about every 1.8 hours of play from the
// Arcane glimpse to the first Unmake Time, while moving the first Pact and
// Unmake Time by less than a tenth. Insight comes slowly for a while after
// each Pact, as lives start over, so Infernal inks opens with the first one.
// Each Trial opens a study of its own once its Tier I is kept (the last in
// each branch), and keeping any vow opens Vow keeper.
const studyList = [
    // Annals: lifespan and time
    {id: "annals_of_the_long_lived", name: "Annals of the long-lived", description: "Lifespan ×1.02", branch: "annals", cost: 100000, volumes: 8,
        requires: [], effect: {boost: {stat: "lifespan"}, multiplier: 1.02}},
    {id: "water_clock", name: "Water clock", description: "Game speed ×1.02", branch: "annals", cost: 5300000, volumes: 8,
        requires: [{study: "annals_of_the_long_lived"}], effect: {boost: {stat: "gameSpeed"}, multiplier: 1.02}},
    {id: "chronicle_of_kings", name: "Chronicle of kings", description: "Lifespan ×1.02", branch: "annals", cost: 3800000, volumes: 8,
        requires: [{study: "annals_of_the_long_lived"}], effect: {boost: {stat: "lifespan"}, multiplier: 1.02}},
    {id: "elixir_recipes", name: "Elixir recipes", description: "Lifespan ×1.05", branch: "annals", cost: 3000000, volumes: 6,
        requires: [{study: "chronicle_of_kings"}, {resets: "rebirthTwoCount", count: 1}], effect: {boost: {stat: "lifespan"}, multiplier: 1.05}},
    {id: "sundial_treatise", name: "Sundial treatise", description: "Game speed ×1.04", branch: "annals", cost: 9100000, volumes: 6,
        requires: [{study: "water_clock"}, {resets: "rebirthTwoCount", count: 5}], effect: {boost: {stat: "gameSpeed"}, multiplier: 1.04}},
    {id: "deathless_genealogies", name: "Deathless genealogies", description: "Lifespan ×1.05", branch: "annals", cost: 5000000, volumes: 5,
        requires: [{study: "elixir_recipes"}, {resets: "pactCount", count: 1}], effect: {boost: {stat: "lifespan"}, multiplier: 1.05}},
    {id: "hourglass_studies", name: "Hourglass studies", description: "Game speed ×1.05", branch: "annals", cost: 15000000, volumes: 5,
        requires: [{study: "sundial_treatise"}, {resets: "pactCount", count: 3}], effect: {boost: {stat: "gameSpeed"}, multiplier: 1.05}},
    {id: "annals_of_the_unmade", name: "Annals of the unmade", description: "Lifespan ×1.1", branch: "annals", cost: 200000000, volumes: 5,
        requires: [{study: "deathless_genealogies"}, {resets: "unmakeCount", count: 1}], effect: {boost: {stat: "lifespan"}, multiplier: 1.1}},
    {id: "desert_sayings", name: "Desert sayings", description: "Happiness ×1.03", branch: "annals", cost: 4000000, volumes: 5,
        requires: [{trial: "ascetic", tiers: 1}], effect: {boost: {stat: "happiness"}, multiplier: 1.03}},
    {id: "candle_end_almanac", name: "Candle-end almanac", description: "Concentration xp ×1.25", branch: "annals", cost: 6000000, volumes: 5,
        requires: [{trial: "short_candle", tiers: 1}], effect: {boost: {stat: "xp", of: "concentration"}, multiplier: 1.25}},

    // Ledgers: coins and items
    {id: "thrifty_accounts", name: "Thrifty accounts", description: "Upkeep ×0.95", branch: "ledgers", cost: 1900000, volumes: 8,
        requires: [], effect: {boost: {stat: "expense", of: "items"}, multiplier: 0.95}},
    {id: "merchants_eye", name: "Merchant's eye", description: "Common work pay ×1.25", branch: "ledgers", cost: 4300000, volumes: 8,
        requires: [{study: "thrifty_accounts"}], effect: {boost: {stat: "income", of: "Common work"}, multiplier: 1.25}},
    {id: "double_entry", name: "Double entry", description: "Job pay ×1.05", branch: "ledgers", cost: 4300000, volumes: 8,
        requires: [{study: "thrifty_accounts"}], effect: {boost: {stat: "income", of: "jobs"}, multiplier: 1.05}},
    {id: "academy_bursary", name: "Academy bursary", description: "Arcane Association pay ×1.25", branch: "ledgers", cost: 1900000, volumes: 8,
        requires: [{study: "double_entry"}], effect: {boost: {stat: "income", of: "The Arcane Association"}, multiplier: 1.25}},
    {id: "usurers_tables", name: "Usurer's tables", description: "Job pay ×1.1", branch: "ledgers", cost: 5300000, volumes: 6,
        requires: [{study: "double_entry"}, {resets: "rebirthTwoCount", count: 1}], effect: {boost: {stat: "income", of: "jobs"}, multiplier: 1.1}},
    {id: "haggling_primer", name: "Haggling primer", description: "Upkeep ×0.925", branch: "ledgers", cost: 8700000, volumes: 6,
        requires: [{study: "merchants_eye"}, {resets: "rebirthTwoCount", count: 8}], effect: {boost: {stat: "expense", of: "items"}, multiplier: 0.925}},
    {id: "infernal_tithe_rolls", name: "Infernal tithe rolls", description: "Infernal Court pay ×1.25", branch: "ledgers", cost: 6000000, volumes: 5,
        requires: [{study: "usurers_tables"}, {resets: "pactCount", count: 1}], effect: {boost: {stat: "income", of: "The Infernal Court"}, multiplier: 1.25}},
    {id: "hourwardens_payroll", name: "Hourwardens' payroll", description: "Hourwardens pay ×1.25", branch: "ledgers", cost: 250000000, volumes: 5,
        requires: [{study: "infernal_tithe_rolls"}, {resets: "unmakeCount", count: 1}], effect: {boost: {stat: "income", of: "The Hourwardens"}, multiplier: 1.25}},
    {id: "paupers_ledger", name: "The pauper's ledger", description: "Common work xp ×1.25", branch: "ledgers", cost: 3000000, volumes: 5,
        requires: [{trial: "beggars_oath", tiers: 1}], effect: {boost: {stat: "xp", of: "Common work"}, multiplier: 1.25}},

    // Martial treatises: Military and Combat
    {id: "drill_manual", name: "Drill manual", description: "Strength xp ×1.25", branch: "martial", cost: 1000000, volumes: 8,
        requires: [], effect: {boost: {stat: "xp", of: "strength"}, multiplier: 1.25}},
    {id: "siege_lore", name: "Siege lore", description: "Military pay ×1.25", branch: "martial", cost: 1900000, volumes: 8,
        requires: [{study: "drill_manual"}], effect: {boost: {stat: "income", of: "Military"}, multiplier: 1.25}},
    {id: "field_journals", name: "Field journals", description: "Military xp ×1.25", branch: "martial", cost: 5300000, volumes: 8,
        requires: [{study: "drill_manual"}], effect: {boost: {stat: "xp", of: "Military"}, multiplier: 1.25}},
    {id: "on_tactics", name: "On tactics", description: "Battle tactics xp ×1.5", branch: "martial", cost: 7200000, volumes: 8,
        requires: [{study: "field_journals"}], effect: {boost: {stat: "xp", of: "battle_tactics"}, multiplier: 1.5}},
    {id: "knights_codex", name: "Knight's codex", description: "Combat xp ×1.25", branch: "martial", cost: 14000000, volumes: 6,
        requires: [{study: "siege_lore"}, {resets: "rebirthTwoCount", count: 1}], effect: {boost: {stat: "xp", of: "Combat"}, multiplier: 1.25}},
    {id: "war_chronicles", name: "War chronicles", description: "Military pay ×1.5", branch: "martial", cost: 7200000, volumes: 6,
        requires: [{study: "knights_codex"}, {resets: "rebirthTwoCount", count: 10}], effect: {boost: {stat: "income", of: "Military"}, multiplier: 1.5}},
    {id: "legends_of_old", name: "Legends of old", description: "Military xp ×1.5", branch: "martial", cost: 8000000, volumes: 5,
        requires: [{study: "on_tactics"}, {resets: "pactCount", count: 1}], effect: {boost: {stat: "xp", of: "Military"}, multiplier: 1.5}},
    {id: "unending_drill", name: "Unending drill", description: "Combat xp ×1.5", branch: "martial", cost: 150000000, volumes: 5,
        requires: [{study: "war_chronicles"}, {resets: "unmakeCount", count: 1}], effect: {boost: {stat: "xp", of: "Combat"}, multiplier: 1.5}},
    {id: "iron_catechism", name: "Iron catechism", description: "Combat xp ×1.25", branch: "martial", cost: 5000000, volumes: 5,
        requires: [{trial: "iron_will", tiers: 1}], effect: {boost: {stat: "xp", of: "Combat"}, multiplier: 1.25}},

    // Grimoires: Magic, Dark magic and the Infernal arts
    {id: "novices_primer", name: "Novice's primer", description: "Fundamentals xp ×1.25", branch: "grimoires", cost: 400000, volumes: 8,
        requires: [], effect: {boost: {stat: "xp", of: "Fundamentals"}, multiplier: 1.25}},
    {id: "mana_diagrams", name: "Mana diagrams", description: "Magic xp ×1.25", branch: "grimoires", cost: 800000, volumes: 8,
        requires: [{study: "novices_primer"}], effect: {boost: {stat: "xp", of: "Magic"}, multiplier: 1.25}},
    {id: "arcane_syllabus", name: "Arcane syllabus", description: "Arcane Association xp ×1.25", branch: "grimoires", cost: 2900000, volumes: 8,
        requires: [{study: "mana_diagrams"}], effect: {boost: {stat: "xp", of: "The Arcane Association"}, multiplier: 1.25}},
    {id: "margin_heresies", name: "Margin heresies", description: "Dark magic xp ×1.125", branch: "grimoires", cost: 2900000, volumes: 6,
        requires: [{study: "mana_diagrams"}, {resets: "rebirthTwoCount", count: 1}], effect: {boost: {stat: "xp", of: "Dark magic"}, multiplier: 1.125}},
    {id: "black_annotations", name: "Black annotations", description: "Evil gain ×1.1", branch: "grimoires", cost: 6300000, volumes: 6, extraCost: {currency: "evil", amount: 50},
        requires: [{study: "margin_heresies"}, {resets: "rebirthTwoCount", count: 5}], effect: {boost: {stat: "evilGain"}, multiplier: 1.1}},
    {id: "soul_cartography", name: "Soul cartography", description: "Soul gain ×1.1", branch: "grimoires", cost: 6000000, volumes: 5, extraCost: {currency: "souls", amount: 5},
        requires: [{study: "black_annotations"}, {resets: "pactCount", count: 1}], effect: {boost: {stat: "soulGain"}, multiplier: 1.1}},
    {id: "infernal_glossary", name: "Infernal glossary", description: "Infernal arts xp ×1.25", branch: "grimoires", cost: 10000000, volumes: 5,
        requires: [{study: "margin_heresies"}, {resets: "pactCount", count: 2}], effect: {boost: {stat: "xp", of: "Infernal arts"}, multiplier: 1.25}},
    {id: "book_of_echoes", name: "Book of echoes", description: "Echo gain ×1.1", branch: "grimoires", cost: 300000000, volumes: 5, extraCost: {currency: "echoes", amount: 5},
        requires: [{study: "soul_cartography"}, {resets: "unmakeCount", count: 1}], effect: {boost: {stat: "echoGain"}, multiplier: 1.1}},
    {id: "hedge_school_slate", name: "Hedge-school slate", description: "Productivity xp ×1.25", branch: "grimoires", cost: 3000000, volumes: 5,
        requires: [{trial: "the_unlettered", tiers: 1}], effect: {boost: {stat: "xp", of: "productivity"}, multiplier: 1.25}},
    {id: "blind_commentary", name: "The blind commentary", description: "Max level bonus ×1.01", branch: "grimoires", cost: 8000000, volumes: 5,
        requires: [{trial: "blind_eye", tiers: 1}], effect: {boost: {stat: "maxLevelBonus"}, multiplier: 1.01}},
    {id: "hollow_hymnal", name: "The hollow hymnal", description: "Evil gain ×1.03", branch: "grimoires", cost: 6000000, volumes: 5,
        requires: [{trial: "hollow_heart", tiers: 1}], effect: {boost: {stat: "evilGain"}, multiplier: 1.03}},
    {id: "penitents_roll", name: "Penitent's roll", description: "Soul gain ×1.03", branch: "grimoires", cost: 12000000, volumes: 5,
        requires: [{trial: "penance", tiers: 1}], effect: {boost: {stat: "soulGain"}, multiplier: 1.03}},

    // Scribe's notes: the Scriptorium itself, and quality of life. The
    // scribes and the routes are features (scriptorium.ts, engine.ts).
    {id: "margin_notes", name: "Margin notes", description: "Insight ×1.25", branch: "notes", cost: 100000, volumes: 8,
        requires: [], effect: {boost: {stat: "insightGain"}, multiplier: 1.25}},
    {id: "remember_the_route", name: "Remember the route", description: "Auto-promote climbs your last life's ladder", branch: "notes", cost: 1400000,
        requires: [{study: "margin_notes"}], effect: {feature: true}},
    {id: "second_scribe", name: "Second scribe", description: "A second scribe", branch: "notes", cost: 2400000,
        requires: [{study: "margin_notes"}, {resets: "rebirthTwoCount", count: 1}], effect: {feature: true}},
    {id: "a_steady_hand", name: "A steady hand", description: "Auto-learn trains the skill that levels soonest", branch: "notes", cost: 3400000,
        requires: [{study: "remember_the_route"}, {resets: "rebirthTwoCount", count: 3}], effect: {feature: true}},
    {id: "fair_copies", name: "Fair copies", description: "Insight ×1.5", branch: "notes", cost: 9600000, volumes: 6, extraCost: {currency: "evil", amount: 25},
        requires: [{study: "second_scribe"}, {resets: "rebirthTwoCount", count: 10}], effect: {boost: {stat: "insightGain"}, multiplier: 1.5}},
    {id: "infernal_inks", name: "Infernal inks", description: "Insight ×1.5", branch: "notes", cost: 300000, volumes: 5,
        requires: [{study: "second_scribe"}, {resets: "pactCount", count: 1}], effect: {boost: {stat: "insightGain"}, multiplier: 1.5}},
    {id: "third_scribe", name: "Third scribe", description: "A third scribe", branch: "notes", cost: 20000000,
        requires: [{study: "second_scribe"}, {resets: "pactCount", count: 1}], effect: {feature: true}},
    {id: "bound_folios", name: "Bound folios", description: "Insight ×2", branch: "notes", cost: 250000000, volumes: 5,
        requires: [{study: "fair_copies"}, {resets: "unmakeCount", count: 1}], effect: {boost: {stat: "insightGain"}, multiplier: 2}},
    {id: "vow_keeper", name: "Vow keeper", description: "Touch the eye under your last vow from the Touch the eye card", branch: "notes", cost: 3000000,
        requires: [{study: "margin_notes"}, {tiersKept: 1}], effect: {feature: true}},
] as const satisfies readonly StudyDefinition[]
export const studies: readonly StudyDefinition[] = studyList

// Achievements: cosmetic marks of what the player has done, each earned once
// and kept for good, through every reset (engine.ts, awardAchievements).
// They give no bonus. Their conditions name no soul or echo amounts, so the
// prestige layers can be rebalanced without touching them. Each layer's
// are shown once the layer is glimpsed (shownAfter, an unlock id).
const achievementList = [
    // A life
    {id: "the_eye_opens", name: "The eye opens", hint: "Touch the eye",
        flavour: "It was watching all along.", condition: {resets: "rebirthOneCount"}},
    {id: "centenarian", name: "Centenarian", hint: "Live to 100",
        flavour: "The bells rang for someone else.", condition: {age: 100}},
    {id: "living_legend", name: "Living legend", hint: "Rise to Legendary knight",
        flavour: "The songs get your name mostly right.", condition: {reached: "legendary_knight"}},
    {id: "the_chair", name: "The chair", hint: "Rise to Chairman",
        flavour: "Minutes were taken. Nobody read them.", condition: {reached: "chairman"}},
    {id: "palatial", name: "Palatial", hint: "Live in a Grand palace",
        flavour: "Somewhere in it is a room you have never seen.", condition: {living: "grand_palace"}},

    // Embrace evil
    {id: "embraced", name: "Embraced", hint: "Embrace evil", shownAfter: "dark_glimpse",
        flavour: "The amulet smiles back.", condition: {resets: "rebirthTwoCount"}},
    {id: "some_things_stay", name: "Some things stay", hint: "Bind a category with a Tithe", shownAfter: "dark_glimpse",
        flavour: "Forgetting is optional, for a price.", condition: {bound: "category"}},
    {id: "tithed_in_full", name: "Tithed in full", hint: "Own every Tithe at once", shownAfter: "dark_glimpse",
        flavour: "The collection plate has never been so warm.", condition: {allOffers: "tithes"}},

    // The Pact
    {id: "signed", name: "Signed", hint: "Sign the Pact", shownAfter: "infernal_glimpse",
        flavour: "The ink was not ink.", condition: {resets: "pactCount"}},
    {id: "from_the_bottom", name: "From the bottom", hint: "Rise to Duke of the Pit", shownAfter: "infernal_glimpse",
        flavour: "The view is excellent.", condition: {reached: "duke_of_the_pit"}},
    {id: "hearth_and_brimstone", name: "Hearth and brimstone", hint: "Live in Brimstone keep", shownAfter: "infernal_glimpse",
        flavour: "Heating is included.", condition: {living: "brimstone_keep"}},
    {id: "the_fine_print", name: "The fine print", hint: "Own every Contract at once", shownAfter: "infernal_glimpse",
        flavour: "You read all of it. Nobody does.", condition: {allOffers: "contracts"}},

    // Unmake Time
    {id: "unmade", name: "Unmade", hint: "Unmake time", shownAfter: "hourwardens_glimpse",
        flavour: "It happened, and then it hadn't.", condition: {resets: "unmakeCount"}},
    {id: "brimming", name: "Brimming", hint: "Fill a Vessel to its limit", shownAfter: "hourwardens_glimpse",
        flavour: "Not one more drop.", condition: {fullVessel: true}},
    {id: "a_kept_promise", name: "A kept promise", hint: "Bind a Contract to survive Unmake Time", shownAfter: "hourwardens_glimpse",
        flavour: "Some deals outlast the hours.", condition: {bound: "contract"}},
    {id: "every_clock_asks", name: "Every clock asks", hint: "Rise to Keeper of Hours", shownAfter: "hourwardens_glimpse",
        flavour: "Midnight now checks with you first.", condition: {reached: "keeper_of_hours"}},
    {id: "top_of_the_hour", name: "Top of the hour", hint: "Live in Hourglass spire", shownAfter: "hourwardens_glimpse",
        flavour: "The sand falls upward on Sundays.", condition: {living: "hourglass_spire"}},
    {id: "room_for_everything", name: "Room for everything", hint: "Own every Vessel offer at once", shownAfter: "hourwardens_glimpse",
        flavour: "Everything you have ever been, kept.", condition: {allOffers: "vessels"}},
] as const satisfies readonly AchievementDefinition[]
export const achievements: readonly AchievementDefinition[] = achievementList

// Trials of the Eye (trials.ts): lives lived under a vow for a boon that is
// kept for good. Each Trial has up to three tiers, each opening a prestige
// layer after the last, with a harder goal and a bigger boon.
//
// Tier I opens through the Embrace evil cycles and the Pacts; each later
// tier on the next layer up. Tuned with the bot (GAME-140): it keeps each
// tier within two lives of its opening, and boons stack across tiers to
// little, so the 1st Pact and Unmake Time move by less than a tenth.
const embraced = (count: number) => ({resets: "rebirthTwoCount", count}) as const
const firstPact = {resets: "pactCount", count: 1} as const
const thirdPact = {resets: "pactCount", count: 3} as const
const firstUnmake = {resets: "unmakeCount", count: 1} as const
const firstApotheosis = {resets: "apotheosisCount", count: 1} as const

const trialList = [
    {id: "beggars_oath", name: "Beggar's oath", vow: "Common work only",
        restriction: {forsworn: ["Military", "The Arcane Association", "The Infernal Court", "The Hourwardens"]},
        tiers: [
            {goal: [{task: "merchant", level: 50}], boon: {boosts: [{stat: "income", of: "Common work"}], multiplier: 2}, boonText: "Common work pay ×2", opensAt: embraced(1)},
            {goal: [{task: "merchant", level: 150}], boon: {boosts: [{stat: "income", of: "Common work"}], multiplier: 3}, boonText: "Common work pay ×3 more", opensAt: firstPact},
            {goal: [{task: "merchant", level: 400}], boon: {boosts: [{stat: "income", of: "Common work"}], multiplier: 5}, boonText: "Common work pay ×5 more", opensAt: firstUnmake},
        ]},
    // Without Concentration there is no Battle tactics, so no Veteran
    // footman: the Military line stops at Footman
    {id: "the_unlettered", name: "The unlettered", vow: "Fundamentals skills forsworn",
        restriction: {forsworn: ["Fundamentals"]},
        tiers: [
            {goal: [{task: "footman", level: 30}], boon: {effectOf: ["concentration", "productivity"], multiplier: 1.05}, boonText: "Concentration and Productivity effect +5%", opensAt: embraced(1)},
            {goal: [{task: "footman", level: 200}], boon: {effectOf: ["concentration", "productivity"], multiplier: 1.05}, boonText: "Concentration and Productivity effect +5% more", opensAt: firstPact},
            {goal: [{task: "footman", level: 500}], boon: {effectOf: ["concentration", "productivity"], multiplier: 1.1}, boonText: "Concentration and Productivity effect +10% more", opensAt: firstUnmake},
        ]},
    {id: "ascetic", name: "Ascetic", vow: "Homeless, with no Misc items",
        restriction: {forsworn: ["Properties", "Misc"]},
        tiers: [
            {goal: [{task: "meditation", level: 75}], boon: {boosts: [{stat: "happiness"}], multiplier: 1.1}, boonText: "Happiness ×1.1", opensAt: embraced(3)},
            {goal: [{task: "meditation", level: 250}], boon: {boosts: [{stat: "happiness"}], multiplier: 1.1}, boonText: "Happiness ×1.1 more", opensAt: firstPact},
            {goal: [{task: "meditation", level: 600}], boon: {boosts: [{stat: "happiness"}], multiplier: 1.15}, boonText: "Happiness ×1.15 more", opensAt: firstUnmake},
        ]},
    // Holy and Legendary knight need Mana control, a Magic skill, so the
    // line stops at Elite knight. Elite knight needs Strength 300, out of
    // reach so soon after the 1st Pact, so Tier II waits for the 3rd.
    {id: "iron_will", name: "Iron will", vow: "Magic skills forsworn",
        restriction: {forsworn: ["Magic"]},
        tiers: [
            {goal: [{task: "elite_knight", level: 1}], boon: {boosts: [{stat: "income", of: "Military"}, {stat: "xp", of: "Military"}], multiplier: 1.25}, boonText: "Military pay and xp ×1.25", opensAt: embraced(5)},
            {goal: [{task: "elite_knight", level: 50}], boon: {boosts: [{stat: "income", of: "Military"}, {stat: "xp", of: "Military"}], multiplier: 1.5}, boonText: "Military pay and xp ×1.5 more", opensAt: thirdPact},
            {goal: [{task: "elite_knight", level: 250}], boon: {boosts: [{stat: "income", of: "Military"}, {stat: "xp", of: "Military"}], multiplier: 2}, boonText: "Military pay and xp ×2 more", opensAt: firstUnmake},
        ]},
    {id: "short_candle", name: "Short candle", vow: "Your lifespan is fixed at 50",
        restriction: {lifespan: 50},
        tiers: [
            {goal: [{reached: "apprentice_mage"}], boon: {boosts: [{stat: "xp", of: "all"}], multiplier: 1.5, beforeAge: 25}, boonText: "Xp in the first 25 years ×1.5", opensAt: embraced(8)},
            {goal: [{reached: "mage"}], boon: {boosts: [{stat: "xp", of: "all"}], multiplier: 1.25, beforeAge: 25}, boonText: "Xp in the first 25 years ×1.25 more", opensAt: firstPact},
            {goal: [{reached: "wizard"}], boon: {boosts: [{stat: "xp", of: "all"}], multiplier: 1.25, beforeAge: 25}, boonText: "Xp in the first 25 years ×1.25 more", opensAt: firstUnmake},
        ]},
    {id: "blind_eye", name: "Blind eye", vow: "No max-level bonus",
        restriction: {noMaxLevelBonus: true},
        tiers: [
            {goal: [{age: 75}], boon: {boosts: [{stat: "maxLevelBonus"}], multiplier: 1.02}, boonText: "Max-level bonus +2%", opensAt: embraced(12)},
            {goal: [{age: 85}], boon: {boosts: [{stat: "maxLevelBonus"}], multiplier: 1.03}, boonText: "Max-level bonus +3% more", opensAt: firstPact},
            {goal: [{age: 300}], boon: {boosts: [{stat: "maxLevelBonus"}], multiplier: 1.05}, boonText: "Max-level bonus +5% more", opensAt: firstUnmake},
        ]},
    {id: "hollow_heart", name: "Hollow heart", vow: "Dark magic forsworn",
        restriction: {forsworn: ["Dark magic"]},
        tiers: [
            {goal: [{age: 70}], boon: {boosts: [{stat: "evilGain"}], multiplier: 1.05}, boonText: "Evil gain ×1.05", opensAt: firstPact},
            {goal: [{age: 250}], boon: {boosts: [{stat: "evilGain"}], multiplier: 1.1}, boonText: "Evil gain ×1.1 more", opensAt: firstUnmake},
            {goal: [{age: 500}], boon: {boosts: [{stat: "evilGain"}], multiplier: 1.15}, boonText: "Evil gain ×1.15 more", opensAt: firstApotheosis},
        ]},
    // The souls passive only counts when evil is embraced, which a Trial life
    // never does, so Penance gives up what souls do within a life instead
    {id: "penance", name: "Penance", vow: "Infernal arts forsworn, and souls don't multiply evil gain",
        restriction: {forsworn: ["Infernal arts"], noSoulsPassive: true},
        tiers: [
            {goal: [{task: "strength", level: 100}], boon: {boosts: [{stat: "soulGain"}], multiplier: 1.05}, boonText: "Soul gain ×1.05", opensAt: thirdPact},
            {goal: [{task: "strength", level: 300}], boon: {boosts: [{stat: "soulGain"}], multiplier: 1.1}, boonText: "Soul gain ×1.1 more", opensAt: firstUnmake},
            {goal: [{task: "strength", level: 700}], boon: {boosts: [{stat: "soulGain"}], multiplier: 1.15}, boonText: "Soul gain ×1.15 more", opensAt: firstApotheosis},
        ]},
] as const satisfies readonly TrialDefinition[]
export const trials: readonly TrialDefinition[] = trialList

// What a new life starts with (ids)
export const startingItems: {readonly job: JobId, readonly skill: SkillId, readonly property: PropertyId} = {job: "beggar", skill: "concentration", property: "homeless"}

// Id <-> display name for every job, skill, item and unlock. Prototype-free
// so lookups of untrusted keys (e.g. from a save) can't hit Object methods.
export const namesById: Record<string, string> = Object.create(null)
export const idsByName: Record<string, string> = Object.create(null)
for (const definition of [...jobs, ...skills, ...items, ...unlocks]) {
    namesById[definition.id] = definition.name
    idsByName[definition.name] = definition.id
}

export const jobBaseData = definitionsByName(jobs)
export const jobCategories = namesByCategory(jobs)

export const skillBaseData = definitionsByName(skills)
export const skillCategories = namesByCategory(skills)

export const itemBaseData = definitionsByName(items)
export const itemCategories = namesByCategory(items)

// Category -> its colour, as a design token (css/tokens.css, css/dark.css)
export const headerRowColors: Record<Category, string> = {
    "Common work": "var(--pk-cat-common-work)",
    "Military": "var(--pk-cat-military)",
    "The Arcane Association": "var(--pk-cat-arcane)",
    "The Infernal Court": "var(--pk-cat-infernal-court)",
    "The Hourwardens": "var(--pk-cat-hourwardens)",
    "Fundamentals": "var(--pk-cat-fundamentals)",
    "Combat": "var(--pk-cat-combat)",
    "Magic": "var(--pk-cat-magic)",
    "Dark magic": "var(--pk-cat-dark-magic)",
    "Infernal arts": "var(--pk-cat-infernal-arts)",
    "Properties": "var(--pk-cat-properties)",
    "Misc": "var(--pk-cat-misc)",
}

// Entity name -> tooltip text
export const tooltips: Record<string, string> = {}
for (const definition of [...jobs, ...skills, ...items]) {
    tooltips[definition.name] = definition.tooltip
}

// Ids and names that exist in the data above
export type JobId = (typeof jobList)[number]["id"]
export type SkillId = (typeof skillList)[number]["id"]
export type TaskId = JobId | SkillId
export type PropertyId = Extract<(typeof itemList)[number], {category: "Properties"}>["id"]
export type Category = (typeof jobList | typeof skillList | typeof itemList)[number]["category"]
export type BoostTarget = "all" | "jobs" | "skills" | "items" | Category | TaskId

// Checks that every id the data refers to exists. A typo fails here with
// "Type '"the_typo"' does not satisfy the constraint ...".
type Expect<Actual extends Allowed, Allowed> = [Actual, Allowed]
type AllDefinitions = typeof jobList | typeof skillList | typeof itemList | typeof unlockList
type RequiredTask = Extract<AllDefinitions[number]["requires"][number], {task: string}>["task"]
type BoostedTarget = Extract<Extract<(typeof skillList | typeof itemList)[number], {boosts: unknown}>["boosts"][number], {of: string}>["of"]
type UnlockedCategory = Extract<(typeof unlockList)[number], {category: string}>["category"] | Extract<(typeof unlockList)[number], {reveals: unknown}>["reveals"][number]
export type _RequiredTasksExist = Expect<RequiredTask, TaskId>
export type _BoostTargetsExist = Expect<BoostedTarget, BoostTarget>
export type _UnlockedCategoriesExist = Expect<UnlockedCategory, Category>
type OfferTarget = Extract<Extract<(typeof offerList)[number]["effect"], {boost: unknown}>["boost"], {of: string}>["of"]
export type _OfferTargetsExist = Expect<OfferTarget, BoostTarget>
type AchievementCondition = (typeof achievementList)[number]["condition"]
type AchievementJob = Extract<AchievementCondition, {reached: string}>["reached"]
type AchievementProperty = Extract<AchievementCondition, {living: string}>["living"]
type AchievementUnlock = Extract<(typeof achievementList)[number], {shownAfter: string}>["shownAfter"]
export type _AchievementJobsExist = Expect<AchievementJob, JobId>
export type _AchievementPropertiesExist = Expect<AchievementProperty, PropertyId>
export type _AchievementUnlocksExist = Expect<AchievementUnlock, (typeof unlockList)[number]["id"]>
type StudyTarget = Extract<Extract<(typeof studyList)[number]["effect"], {boost: unknown}>["boost"], {of: string}>["of"]
export type _StudyTargetsExist = Expect<StudyTarget, BoostTarget>
type StudyTrial = Extract<(typeof studyList)[number]["requires"][number], {trial: string}>["trial"]
export type _StudyTrialsExist = Expect<StudyTrial, (typeof trialList)[number]["id"]>
type TrialList = (typeof trialList)[number]
type TrialGoalOf = TrialList["tiers"][number]["goal"][number]
type TrialBoonOf = TrialList["tiers"][number]["boon"]
export type _TrialGoalTasksExist = Expect<Extract<TrialGoalOf, {task: string}>["task"], TaskId>
export type _TrialGoalJobsExist = Expect<Extract<TrialGoalOf, {reached: string}>["reached"], JobId>
export type _TrialBoonSkillsExist = Expect<Extract<TrialBoonOf, {effectOf: unknown}>["effectOf"][number], SkillId>
type TrialBoostTarget = Extract<Extract<TrialBoonOf, {boosts: unknown}>["boosts"][number], {of: string}>["of"]
export type _TrialBoostTargetsExist = Expect<TrialBoostTarget, BoostTarget>
export type _TrialForswornExist = Expect<Extract<TrialList["restriction"], {forsworn: unknown}>["forsworn"][number], Category | TaskId | (typeof itemList)[number]["id"]>

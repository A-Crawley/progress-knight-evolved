// How numbers and coins are written on the page.

const units = ["", "k", "M", "B", "T", "q", "Q", "Sx", "Sp", "Oc"]

export function format(number: number | string): number | string {
    number = Number(number)
    if (!isFinite(number)) return String(number)

    const sign = number < 0 ? "-" : ""
    const abs = Math.abs(number)

    // what tier? (determines SI symbol) - computed without log10 to avoid float error at exact powers of 1000
    let tier = 0
    while (abs >= Math.pow(1000, tier + 1)) tier++

    // below 1000 (including 0, fractions and small negatives) no suffix is needed
    if (tier == 0) return number

    // beyond the last named suffix fall back to scientific notation
    if (tier >= units.length) return sign + abs.toExponential(2)

    let scaled = abs / Math.pow(1000, tier)
    // avoid displaying e.g. "1000.0k" when rounding pushes into the next tier
    if (scaled.toFixed(1) == "1000.0" && tier + 1 < units.length) {
        tier++
        scaled = abs / Math.pow(1000, tier)
    }

    return sign + scaled.toFixed(1) + units[tier]
}

// A multiplier such as a max level's xp bonus: one decimal below ×1,000,
// the short format from there up
export function formatMultiplier(multiplier: number): string {
    return "×" + (multiplier < 1000 ? multiplier.toFixed(1) : format(multiplier))
}

// Coin tier -> its colour, as a design token (css/tokens.css, css/dark.css)
const coinColors = {
    "p": "var(--pk-coin-p)",
    "g": "var(--pk-coin-g)",
    "s": "var(--pk-coin-s)",
    "c": "var(--pk-coin-c)",
}

// One of the four parts of an amount of coins: platinum, gold, silver and
// copper, 100 of each per next. An empty part has no text. When an amount has
// no copper the copper part has no colour either (the colour shown before is
// kept).
export interface CoinPart {
    text: string
    color?: string
}

export function formatCoins(coins: number): CoinPart[] {
    const tiers = ["p", "g", "s"] as const
    const parts: CoinPart[] = []
    let leftOver = coins
    let i = 0
    for (const tier of tiers) {
        const x = Math.floor(leftOver / Math.pow(10, (tiers.length - i) * 2))
        leftOver = Math.floor(leftOver - x * Math.pow(10, (tiers.length - i) * 2))
        const text = format(String(x)) + tier + " "
        parts.push({text: x > 0 ? text : "", color: coinColors[tier]})
        i += 1
    }
    if (leftOver == 0 && coins > 0) {
        parts.push({text: ""})
        return parts
    }
    const copperText = String(Math.floor(leftOver)) + "c"
    parts.push({text: copperText, color: coinColors["c"]})
    return parts
}

// "x1.86 Military pay" -> "×1.86" and "military pay", so the number leads
export function splitEffect(description: string): {multiplier: string, what: string} {
    const [multiplier, ...rest] = description.split(" ")
    return {multiplier: multiplier.replace(/^x/, "×"), what: rest.join(" ").toLowerCase()}
}

// "just now", "5 seconds ago", "1 minute ago"
export function describeAge(seconds: number): string {
    const plural = (count: number, unit: string) => count + " " + unit + (count == 1 ? "" : "s") + " ago"
    if (seconds < 5) return "just now"
    if (seconds < 60) return plural(seconds, "second")
    if (seconds < 3600) return plural(Math.floor(seconds / 60), "minute")
    return plural(Math.floor(seconds / 3600), "hour")
}

// A length of real time, to the minute past an hour and to the second
// under one: "2h 05m", "12m 30s", "45s"
export function formatDuration(seconds: number): string {
    const total = Math.max(0, Math.ceil(seconds))
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor(total % 3600 / 60)
    const rest = total % 60
    const pad = (n: number) => String(n).padStart(2, "0")
    if (hours > 0) return hours + "h " + pad(minutes) + "m"
    if (minutes > 0) return minutes + "m " + pad(rest) + "s"
    return rest + "s"
}

// Number and coin formatting used throughout the UI.

import { test } from "vitest"
import assert from "node:assert/strict"
import { format, formatCoins, formatDuration, formatMultiplier } from "../src/ui/format.ts"

test("numbers below 1000 are shown as-is", async () => {
    assert.equal(format(0), 0)
    assert.equal(format(5), 5)
    assert.equal(format(999), 999)
    assert.equal(format(0.5), 0.5)
})

test("multipliers keep one decimal below a thousand, then use suffixes", async () => {
    assert.equal(formatMultiplier(3), "×3.0")
    assert.equal(formatMultiplier(42.25), "×42.3")
    assert.equal(formatMultiplier(326.33349), "×326.3")
    assert.equal(formatMultiplier(2500), "×2.5k")
})

test("larger numbers use suffixes with one decimal place", async () => {
    assert.equal(format(1000), "1.0k")
    assert.equal(format(1500), "1.5k")
    assert.equal(format(999949), "999.9k")
    assert.equal(format(2.5e6), "2.5M")
    assert.equal(format(1e27), "1.0Oc")
})

test("rounding up never shows 1000 of a suffix", async () => {
    assert.equal(format(999950), "1.0M")
})

test("negative numbers and numeric strings are formatted too", async () => {
    assert.equal(format(-2500), "-2.5k")
    assert.equal(format("12345"), "12.3k")
})

test("numbers beyond the last suffix use scientific notation", async () => {
    assert.equal(format(1e30), "1.00e+30")
    assert.equal(format(2.5e40), "2.50e+40")
    assert.equal(format(Infinity), "Infinity")
})

function coinText(coins) {
    return formatCoins(coins).map(part => part.text).join("").trim()
}

test("coins are split into platinum, gold, silver and copper (100 of each per next)", async () => {
    assert.equal(coinText(123456789), "123p 45g 67s 89c")
    assert.equal(coinText(5), "5c")
    assert.equal(coinText(0), "0c")
})

test("empty coin tiers are hidden", async () => {
    assert.equal(coinText(100), "1s")
    assert.equal(coinText(1000001), "1p 1c")
})

test("very large platinum amounts are abbreviated", async () => {
    assert.equal(coinText(5e12), "5.0Mp")
})

test("each coin part has its colour; copper has none when there is no copper", async () => {
    assert.deepEqual(formatCoins(123456789).map(part => part.color), ["var(--pk-coin-p)", "var(--pk-coin-g)", "var(--pk-coin-s)", "var(--pk-coin-c)"])
    assert.equal(formatCoins(100)[3].color, undefined)
    assert.equal(formatCoins(0)[3].color, "var(--pk-coin-c)")
})

test("formatDuration shows hours and minutes, or minutes and seconds", () => {
    assert.equal(formatDuration(45), "45s")
    assert.equal(formatDuration(44.2), "45s", "rounded up, so it never reads 0s too soon")
    assert.equal(formatDuration(12 * 60 + 30), "12m 30s")
    assert.equal(formatDuration(2 * 3600 + 5 * 60 + 59), "2h 05m")
    assert.equal(formatDuration(-3), "0s")
})

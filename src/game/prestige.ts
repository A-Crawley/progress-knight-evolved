// The prestige shops: Tithes, Contracts, Vessels and Laws. Each sells one-off
// offers. Tithes and Contracts are paid in their own layer's currency (evil,
// souls); Vessels and Laws in the currency one layer down (souls, echoes),
// so earlier currencies keep being spent (plan decision P3). An offer is
// shown once it opens, either after enough of the shop's own resets or once
// enough of the currency it's paid in has been held (some also wait for
// another offer of their shop). Vessels and Laws are paid in a currency held
// before they can be used, so there the most held only counts from the
// shop's first reset.
// Resets and the most held only ever go up, so an open offer stays open
// while what it waits for is owned, and an owned offer always counts as open.
// A shop's offers are lost when the layer above it resets (engine.ts).
//
// Only reads data.ts and state.ts, so rules.ts can use it for offer boosts.

import { prestigeOffers } from "./data.ts"
import { gameData } from "./state.ts"
import type { Currency } from "./state.ts"
import type { OfferDefinition, PrestigeShop, GlobalStat } from "./types.ts"

// The offer that makes shop auto-purchase available (engine.ts): the
// Contract Steward's ledger
export const AUTO_PURCHASE_OFFER = "stewards_ledger"

// Most offers a shop has. It starts with one and grows to this.
export const MAX_SHOP_OFFERS = 10

type ResetCount = "rebirthTwoCount" | "pactCount" | "unmakeCount" | "apotheosisCount"

// What each shop is paid in (and opens on by the most held), the reset its
// offers count (the reset of the shop's own layer), and whether it is paid in
// the currency of the layer below
export const shops: Record<PrestigeShop, {readonly currency: Currency, readonly resets: ResetCount, readonly paidBelow: boolean}> = {
    tithes: {currency: "evil", resets: "rebirthTwoCount", paidBelow: false},
    contracts: {currency: "souls", resets: "pactCount", paidBelow: false},
    vessels: {currency: "souls", resets: "unmakeCount", paidBelow: true},
    laws: {currency: "echoes", resets: "apotheosisCount", paidBelow: true},
}

// Throws unless the offers fit the shops: known shops, unique ids, a cost
// and opening that are whole and not negative, and at most
// MAX_SHOP_OFFERS a shop
export function checkOffers(offers: readonly OfferDefinition[]): void {
    const ids = new Set<string>()
    for (const offer of offers) {
        if (ids.has(offer.id)) throw new Error("Offer " + offer.id + " is defined twice")
        ids.add(offer.id)
        if (!(offer.layer in shops)) throw new Error("Offer " + offer.id + " is in unknown shop " + offer.layer)
        if (!isAmount(offer.cost)) throw new Error("Offer " + offer.id + " has an invalid cost")
        const opening = offer.opensAt.resets ?? offer.opensAt.held
        if (!isAmount(opening)) throw new Error("Offer " + offer.id + " has an invalid opening")
    }
    for (const offer of offers) {
        const after = offer.opensAt.after
        if (after !== undefined && offers.find(other => other.id == after)?.layer != offer.layer) {
            throw new Error("Offer " + offer.id + " opens after " + after + ", which isn't in its shop")
        }
    }
    for (const shop in shops) {
        if (offers.filter(offer => offer.layer == shop).length > MAX_SHOP_OFFERS) {
            throw new Error("The " + shop + " shop has more than " + MAX_SHOP_OFFERS + " offers")
        }
    }
}

function isAmount(value: unknown): boolean {
    return typeof value === "number" && isFinite(value) && value >= 0
}

checkOffers(prestigeOffers)

const offersById: Record<string, OfferDefinition> = Object.create(null)
for (const offer of prestigeOffers) offersById[offer.id] = offer

// undefined for an id no offer has (e.g. from an old save)
export function getOffer(id: string): OfferDefinition | undefined {
    return offersById[id]
}

// A shop's offers, open or not, in the order they open
export function getShopOffers(shop: PrestigeShop): OfferDefinition[] {
    return prestigeOffers.filter(offer => offer.layer == shop)
}

export function isOfferOpen(offer: OfferDefinition): boolean {
    const shop = shops[offer.layer]
    if (ownsOffer(offer.id)) return true
    if (offer.opensAt.resets !== undefined) return gameData[shop.resets] >= offer.opensAt.resets
    if (shop.paidBelow && gameData[shop.resets] < 1) return false
    if (offer.opensAt.after !== undefined && !ownsOffer(offer.opensAt.after)) return false
    return gameData.mostHeld[shop.currency] >= offer.opensAt.held
}

// The offers a shop shows
export function getOpenOffers(shop: PrestigeShop): OfferDefinition[] {
    return getShopOffers(shop).filter(isOfferOpen)
}

export function ownsOffer(id: string): boolean {
    return gameData.ownedOffers.has(id)
}

export function canBuyOffer(id: string): boolean {
    const offer = getOffer(id)
    if (!offer || ownsOffer(id) || !isOfferOpen(offer)) return false
    return gameData[shops[offer.layer].currency] >= offer.cost
}

// Pays for an offer and owns it. Returns whether it was bought.
export function buyOffer(id: string): boolean {
    if (!canBuyOffer(id)) return false
    const offer = getOffer(id) as OfferDefinition
    gameData[shops[offer.layer].currency] -= offer.cost
    gameData.ownedOffers.add(id)
    return true
}

// Loses every offer owned from a shop (its layer's reset is above it)
export function clearShop(shop: PrestigeShop): void {
    for (const id of gameData.ownedOffers) {
        if (getOffer(id)?.layer == shop) gameData.ownedOffers.delete(id)
    }
}

// The offers that boost stats, in definition order
export const boostingOffers = prestigeOffers.filter(offer => offer.effect.boost)

// An offer's boost multiplier while it is owned, and 1 otherwise
export function getOfferEffect(offer: OfferDefinition): () => number {
    return () => ownsOffer(offer.id) ? offer.effect.multiplier as number : 1
}

// The product of every owned offer's boost to a global stat
export function getOfferStatMultiplier(stat: GlobalStat): number {
    let multiplier = 1
    for (const offer of boostingOffers) {
        if (offer.effect.boost?.stat == stat) multiplier *= getOfferEffect(offer)()
    }
    return multiplier
}

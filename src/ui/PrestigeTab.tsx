// The Prestige tab: the prestige shops, each a section once its first offer
// opens. The Tithes and Contracts have offers so far (data.ts).

import type { CSSProperties } from "react"
import { canBuyOffer, getOffer, getOpenOffers, getShopOffers, isOfferOpen, ownsOffer, shops } from "../game/prestige.ts"
import { bindableCategories, getBindingCount, getBoundCategories } from "../game/engine.ts"
import { gameData } from "../game/state.ts"
import type { Currency } from "../game/state.ts"
import type { OfferDefinition, PrestigeShop } from "../game/types.ts"
import { buyOffer, setBoundCategories } from "./actions.ts"
import { headerRowColors } from "../game/data.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { isCategoryHidden, isCategoryUnseen } from "./RequiredRow.tsx"

// What each shop says about itself, and what its reset is called
const shopInfo: Record<PrestigeShop, {title: string, note: string, reset: string}> = {
    tithes: {title: "Tithes", note: "Paid in evil. Kept until you sign the pact.", reset: "Embrace evil"},
    contracts: {title: "Contracts", note: "Paid in souls. Kept until you unmake time.", reset: "pact"},
    vessels: {title: "Vessels", note: "Paid in souls. Kept until apotheosis.", reset: "Unmake Time"},
    laws: {title: "Laws", note: "Paid in echoes. Kept for good.", reset: "apotheosis"},
}

// The colour each currency is shown in (css/tokens.css). Echoes and divinity
// get their own colours with their layers; until then the accent.
const currencyColours: Record<Currency, string> = {
    evil: "var(--pk-stat-evil)",
    souls: "var(--pk-stat-soul)",
    echoes: "var(--pk-accent)",
    divinity: "var(--pk-accent)",
}

// Unopened offers shown with what opens them; the rest are left to find
const GLIMPSED = 2

// Whole amounts in full, "1,500"; held amounts to one decimal, as the sidebar shows them
const whole = (value: number) => Math.floor(value).toLocaleString("en")
const held = (value: number) => value.toLocaleString("en", {minimumFractionDigits: 1, maximumFractionDigits: 1})

function ordinal(n: number): string {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"
    return n + suffix
}

// "Opens after your 10th Embrace evil" or "Opens once you've held 1,000 evil"
export function openingText(offer: OfferDefinition): string {
    const shop = shops[offer.layer]
    if (offer.opensAt.resets !== undefined) return "Opens after your " + ordinal(offer.opensAt.resets) + " " + shopInfo[offer.layer].reset
    return "Opens once you've held " + whole(offer.opensAt.held) + " " + shop.currency
}

// The shops with an open offer, in order
export function getOpenShops(): PrestigeShop[] {
    return (Object.keys(shops) as PrestigeShop[]).filter(shop => getOpenOffers(shop).length > 0)
}

export function PrestigeTab() {
    const open = useGameValue(() => getOpenShops().join(" "))
    return (
        <div className="prestige">
            <header className="amulet-head">
                <h1 className="prestige-title">Prestige</h1>
                <p className="amulet-subtitle">Spend what your rebirths leave behind. Each shop appears with its first offer.</p>
            </header>
            {open.split(" ").filter(Boolean).map(shop => <ShopSection key={shop} shop={shop as PrestigeShop} />)}
        </div>
    )
}

function getShop(shop: PrestigeShop) {
    const currency = shops[shop].currency
    const offers = getShopOffers(shop)
    const opened = offers.filter(isOfferOpen)
    const unopened = offers.filter(offer => !isOfferOpen(offer))
    return {
        currency,
        toSpend: held(gameData[currency]),
        openCount: opened.length,
        total: offers.length,
        rows: [
            ...opened.map(offer => ({id: offer.id, state: ownsOffer(offer.id) ? "owned" : "open"})),
            ...unopened.slice(0, GLIMPSED).map(offer => ({id: offer.id, state: "locked"})),
        ],
        toFind: Math.max(0, unopened.length - GLIMPSED),
    }
}

function ShopSection({shop}: {shop: PrestigeShop}) {
    const {currency, toSpend, openCount, total, rows, toFind} = useGameValue(() => getShop(shop), sameData)
    const info = shopInfo[shop]
    return (
        <section id={shop + "Shop"} className="prestige-shop" style={{"--offer": currencyColours[currency]} as CSSProperties}>
            <div className="prestige-shop-head">
                <div>
                    <h2>{info.title}</h2>
                    <p className="prestige-note">{info.note}</p>
                </div>
                <div className="prestige-purse">
                    <span className="prestige-to-spend">{toSpend} <span>{currency} to spend</span></span>
                    <span className="prestige-note">{openCount} of {total} open</span>
                </div>
            </div>
            <div className="prestige-offers">
                {rows.map(({id, state}) => (
                    <OfferRow key={id} id={id} state={state} />
                ))}
                {toFind > 0 && <p className="prestige-more">{toFind} more to find</p>}
            </div>
        </section>
    )
}

function getPrice(offer: OfferDefinition) {
    const have = gameData[shops[offer.layer].currency]
    return {have: Math.floor(have), affordable: canBuyOffer(offer.id)}
}

function OfferRow({id, state}: {id: string, state: string}) {
    // Rows only list offers the shop has
    const offer = getOffer(id) as OfferDefinition
    const currency = shops[offer.layer].currency
    const {have, affordable} = useGameValue(() => getPrice(offer), sameData)
    if (state == "locked") {
        return (
            <div className="prestige-row prestige-locked">
                <span className="prestige-name">
                    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
                    {offer.name}
                </span>
                <span className="prestige-effect">{openingText(offer)}</span>
                <span></span>
            </div>
        )
    }
    if (state == "owned") {
        return (
            <>
                <div className="prestige-row">
                    <span className="prestige-name prestige-owned">
                        <svg role="img" aria-label="Owned" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>
                        {offer.name}
                    </span>
                    <span>{offer.description}</span>
                    <span className="prestige-status">Owned</span>
                </div>
                {id == "bound_memories" && <BindingPicker />}
            </>
        )
    }
    const share = Math.min(1, have / offer.cost)
    return (
        <div className="prestige-row">
            <button type="button" className="prestige-bar" disabled={!affordable} title={offer.name + ": " + whole(offer.cost) + " " + currency}
                onClick={() => buyOffer(offer.id)}>
                <span aria-hidden="true" className="prestige-fill" style={{width: share * 100 + "%"}}></span>
                <span className="prestige-bar-text">
                    <span>{offer.name}</span>
                    {affordable
                        ? <strong>{whole(offer.cost)} {currency}</strong>
                        : <span className="prestige-price">{whole(have)} / {whole(offer.cost)} {currency}</span>}
                </span>
            </button>
            <span>{offer.description}</span>
            <span className={classNames("prestige-status", affordable && "prestige-ready")}>
                {affordable ? "Ready" : whole(offer.cost - have) + " more"}
            </span>
        </div>
    )
}

function getBinding() {
    return {
        count: getBindingCount(),
        bound: getBoundCategories(),
        // Categories the player has seen; the rest stay out of sight
        shown: bindableCategories.filter(category => !isCategoryHidden(category) && !isCategoryUnseen(category)),
    }
}

// Choose the bound categories: clicking one binds or unbinds it, and with
// every binding in use a new one takes the place of the last
function BindingPicker() {
    const {count, bound, shown} = useGameValue(getBinding, sameData)
    const toggle = (category: string) => {
        if (bound.includes(category)) setBoundCategories(bound.filter(other => other != category))
        else setBoundCategories(bound.length < count ? [...bound, category] : [...bound.slice(0, count - 1), category])
    }
    const choice = count == 1 ? "Choose a category. Its" : "Choose up to " + count + " categories. Their"
    return (
        <div className="prestige-binding">
            <p>{choice} max levels survive when you embrace evil.</p>
            <div role="group" aria-label="Bound categories" className="prestige-categories">
                {shown.map(category => (
                    <button key={category} type="button" className="quiet-button prestige-category" aria-pressed={bound.includes(category)}
                        style={{"--cat": headerRowColors[category as keyof typeof headerRowColors]} as CSSProperties}
                        onClick={() => toggle(category)}>
                        <span aria-hidden="true" className="amulet-swatch"></span>
                        {category}
                    </button>
                ))}
            </div>
            <p className="prestige-note">
                {bound.length == 0 ? "Nothing bound yet" : bound.join(", ") + (bound.length == 1 ? " is" : " are") + " bound"} · you can change it any time before you embrace evil
            </p>
        </div>
    )
}

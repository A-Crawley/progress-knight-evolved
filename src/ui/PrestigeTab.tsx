// The Prestige tab: the prestige shops, grouped by the currency they are
// paid in, one purse to a group, and a group with something to buy first.
// Each shop shows once its first offer opens. The Tithes, Contracts and
// Vessels have offers so far (data.ts).

import type { CSSProperties } from "react"
import { canBuyOffer, getOffer, getOpenOffers, getShopOffers, isOfferOpen, ownsOffer, shops } from "../game/prestige.ts"
import { bindableCategories, getBindingCount, getBoundCategories, getBoundContractCount, getBoundContracts, canRaiseVessel,
    getVesselCap, getVesselLevelCost, getVessels } from "../game/engine.ts"
import { gameData } from "../game/state.ts"
import type { Currency } from "../game/state.ts"
import type { OfferDefinition, PrestigeShop } from "../game/types.ts"
import { bindVessel, buyOffer, raiseVessel, releaseVessel, setBoundCategories, setBoundContracts } from "./actions.ts"
import { headerRowColors, jobs, namesById, skills } from "../game/data.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"
import { isCategoryHidden, isCategoryUnseen } from "./RequiredRow.tsx"

// What each shop says about itself, and what its reset is called
const shopInfo: Record<PrestigeShop, {title: string, note: string, reset: string}> = {
    tithes: {title: "Tithes", note: "Kept until you sign the pact.", reset: "Embrace evil"},
    contracts: {title: "Contracts", note: "Kept until you unmake time.", reset: "pact"},
    vessels: {title: "Vessels", note: "Kept until apotheosis.", reset: "Unmake Time"},
    laws: {title: "Laws", note: "Kept for good.", reset: "apotheosis"},
}

// The currencies the shops are paid in, in layer order
const currencyTitles: Partial<Record<Currency, string>> = {evil: "Evil", souls: "Souls", echoes: "Echoes"}

// Owned offers that stay in sight, as their pickers are choices
const PICKER_OFFERS = ["bound_memories", "bound_contract"]

// The colour each currency is shown in (css/tokens.css). Divinity gets its
// own colour with its layer; until then the accent.
const currencyColours: Record<Currency, string> = {
    evil: "var(--pk-stat-evil)",
    souls: "var(--pk-stat-soul)",
    echoes: "var(--pk-stat-echo)",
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

// "Opens after your 10th Embrace evil", "Opens once you've held 1,000 evil"
// or, for an offer that waits for another, "Opens once you own First vessel"
export function openingText(offer: OfferDefinition): string {
    const shop = shops[offer.layer]
    const {resets, held, after} = offer.opensAt
    if (resets !== undefined) return "Opens after your " + ordinal(resets) + " " + shopInfo[offer.layer].reset
    const heldText = "held " + whole(held) + " " + shop.currency
    if (after === undefined || ownsOffer(after)) return "Opens once you've " + heldText
    const own = "own " + (getOffer(after)?.name ?? after)
    return gameData.mostHeld[shop.currency] >= held ? "Opens once you " + own : "Opens once you " + own + " and have " + heldText
}

// The shops with an open offer, in order
export function getOpenShops(): PrestigeShop[] {
    return (Object.keys(shops) as PrestigeShop[]).filter(shop => getOpenOffers(shop).length > 0)
}

// The currencies with an open shop: those with an offer that can be bought
// now first, then the rest, each in layer order
export function getCurrencyOrder(): Currency[] {
    const open = getOpenShops()
    const currencies = (Object.keys(currencyTitles) as Currency[]).filter(currency => open.some(shop => shops[shop].currency == currency))
    const affordable = (currency: Currency) => open.some(shop => shops[shop].currency == currency && getOpenOffers(shop).some(offer => canBuyOffer(offer.id)))
    return [...currencies.filter(affordable), ...currencies.filter(currency => !affordable(currency))]
}

export function PrestigeTab() {
    const order = useGameValue(() => getCurrencyOrder().join(" "))
    return (
        <div className="prestige">
            <header className="amulet-head">
                <h1 className="prestige-title">Prestige</h1>
                <p className="amulet-subtitle">Spend what your rebirths leave behind. Each shop appears with its first offer.</p>
            </header>
            {order.split(" ").filter(Boolean).map(currency => <CurrencySection key={currency} currency={currency as Currency} />)}
        </div>
    )
}

function getCurrencyShops(currency: Currency) {
    return {
        toSpend: held(gameData[currency]),
        open: getOpenShops().filter(shop => shops[shop].currency == currency),
    }
}

// The shops paid in one currency, under its one purse
function CurrencySection({currency}: {currency: Currency}) {
    const {toSpend, open} = useGameValue(() => getCurrencyShops(currency), sameData)
    return (
        <section id={currency + "Shops"} className="prestige-shop" style={{"--offer": currencyColours[currency]} as CSSProperties}>
            <div className="prestige-shop-head">
                <h2>{currencyTitles[currency]}</h2>
                <div className="prestige-purse">
                    <span className="prestige-to-spend">{toSpend} <span>{currency} to spend</span></span>
                </div>
            </div>
            {open.map(shop => <ShopSection key={shop} shop={shop} />)}
        </section>
    )
}

type Row = {id: string, state: "open" | "owned" | "locked"}

// A shop's rows: what can be bought, cheapest first, down to the first offer
// that costs more than the purse holds, with the dearer ones folded under it;
// the owned offers with a picker; the rest of the owned folded; then the
// next offers to open
function getShop(shop: PrestigeShop) {
    const currency = shops[shop].currency
    const offers = getShopOffers(shop)
    const opened = offers.filter(isOfferOpen)
    const unopened = offers.filter(offer => !isOfferOpen(offer))
    const forSale = opened.filter(offer => !ownsOffer(offer.id)).sort((a, b) => a.cost - b.cost)
    const reach = forSale.findIndex(offer => offer.cost > gameData[currency])
    const shown = reach < 0 ? forSale : forSale.slice(0, reach + 1)
    const far = reach < 0 ? [] : forSale.slice(reach + 1)
    const owned = opened.filter(offer => ownsOffer(offer.id))
    const row = (state: Row["state"]) => (offer: OfferDefinition): Row => ({id: offer.id, state})
    return {
        openCount: opened.length,
        total: offers.length,
        rows: shown.map(row("open")),
        far: {rows: far.map(row("open")), from: far[0]?.cost ?? 0, to: far.at(-1)?.cost ?? 0},
        pickers: owned.filter(offer => PICKER_OFFERS.includes(offer.id)).map(row("owned")),
        owned: owned.filter(offer => !PICKER_OFFERS.includes(offer.id)).map(row("owned")),
        locked: unopened.slice(0, GLIMPSED).map(row("locked")),
        toFind: Math.max(0, unopened.length - GLIMPSED),
    }
}

function ShopSection({shop}: {shop: PrestigeShop}) {
    const {openCount, total, rows, far, pickers, owned, locked, toFind} = useGameValue(() => getShop(shop), sameData)
    const info = shopInfo[shop]
    const currency = shops[shop].currency
    const offerRows = (list: Row[]) => list.map(({id, state}) => <OfferRow key={id} id={id} state={state} />)
    return (
        <div id={shop + "Shop"} className="prestige-subshop">
            <div className="prestige-subshop-head">
                <h3>{info.title}</h3>
                <p className="prestige-note">{info.note} {openCount} of {total} open.</p>
            </div>
            {shop == "vessels" && <VesselBoard />}
            <div className="prestige-offers">
                {offerRows(rows)}
                {far.rows.length > 0 && (
                    <details className="prestige-fold">
                        <summary>{far.rows.length} more from {whole(far.from)} to {whole(far.to)} {currency}</summary>
                        {offerRows(far.rows)}
                    </details>
                )}
                {offerRows(pickers)}
                {owned.length > 0 && (
                    <details className="prestige-fold">
                        <summary>{owned.length} owned</summary>
                        {offerRows(owned)}
                    </details>
                )}
                {offerRows(locked)}
                {toFind > 0 && <p className="prestige-more">{toFind} more to find</p>}
            </div>
        </div>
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
    const opening = useGameValue(() => openingText(offer))
    if (state == "locked") {
        return (
            <div className="prestige-row prestige-locked">
                <span className="prestige-name">
                    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>
                    {offer.name}
                </span>
                <span className="prestige-effect">{opening}</span>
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
                {id == "bound_contract" && <ContractPicker />}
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
            <span className={classNames("prestige-status", affordable && "prestige-ready")}>{affordable && "Ready"}</span>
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

// A category's colour, as the Jobs and Skills tables show it
const categoryColour = (category: string) => headerRowColors[category as keyof typeof headerRowColors]

// Every job and skill, by id, with its category
const vesselTaskInfo: Record<string, {name: string, category: string}> = Object.create(null)
for (const task of [...jobs, ...skills]) vesselTaskInfo[task.id] = {name: task.name, category: task.category}

function getBoard() {
    const vessels = getVessels()
    const bound = vessels.map(vessel => vessel.task)
    return {
        cap: getVesselCap(),
        souls: Math.floor(gameData.souls),
        slots: vessels.map((vessel, slot) => ({...vessel, cost: getVesselLevelCost(vessel.level + 1), affordable: canRaiseVessel(slot)})),
        // Jobs and skills in categories the player has seen, and not already
        // in a Vessel
        choices: [...jobs, ...skills]
            .filter(task => !isCategoryHidden(task.category) && !isCategoryUnseen(task.category) && !bound.includes(task.id))
            .map(task => task.id),
    }
}

// The Vessels bought: each binds a job or skill, and its bar buys the next
// level with souls
function VesselBoard() {
    const {cap, souls, slots, choices} = useGameValue(getBoard, sameData)
    if (slots.length == 0) return null
    const levels = slots.reduce((sum, vessel) => sum + vessel.level, 0)
    return (
        <div className="vessel-board" role="group" aria-label="Vessels">
            <div className="vessel-row vessel-head" aria-hidden="true">
                <span>Vessel</span><span>Starts at</span><span>Next level</span><span></span>
            </div>
            {slots.map((vessel, slot) => vessel.task === null
                ? <EmptyVessel key={slot} slot={slot} choices={choices} />
                : (
                    <div key={slot} className="vessel-row">
                        <VesselBar slot={slot} task={vessel.task} level={vessel.level} cap={cap} cost={vessel.cost} affordable={vessel.affordable} souls={souls} />
                        <span><strong>lvl {vessel.level}</strong><span className="prestige-price"> / {cap}</span></span>
                        <span className={classNames(vessel.affordable ? "prestige-ready" : "prestige-price")}>
                            {vessel.level >= cap ? "At the cap" : whole(vessel.cost) + (vessel.cost == 1 ? " soul" : " souls")}
                        </span>
                        <button type="button" className="quiet-button vessel-release" onClick={() => releaseVessel(slot)}>Release</button>
                    </div>
                ))}
            <p className="prestige-note">
                {levels} {levels == 1 ? "level" : "levels"} bound · each level costs a soul more than the last, up to level {cap}. A released or rebound vessel loses its level and its souls.
            </p>
        </div>
    )
}

function VesselBar({slot, task, level, cap, cost, affordable, souls}: {slot: number, task: string, level: number, cap: number, cost: number, affordable: boolean, souls: number}) {
    const {name, category} = vesselTaskInfo[task] ?? {name: namesById[task] ?? task, category: ""}
    const full = level >= cap
    return (
        <button type="button" className="prestige-bar" disabled={!affordable} style={{"--offer": categoryColour(category)} as CSSProperties}
            title={full ? name + " is at the cap" : "Raise " + name + " to level " + (level + 1) + " for " + whole(cost) + " souls"}
            onClick={() => raiseVessel(slot)}>
            <span aria-hidden="true" className="prestige-fill" style={{width: Math.min(1, cap ? level / cap : 0) * 100 + "%"}}></span>
            <span className="prestige-bar-text">
                <span className="vessel-name"><span aria-hidden="true" className="vessel-swatch"></span>{name}</span>
                {full ? <span className="prestige-price">Full</span> : affordable
                    ? <span>Raise a level</span>
                    : <span className="prestige-price">{whole(souls)} / {whole(cost)} souls</span>}
            </span>
        </button>
    )
}

function EmptyVessel({slot, choices}: {slot: number, choices: string[]}) {
    const categories = [...new Set(choices.map(id => vesselTaskInfo[id].category))]
    return (
        <div className="vessel-row">
            <label className="vessel-choice">
                <span className="visually-hidden">Fill the empty vessel</span>
                <select className="vessel-select" value="" onChange={event => event.target.value && bindVessel(slot, event.target.value)}>
                    <option value="">Empty vessel · choose a job or skill</option>
                    {categories.map(category => (
                        <optgroup key={category} label={category}>
                            {choices.filter(id => vesselTaskInfo[id].category == category).map(id => (
                                <option key={id} value={id}>{vesselTaskInfo[id].name} · max {whole(maxLevelOf(id))}</option>
                            ))}
                        </optgroup>
                    ))}
                </select>
            </label>
            <span className="prestige-price">lvl 0</span>
            <span className="prestige-price">Bind a task to start</span>
            <span></span>
        </div>
    )
}

// The best a task has reached: its max level, or this life's level if higher
function maxLevelOf(id: string): number {
    const task = gameData.taskData[namesById[id]]
    return task ? Math.max(task.maxLevel, task.level) : 0
}

function getContractChoice() {
    const bound = getBoundContracts()
    const open = getOpenOffers("contracts").map(offer => offer.id)
    return {
        count: getBoundContractCount(),
        bound,
        // The Contracts the player has seen open, then any bound one that
        // isn't open this cycle, so it can still be unbound
        shown: [...open, ...bound.filter(id => !open.includes(id))]
            .map(id => ({id, name: getOffer(id)?.name ?? id, owned: ownsOffer(id)})),
    }
}

// Choose the Contracts that survive Unmake Time, the way BindingPicker
// chooses categories
function ContractPicker() {
    const {count, bound, shown} = useGameValue(getContractChoice, sameData)
    const toggle = (id: string) => {
        if (bound.includes(id)) setBoundContracts(bound.filter(other => other != id))
        else setBoundContracts(bound.length < count ? [...bound, id] : [...bound.slice(0, count - 1), id])
    }
    const nameOf = (id: string) => getOffer(id)?.name ?? id
    const names = bound.map(nameOf)
    const unowned = bound.filter(id => !ownsOffer(id)).map(nameOf)
    return (
        <div className="prestige-binding">
            <p>{count == 1 ? "Choose a Contract. It survives" : "Choose up to " + count + " Contracts. They survive"} when you unmake time.</p>
            <div role="group" aria-label="Bound contracts" className="prestige-categories">
                {shown.map(({id, name, owned}) => {
                    const unownedBound = bound.includes(id) && !owned
                    return (
                        <button key={id} type="button" className={classNames("quiet-button prestige-category", unownedBound && "prestige-unowned")}
                            aria-pressed={bound.includes(id)} style={{"--cat": "var(--pk-stat-soul)"} as CSSProperties} onClick={() => toggle(id)}>
                            {name}
                            {unownedBound && <span className="prestige-price">not owned</span>}
                        </button>
                    )
                })}
            </div>
            <p className="prestige-note">
                {names.length == 0 ? "Nothing bound yet" : names.join(", ") + (names.length == 1 ? " is" : " are") + " bound"}
                {unowned.length > 0
                    ? " · " + unowned.join(" and ") + " won't survive Unmake Time until you own " + (unowned.length == 1 ? "it" : "them")
                    : " · you can change it any time before you unmake time"}
            </p>
        </div>
    )
}

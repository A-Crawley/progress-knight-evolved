// A short notice when achievements are earned, naming them. It sits over
// the page's corner without catching taps, so it never covers a control,
// and screen readers hear it through the status region.

import { useEffect, useState } from "react"
import { achievements } from "../game/data.ts"
import { gameData } from "../game/state.ts"
import { useGameValue } from "./gameStore.ts"

// How long a notice stays, in ms
export const TOAST_TIME = 6000

const namesById = new Map(achievements.map(achievement => [achievement.id, achievement.name]))

export function AchievementToast() {
    // Achievements are only ever added, in the order earned
    const count = useGameValue(() => gameData.achievements.size)
    const [seen, setSeen] = useState(count)
    const [names, setNames] = useState<string[]>([])
    if (count != seen) {
        setSeen(count)
        if (count > seen) setNames([...gameData.achievements].slice(seen).map(id => namesById.get(id) ?? id))
    }

    useEffect(() => {
        if (names.length == 0) return
        const timer = setTimeout(() => setNames([]), TOAST_TIME)
        return () => clearTimeout(timer)
    }, [names])

    return (
        <div role="status" className="achievement-toast-region">
            {names.length > 0 && (
                <div className="achievement-toast">
                    <span className="achievement-toast-label">{names.length == 1 ? "Achievement" : "Achievements"}</span>
                    <span className="achievement-toast-names">{names.join(" · ")}</span>
                </div>
            )}
        </div>
    )
}

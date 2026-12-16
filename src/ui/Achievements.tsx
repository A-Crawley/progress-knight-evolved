// The Chronicle tab's achievements: those earned, with their flavour line, and
// those still to earn, with a hint. A layer's locked ones stay out of sight
// until the layer is glimpsed (engine.ts, isAchievementShown).

import { memo } from "react"
import { achievements } from "../game/data.ts"
import { hasAchievement, isAchievementShown } from "../game/engine.ts"
import { sameData, useGameValue } from "./gameStore.ts"
import { classNames } from "./classNames.ts"

interface Shown {
    id: string
    name: string
    text: string
    earned: boolean
}

function getShown(): Shown[] {
    return achievements.filter(isAchievementShown).map(achievement => {
        const earned = hasAchievement(achievement.id)
        return {id: achievement.id, name: achievement.name, text: earned ? achievement.flavour : achievement.hint, earned}
    })
}

export const Achievements = memo(function Achievements() {
    const shown = useGameValue(getShown, sameData)
    const earned = shown.filter(achievement => achievement.earned).length

    return (
        <section id="achievements" className="achievements" aria-labelledby="achievementsLabel">
            <h2 id="achievementsLabel" className="card-label">
                Achievements <span className="achievements-count">{earned} of {shown.length}</span>
            </h2>
            <ul className="achievement-list">
                {shown.map(achievement => (
                    <li key={achievement.id} className={classNames("achievement", achievement.earned && "achievement-earned")}>
                        <span aria-hidden="true" className="achievement-mark">{achievement.earned ? "✓" : ""}</span>
                        <span className="achievement-name">
                            {achievement.name}
                            <span className="visually-hidden">{achievement.earned ? ", earned" : ", not earned yet"}</span>
                        </span>
                        <span className="achievement-text">{achievement.text}</span>
                    </li>
                ))}
            </ul>
        </section>
    )
})

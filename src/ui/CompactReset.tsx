// A lower reset on the Amulet once a layer above it has been done: one row
// with its name, what it gives (or what it waits for) and its button.

import type { ReactNode } from "react"

export function CompactReset({id, name, detail, children}: {id: string, name: string, detail: ReactNode, children: ReactNode}) {
    return (
        <li id={id} className="amulet-also-row">
            <span className="amulet-also-name">{name}</span>{" "}
            <span className="amulet-also-detail">{detail}</span>{" "}
            <span className="amulet-also-actions">{children}</span>
        </li>
    )
}

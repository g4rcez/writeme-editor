import { css } from "@g4rcez/components";
import type { JSX, ReactNode } from "react";

export type SidebarRowProps = {
    id: string;
    label: string;
    hint?: string;
    icon: ReactNode;
    active?: boolean;
    /** Only the row that holds the roving focus is a tab stop. */
    tabStop: boolean;
    onSelect: () => void;
};

/** One line of the sidebar: an icon and a label. The page it opens is marked with `aria-current`. */
export function SidebarRow({ id, label, hint, icon, active, tabStop, onSelect }: SidebarRowProps): JSX.Element {
    return (
        <button
            type="button"
            data-sidebar-row={id}
            title={hint ? `${label} (${hint})` : label}
            tabIndex={tabStop ? 0 : -1}
            aria-current={active ? "page" : undefined}
            className={css("writeme-sidebar-row", active && "writeme-sidebar-row--active")}
            onClick={onSelect}
        >
            <span aria-hidden="true" className="writeme-sidebar-row-icon">
                {icon}
            </span>
            <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        </button>
    );
}

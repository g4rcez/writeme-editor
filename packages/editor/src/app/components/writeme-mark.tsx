import type { JSX } from "react";

const MARK_PATH =
    "m527.912 458.028 33.346 20.489 -33.346 20.494v39.3l33.346 20.494 -33.346 20.489v39.199l62.897 -35.637v-48.107l-28.394 -16.085 28.394 -16.091v-48.107l-62.897 -35.637zm152.624 41.084v-0.102l-33.346 -20.494 33.346 -20.489v-39.199l-62.897 35.637v48.107l28.394 16.091 -28.394 16.085v48.107l62.897 35.637v-39.199l-33.346 -20.489 33.346 -20.494z";

/** The Writeme mark, drawn in the text colour so it follows the theme. The size comes from `className`. */
export function WritemeMark({ className }: { className?: string }): JSX.Element {
    return (
        <svg viewBox="522 413 163 210" className={className} fill="currentColor" aria-hidden="true">
            <path d={MARK_PATH} />
        </svg>
    );
}

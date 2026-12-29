import { type JSX, useMemo } from "react";
import { matchPositions } from "@/lib/note-search";

/**
 * The text with the letters that match the query in a stronger colour. `ranges` marks given places instead, as indexes
 * of the text, for results that were found by something other than fuzzy matching.
 */
export function Highlight({
    text,
    query,
    ranges,
}: {
    text: string;
    query: string;
    ranges?: ReadonlyArray<readonly [number, number]>;
}): JSX.Element {
    const parts = useMemo(() => {
        if (ranges) {
            const result: Array<{ text: string; match: boolean }> = [];
            let at = 0;
            for (const [start, end] of ranges.toSorted((left, right) => left[0] - right[0])) {
                if (start < at || end <= start || start >= text.length) {continue;}
                if (start > at) {result.push({ text: text.slice(at, start), match: false });}
                result.push({ text: text.slice(start, Math.min(end, text.length)), match: true });
                at = Math.min(end, text.length);
            }
            if (at < text.length) {result.push({ text: text.slice(at), match: false });}
            return result.length > 0 ? result : [{ text, match: false }];
        }
        const positions = new Set(matchPositions(query, text));
        if (positions.size === 0) {return [{ text, match: false }];}
        const result: Array<{ text: string; match: boolean }> = [];
        for (const [index, character] of Array.from(text).entries()) {
            const match = positions.has(index);
            const last = result.at(-1);
            if (last && last.match === match) {last.text += character;}
            else {result.push({ text: character, match });}
        }
        return result;
    }, [text, query, ranges]);

    return (
        <>
            {parts.map((part, index) =>
                part.match ? (
                    <span key={index} className="font-semibold text-primary">
                        {part.text}
                    </span>
                ) : (
                    <span key={index}>{part.text}</span>
                ),
            )}
        </>
    );
}

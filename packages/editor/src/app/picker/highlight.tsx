import { type JSX, useMemo } from "react";
import { matchPositions } from "@/lib/note-search";

/** The text with the letters that match the query in a stronger colour. */
export function Highlight({ text, query }: { text: string; query: string }): JSX.Element {
    const parts = useMemo(() => {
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
    }, [text, query]);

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

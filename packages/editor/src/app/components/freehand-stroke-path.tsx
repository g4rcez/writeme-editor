import { memo, useId, type JSX } from "react";
import { inkStrokePath, pencilOpacity } from "@/lib/freehand-ink";
import type { InkStroke } from "@/lib/freehand-note";

export const StrokePath = memo(function StrokePath({
    stroke,
    sample = false,
}: {
    stroke: InkStroke;
    sample?: boolean;
}): JSX.Element {
    const textureId = useId().replaceAll(':', "");
    const pencil = stroke.tool === "pen" && stroke.penStyle === "pencil";
    return (
        <>
            {pencil && (
                <defs>
                    <pattern id={textureId} width={4} height={4} patternUnits="userSpaceOnUse">
                        <rect width={4} height={4} fill={stroke.color} opacity={0.45} />
                        <path d="M0 0h1v1H0z M2 1h1v1H2z M1 3h1v1H1z M3 3h1v1H3z" fill={stroke.color} />
                    </pattern>
                </defs>
            )}
            <path
                d={inkStrokePath(stroke)}
                fill={pencil ? `url(#${textureId})` : stroke.color}
                opacity={stroke.tool === "highlighter" ? 0.35 : pencil ? pencilOpacity(stroke) : 1}
                data-ink-stroke={sample ? undefined : stroke.tool}
                data-pen-style={sample ? undefined : stroke.penStyle}
            />
        </>
    );
});

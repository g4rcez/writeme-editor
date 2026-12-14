import { useEffect, useImperativeHandle, useRef, useState, type JSX, type Ref } from "react";
import { flushSync } from "react-dom";
import { PAPER_WIDTH, type InkStroke } from "@/lib/freehand-note";
import { StrokePath } from "./freehand-stroke-path";

export type LiveStrokeHandle = {
    draw: (stroke: InkStroke) => void;
    clear: () => void;
};

// The stroke being written renders here, in its own layer, so a Pencil sample never re-renders or
// repaints the notebook underneath. iPad WebKit cannot keep up with that.
export function FreehandLiveStroke({ ref, height }: { ref: Ref<LiveStrokeHandle>; height: number }): JSX.Element {
    const [stroke, setStroke] = useState<InkStroke | null>(null);
    const frame = useRef(0);

    useImperativeHandle(ref, () => ({
        draw(next) {
            cancelAnimationFrame(frame.current);
            // flushSync so the ink is painted in this frame, not the next one.
            frame.current = requestAnimationFrame(() => flushSync(() => setStroke({ ...next })));
        },
        clear() {
            cancelAnimationFrame(frame.current);
            setStroke(null);
        },
    }));
    useEffect(() => () => cancelAnimationFrame(frame.current), []);

    return (
        <svg className="wm-paper-live" viewBox={`0 0 ${PAPER_WIDTH} ${height}`} aria-hidden="true" data-live-ink>
            {stroke && <StrokePath stroke={stroke} />}
        </svg>
    );
}

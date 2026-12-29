export type PaneDirection = "left" | "right" | "up" | "down";

export type PaneRect = Readonly<{ id: string; left: number; top: number; right: number; bottom: number }>;

const overlap = (startA: number, endA: number, startB: number, endB: number): number =>
    Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));

/**
 * The split to move to from `fromId` in a direction, by where the splits are on the screen and not by the order they
 * were made in. Only splits that lie in that direction and share some of the edge count. The nearest one wins, then the
 * one that shares more of the edge, then the one that starts first.
 */
export function paneInDirection(rects: ReadonlyArray<PaneRect>, fromId: string, direction: PaneDirection): string | null {
    const from = rects.find((rect) => rect.id === fromId);
    if (!from) {return null;}
    const horizontal = direction === "left" || direction === "right";
    let best: { id: string; gap: number; shared: number; start: number } | null = null;
    for (const rect of rects) {
        if (rect.id === from.id) {continue;}
        const gap =
            direction === "right" ? rect.left - from.right
            : direction === "left" ? from.left - rect.right
            : direction === "down" ? rect.top - from.bottom
            : from.top - rect.bottom;
        // Splits touch at their edges, so a hair of overlap from rounding still counts as beyond the edge.
        if (gap < -1) {continue;}
        const shared = horizontal
            ? overlap(from.top, from.bottom, rect.top, rect.bottom)
            : overlap(from.left, from.right, rect.left, rect.right);
        if (shared <= 0) {continue;}
        const start = horizontal ? rect.top : rect.left;
        const candidate = { id: rect.id, gap, shared, start };
        if (!best || gap < best.gap - 1) {
            best = candidate;
            continue;
        }
        if (Math.abs(gap - best.gap) > 1) {continue;}
        // Equal in every way, the split that starts first wins, so the order they were made in never decides.
        if (shared > best.shared || (shared === best.shared && start < best.start)) {best = candidate;}
    }
    return best?.id ?? null;
}

import { Button } from "@g4rcez/components";
import { TextLayer, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import { useEffect, useRef, useState, type JSX } from "react";
import type { FreehandHighlight } from "@/lib/freehand-note";

type HighlightRects = FreehandHighlight["rects"];
type Selection = { rects: HighlightRects; left: number; top: number };

const percent = (fraction: number): string => `${fraction * 100}%`;
const clampUnit = (value: number): number => Math.min(1, Math.max(0, value));

// Reads the page's current text selection as fractions of the page box.
function readTextSelection(page: HTMLElement | null, text: HTMLElement | null): Selection | null {
    const selection = window.getSelection();
    if (!page || !text || !selection || selection.rangeCount === 0 || selection.isCollapsed) {return null;}
    const range = selection.getRangeAt(0);
    if (!text.contains(range.commonAncestorContainer)) {return null;}
    const box = page.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) {return null;}
    const rects: HighlightRects = [];
    for (const rect of range.getClientRects()) {
        if (rect.width === 0 || rect.height === 0) {continue;}
        rects.push([
            clampUnit((rect.left - box.left) / box.width),
            clampUnit((rect.top - box.top) / box.height),
            clampUnit(rect.width / box.width),
            clampUnit(rect.height / box.height),
        ]);
    }
    const first = rects[0];
    const last = rects.at(-1);
    if (!first || !last) {return null;}
    // Anchored above the selection: iOS draws its own callout below it.
    return { rects, left: last[0] + last[2], top: first[1] };
}

export function PdfPage({
    document,
    pageNumber,
    noteId,
    highlights = [],
    onHighlight,
}: {
    document: PDFDocumentProxy;
    pageNumber: number;
    noteId?: string;
    highlights?: Array<FreehandHighlight>;
    onHighlight?: (rects: HighlightRects) => void;
}): JSX.Element {
    const container = useRef<HTMLDivElement>(null);
    const canvasHost = useRef<HTMLDivElement>(null);
    const textHost = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const [renderedWidth, setRenderedWidth] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [selection, setSelection] = useState<Selection | null>(null);

    useEffect(() => {
        const element = container.current;
        if (!element) {return;}
        const observer = new ResizeObserver(() => setWidth(Math.round(element.getBoundingClientRect().width)));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        function onSelectionChange(): void {
            setSelection(readTextSelection(container.current, textHost.current));
        }
        window.document.addEventListener("selectionchange", onSelectionChange);
        return () => window.document.removeEventListener("selectionchange", onSelectionChange);
    }, []);

    function highlightSelection(): void {
        if (!selection || !onHighlight) {return;}
        onHighlight(selection.rects);
        setSelection(null);
        window.getSelection()?.removeAllRanges();
    }

    useEffect(() => {
        if (!width || !canvasHost.current || !textHost.current) {return;}
        let cancelled = false;
        let render: RenderTask | undefined;
        let textLayer: TextLayer | undefined;
        const canvas = window.document.createElement("canvas");
        const text = window.document.createElement("div");
        text.className = "wm-pdf-text-layer";
        canvasHost.current.replaceChildren(canvas);
        textHost.current.replaceChildren(text);

        async function paint(): Promise<void> {
            try {
                const page = await document.getPage(pageNumber);
                if (cancelled) {return;}
                const original = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: width / original.width });
                const outputScale = Math.min(2, window.devicePixelRatio || 1);
                canvas.width = Math.ceil(viewport.width * outputScale);
                canvas.height = Math.ceil(viewport.height * outputScale);
                const context = canvas.getContext("2d");
                if (!context) {throw new Error("Could not render this PDF page");}
                render = page.render({
                    canvas,
                    canvasContext: context,
                    viewport,
                    transform: [outputScale, 0, 0, outputScale, 0, 0],
                });
                await render.promise;
                if (cancelled) {return;}
                text.style.setProperty("--scale-factor", String(viewport.scale));
                text.style.setProperty("--total-scale-factor", String(viewport.scale));
                textLayer = new TextLayer({
                    // Not getTextContent(): it async-iterates a stream, which iPad WebKit cannot.
                    textContentSource: page.streamTextContent(),
                    container: text,
                    viewport,
                });
                await textLayer.render();
                if (!cancelled) {
                    setError(null);
                    setRenderedWidth(width);
                }
            } catch (error_) {
                if (!cancelled) {setError(error_ instanceof Error ? error_.message : "Could not render this PDF page");}
            }
        }
        void paint();
        return () => {
            cancelled = true;
            render?.cancel();
            textLayer?.cancel();
        };
    }, [document, pageNumber, width]);

    return (
        <div
            ref={container}
            className="wm-pdf-page"
            aria-label={`PDF page ${pageNumber}`}
            data-research-source={noteId}
            data-pdf-page={pageNumber}
            data-pdf-ready={renderedWidth === width && width > 0 && !error}
        >
            <div ref={canvasHost} className="wm-pdf-image" aria-hidden="true" />
            {highlights.flatMap((highlight) =>
                highlight.rects.map(([x, y, w, h], index) => (
                    <div
                        key={`${highlight.id}-${index}`}
                        className="wm-pdf-highlight"
                        style={{ left: percent(x), top: percent(y), width: percent(w), height: percent(h) }}
                    />
                )),
            )}
            <div ref={textHost} />
            {selection && onHighlight ? (
                <Button
                    className="wm-pdf-highlight-action"
                    theme="muted"
                    size="tiny"
                    type="button"
                    style={{ left: percent(selection.left), top: percent(selection.top) }}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={highlightSelection}
                >
                    Highlight
                </Button>
            ) : null}
            {error || !width || renderedWidth !== width ? (
                <output className="wm-pdf-loading" role={error ? "alert" : undefined}>
                    {error ?? "Loading PDF page…"}
                </output>
            ) : null}
        </div>
    );
}

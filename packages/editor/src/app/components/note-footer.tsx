import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";
import { editorGlobalRef, editorSearchGlobalRef, subscribeEditorSearchGlobalRef } from "@/app/editor-global-ref";
import { HARD_LIMIT, WARN_THRESHOLD } from "@/lib/markdown-worker";
import { NeovimStatus } from "../extensions/neovim/status";
import { NoteSaveStatus } from "./note-save-status";

export type Counts = { chars: number; words: number; lines: number };

const INITIAL: Counts = { chars: 0, words: 0, lines: 1 };

function getMarkdownCounts(content: string): Counts {
    const trimmed = content.trim();
    return {
        chars: content.length,
        words: trimmed ? trimmed.split(/\s+/).length : 0,
        lines: content.length === 0 ? 1 : content.split("\n").length,
    };
}

function formatCount(chars: number): string {
    if (chars < 1000) {return `${chars} chars`;}
    if (chars < 1_000_000) {return `${(chars / 1000).toFixed(1)}K chars`;}
    return `${(chars / 1_000_000).toFixed(2)}M chars`;
}

function usageColor(chars: number): string {
    if (chars >= WARN_THRESHOLD) {return "text-danger";}
    if (chars >= WARN_THRESHOLD * 0.5) {return "text-warn";}
    return "text-muted-foreground";
}

const WARNING_LABEL = formatCount(WARN_THRESHOLD);
const HARD_LIMIT_LABEL = formatCount(HARD_LIMIT);

/** The size of the text in the open editor, kept up to date as it changes. `content` is the text when it is known. */
export function useEditorCounts(noteId: string, content?: string): { counts: Counts; activeEditor: Editor | null } {
    const [editorCounts, setEditorCounts] = useState<Counts>(INITIAL);
    const [activeEditor, setActiveEditor] = useState<Editor | null>(() => editorGlobalRef.current);
    const suppliedCounts = useMemo(() => content === undefined ? null : getMarkdownCounts(content), [content]);
    const counts = suppliedCounts ?? editorCounts;

    useEffect(() => {
        if (content !== undefined) {return;}
        let cleanup: (() => void) | undefined;

        const subscribe = () => {
            const searchEditor = editorSearchGlobalRef.current;
            const editor = editorGlobalRef.current;
            setActiveEditor(editor);
            if (!searchEditor && !editor) {return false;}

            let timer: ReturnType<typeof setTimeout> | undefined;
            const compute = (): void => {
                const markdown = searchEditor ? searchEditor.getContent() : editor?.getMarkdown();
                if (markdown === undefined) {return;}
                const next = getMarkdownCounts(markdown);
                setEditorCounts((previous) => previous.chars === next.chars && previous.words === next.words &&
                    previous.lines === next.lines ? previous : next);
            };
            const schedule = (): void => {
                clearTimeout(timer);
                timer = setTimeout(compute, 150);
            };
            compute();
            const unsubscribe = searchEditor ? searchEditor.subscribe(schedule) : () => editor?.off("update", schedule);
            if (editor && !searchEditor) {editor.on("update", schedule);}
            cleanup = () => {
                clearTimeout(timer);
                unsubscribe();
            };
            return true;
        };

        const unsubscribeGlobal = subscribeEditorSearchGlobalRef(() => {
            cleanup?.();
            cleanup = undefined;
            subscribe();
        });
        if (!subscribe()) {
            const interval = setInterval(() => {
                if (subscribe()) {clearInterval(interval);}
            }, 50);
            return () => {
                clearInterval(interval);
                unsubscribeGlobal();
                cleanup?.();
            };
        }
        return () => {
            unsubscribeGlobal();
            cleanup?.();
        };
    }, [content, noteId]);
    return { counts, activeEditor };
}

export function NoteFooter({ noteId, content }: { noteId: string; content?: string }) {
    const { counts, activeEditor } = useEditorCounts(noteId, content);
    const pct = Math.min((counts.chars / HARD_LIMIT) * 100, 100);
    const color = usageColor(counts.chars);
    const isNearHardLimit = counts.chars >= HARD_LIMIT * 0.8;
    const title = `${formatCount(counts.chars)} used. Warning at ${WARNING_LABEL}; hard limit at ${HARD_LIMIT_LABEL}.${isNearHardLimit ? " Approaching hard limit." : ""}`;

    return (
        <div className="writeme-editor-status-bar print:hidden">
            <NoteSaveStatus noteId={noteId} />
            <span title={title} className={`flex items-center gap-1.5 tabular-nums ${color}`}>
                <span className="relative h-1.5 w-14 overflow-hidden rounded-full bg-muted">
                    <span
                        className={`absolute inset-y-0 left-0 rounded-full transition-all duration-300 ${
                            counts.chars >= WARN_THRESHOLD
                                ? "bg-danger"
                                : counts.chars >= WARN_THRESHOLD * 0.5
                                  ? "bg-warn"
                                  : "bg-primary/60"
                        }`}
                        style={{ width: `${pct}%` }}
                    />
                </span>
                <span>{formatCount(counts.chars)}</span>
                <span className="text-muted-foreground/50">/ {HARD_LIMIT_LABEL}</span>
            </span>
            <span className="tabular-nums">{counts.words} words</span>
            <span className="tabular-nums">{counts.lines} lines</span>
            <NeovimStatus editor={activeEditor} />
        </div>
    );
}

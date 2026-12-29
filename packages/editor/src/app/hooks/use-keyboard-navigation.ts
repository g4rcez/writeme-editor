import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { NoteWithTags } from "./use-note-list";

export function useKeyboardNavigation(
    notes: Array<NoteWithTags>,
    selectedNoteId: string | undefined,
    containerRef: React.RefObject<HTMLElement>,
) {
    const navigate = useNavigate();

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (notes.length === 0 || !containerRef.current?.contains(e.target as Node)) {
                return;
            }

            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();

                const focusedRow = e.target instanceof HTMLElement ? e.target.dataset.noteRow : undefined;
                const currentIndex = notes.findIndex((n) => n.id === (focusedRow ?? selectedNoteId));
                let nextIndex = 0;

                if (currentIndex === -1) {
                    nextIndex = 0;
                } else {
                    if (e.key === "ArrowDown") {
                        nextIndex = Math.min(currentIndex + 1, notes.length - 1);
                    } else {
                        nextIndex = Math.max(currentIndex - 1, 0);
                    }
                }

                const nextNote = notes[nextIndex];
                if (nextNote) {
                    navigate(`/note/${nextNote.id}`);
                    // F2 and Delete act on the row with the focus, so it goes where the selection goes.
                    containerRef.current
                        .querySelector<HTMLElement>(`[data-note-row="${CSS.escape(nextNote.id)}"]`)
                        ?.focus({ preventScroll: true });
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [notes, selectedNoteId, navigate, containerRef]);
}

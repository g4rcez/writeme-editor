import { DownloadSimpleIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useRef, useState, type JSX } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { exportNote, importMarkdownFile, MARKDOWN_FILE_TYPES } from "@/lib/note-transfer";
import { useGlobalStore } from "@/store/global.store";
import { NoteType } from "@/store/note";

export function MobileFileActions(): JSX.Element {
    const fileInput = useRef<HTMLInputElement>(null);
    const [state] = useGlobalStore();
    const [busy, setBusy] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const activeNote = state.note && /^\/(?:note|quicknote)\//.test(location.pathname) ? state.note : null;

    const run = async (transfer: () => Promise<void>): Promise<void> => {
        setBusy(true);
        await transfer();
        setBusy(false);
    };

    return (
        <>
            <input
                ref={fileInput}
                type="file"
                accept={MARKDOWN_FILE_TYPES}
                aria-label="Import Markdown file"
                className="hidden"
                onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) {void run(() => importMarkdownFile(file, navigate));}
                }}
            />
            <button
                type="button"
                className="writeme-header-action"
                aria-label="Import Markdown"
                disabled={busy}
                onClick={() => fileInput.current?.click()}
            >
                <UploadSimpleIcon size={17} aria-hidden="true" />
            </button>
            {activeNote && (
                <button
                    type="button"
                    className="writeme-header-action"
                    aria-label={activeNote.noteType === NoteType.pdf ? "Export original PDF" : "Export note"}
                    disabled={busy}
                    onClick={() => void run(() => exportNote(activeNote))}
                >
                    <DownloadSimpleIcon size={17} aria-hidden="true" />
                </button>
            )}
            {busy && <output className="text-xs text-muted-foreground">Transferring...</output>}
        </>
    );
}

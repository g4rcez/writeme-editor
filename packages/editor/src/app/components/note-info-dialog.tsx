import { Modal } from "@g4rcez/components";
import { extractCompletionTags } from "@/app/extensions/editor-completion-data";
import { Dates } from "@/lib/dates";
import { useGlobalStore } from "@/store/global.store";

/** The properties and tags of the open note: what the context pane showed under Properties and Tags. */
export const NoteInfoDialog = () => {
    const [state, dispatch] = useGlobalStore((current) => ({ note: current.note, open: current.noteInfoDialog }));
    const note = state.note;
    if (!note) {return null;}
    const noteType = note.noteType === "note" ? "Markdown" : note.noteType;
    const tags = [...new Set([...note.tags, ...extractCompletionTags(note.content)])];

    return (
        <Modal type="dialog" title="Note info" className="max-w-[32rem]" open={state.open} onChange={dispatch.setNoteInfoDialog}>
            <div className="flex flex-col gap-4">
                <section aria-label="Properties">
                    <h3 className="mb-2 text-sm font-semibold text-foreground">Properties</h3>
                    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Title</dt>
                        <dd className="min-w-0 break-words text-foreground">{note.title || "Untitled"}</dd>
                        <dt className="text-muted-foreground">Type</dt>
                        <dd className="text-foreground">{noteType}</dd>
                        <dt className="text-muted-foreground">Updated</dt>
                        <dd className="text-foreground">{Dates.yearMonthDay(note.updatedAt)}</dd>
                        <dt className="text-muted-foreground">Created</dt>
                        <dd className="text-foreground">{Dates.yearMonthDay(note.createdAt)}</dd>
                        <dt className="text-muted-foreground">Location</dt>
                        <dd className="min-w-0 break-all text-foreground" title={note.filePath ?? undefined}>
                            {note.filePath ?? "Local note"}
                        </dd>
                    </dl>
                </section>
                <section aria-label="Tags">
                    <h3 className="mb-2 text-sm font-semibold text-foreground">Tags</h3>
                    {tags.length > 0 ? (
                        <ul className="flex flex-wrap gap-1.5">
                            {tags.map((tag) => (
                                <li key={tag} className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">
                                    #{tag}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-muted-foreground">Add tags to make this note easier to find.</p>
                    )}
                </section>
            </div>
        </Modal>
    );
};

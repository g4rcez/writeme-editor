import { Button, Input, Modal, MultiSelect, Textarea } from "@g4rcez/components";
import { type ChangeEvent, type SubmitEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { SharedLink } from "@/lib/incoming-share";
import { repositories, useGlobalStore } from "@/store/global.store";
import { Note, NoteType } from "@/store/note";
import { useUIStore } from "@/store/ui.store";
import { buildLinkOnlyDraft, buildReadItLaterDraft, type ReadItLaterDraft } from "../read-it-later-draft";

const fieldClass =
    "p-2 w-full bg-transparent rounded border focus:ring-2 focus:outline-none border-input focus:ring-primary";

/** Saves the draft as a read-it-later note, then closes the dialog and opens it. */
function useSaveReadItLater() {
    const [, dispatch] = useGlobalStore(() => ({}));
    const navigate = useNavigate();
    return async (draft: ReadItLaterDraft, tags: Array<string> = []) => {
        const note = Note.new(
            draft.title,
            draft.content,
            NoteType["read-it-later"],
            draft.url,
            draft.description,
            draft.favicon,
            draft.metadata,
        );
        note.tags = tags;
        await repositories.notes.save(note);
        dispatch.note(note);
        dispatch.readItLaterDialog(false);
        navigate(`/note/${note.id}`);
    };
}

function useSaveFailureAlert() {
    const [, uiDispatch] = useUIStore();
    return (error: unknown) => {
        console.error("Failed to create a read-it-later note:", error);
        uiDispatch.setAlert({
            open: true,
            title: "Read it later",
            message: "Failed to create note from URL. Please check the URL and try again.",
            type: "error",
        });
    };
}

const LinkForm = () => {
    const [state, dispatch] = useGlobalStore((global) => ({ theme: global.theme }));
    const [url, setUrl] = useState("");
    const [loading, setLoading] = useState(false);
    const save = useSaveReadItLater();
    const alertFailure = useSaveFailureAlert();

    const handleCreate = async (e: SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        const sourceUrl = url.trim();
        if (!sourceUrl) {return;}
        setLoading(true);
        try {
            await save(await buildReadItLaterDraft(sourceUrl, state.theme));
        } catch (error) {
            alertFailure(error);
        } finally {
            setLoading(false);
        }
    };

    const handleUrlChange = (e: ChangeEvent<HTMLInputElement>) => setUrl(e.target.value);
    const handleCancel = () => dispatch.readItLaterDialog(false);

    return (
        <form onSubmit={handleCreate} className="flex flex-col gap-6">
            <p className="text-sm">Enter a URL to fetch its content and save it as a note.</p>
            <Input
                required
                type="url"
                value={url}
                title="URL to the article/post"
                placeholder="https://example.com"
                onChange={handleUrlChange}
                className={fieldClass}
            />
            <div className="flex gap-2 justify-end">
                <Button type="button" loading={loading} theme="ghost-muted" onClick={handleCancel}>
                    Cancel
                </Button>
                <Button type="submit" disabled={!url} theme="primary" loading={loading}>
                    {loading ? "Creating note..." : "Create Note"}
                </Button>
            </div>
        </form>
    );
};

/** Asks for what the page cannot say before a shared link is saved. */
const SharedLinkForm = ({ share }: { share: SharedLink }) => {
    const [state, dispatch] = useGlobalStore((global) => ({ theme: global.theme, notes: global.notes }));
    const [draft, setDraft] = useState<ReadItLaterDraft | null>(null);
    const [unreadable, setUnreadable] = useState(false);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [tags, setTags] = useState<Array<string>>([]);
    const [saving, setSaving] = useState(false);
    const save = useSaveReadItLater();
    const alertFailure = useSaveFailureAlert();
    const tagOptions = useMemo(
        () => [...new Set(state.notes.flatMap((note) => note.tags))].map((tag) => ({ value: tag, label: tag })),
        [state.notes],
    );

    useEffect(() => {
        let stale = false;
        const fill = (next: ReadItLaterDraft) => {
            if (stale) {return;}
            setDraft(next);
            setTitle(share.title ?? next.title);
            setDescription(next.description ?? "");
        };
        const fillWithLinkOnly = (error: unknown) => {
            console.error("Failed to read the shared page:", error);
            if (!stale) {setUnreadable(true);}
            fill(buildLinkOnlyDraft(share.url));
        };
        void buildReadItLaterDraft(share.url, state.theme).then(fill, fillWithLinkOnly);
        return () => {
            stale = true;
        };
    }, [share.url, share.title, state.theme]);

    const handleCreate = async (e: SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!draft) {return;}
        setSaving(true);
        try {
            const edited = { ...draft, title: title.trim() || draft.title, description: description.trim() || null };
            await save(edited, tags);
        } catch (error) {
            alertFailure(error);
        } finally {
            setSaving(false);
        }
    };

    const handleTitleChange = (e: ChangeEvent<HTMLInputElement>) => setTitle(e.target.value);
    const handleDescriptionChange = (e: ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value);
    const handleCancel = () => dispatch.readItLaterDialog(false);
    const reading = draft === null;

    return (
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
            <p className="text-sm break-all text-muted-foreground">{share.url}</p>
            {reading ? (
                <p role="status" className="text-sm">
                    Loading the page…
                </p>
            ) : (
                <>
                    {unreadable ? (
                        <p role="alert" className="text-sm text-danger">
                            Couldn’t load the page. You can still save the link.
                        </p>
                    ) : null}
                    <Input title="Title" value={title} onChange={handleTitleChange} className={fieldClass} />
                    <MultiSelect
                        dynamicOption
                        name="tags"
                        title="Tags"
                        placeholder="Add a tag"
                        options={tagOptions}
                        onChangeOptions={setTags}
                    />
                    <Textarea
                        title="Description"
                        value={description}
                        onChange={handleDescriptionChange}
                        className={fieldClass}
                    />
                </>
            )}
            <div className="flex gap-2 justify-end">
                <Button type="button" theme="ghost-muted" disabled={saving} onClick={handleCancel}>
                    Cancel
                </Button>
                <Button type="submit" theme="primary" disabled={reading} loading={saving}>
                    Create Note
                </Button>
            </div>
        </form>
    );
};

export const ReadItLaterDialog = () => {
    const [state, dispatch] = useGlobalStore((global) => ({
        open: global.readItLaterDialog,
        share: global.readItLaterShare,
    }));

    return (
        <Modal
            type="dialog"
            title="Read it later"
            className="max-w-[512px]"
            open={state.open}
            onChange={dispatch.readItLaterDialog}
        >
            {state.share ? <SharedLinkForm key={state.share.url} share={state.share} /> : <LinkForm />}
        </Modal>
    );
};

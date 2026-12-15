import { Button, Input } from "@g4rcez/components";
import { ArrowSquareOutIcon } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { InputRule, mergeAttributes, Node } from "@tiptap/core";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import { type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { type ChangeEvent, type KeyboardEvent, type MouseEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { readLocalAsset } from "@/app/hooks/use-local-asset";
import { getEditorNote } from "@/lib/editor-storage";
import { useNoteContents } from "@/lib/note-contents";
import { embedKey, findEmbedTarget, renderNotePreview } from "@/lib/note-preview";
import { findCompatibleNote } from "@/lib/note-lookup";
import {
    formatObsidianLink,
    isImageAttachmentTarget,
    isPdfAttachmentTarget,
    isVideoAttachmentTarget,
    parseObsidianLinkBody,
} from "@/lib/obsidian-links";
import { scrollToSubpath } from "@/lib/scroll-to-subpath";
import { useGlobalStore } from "@/store/global.store";

const isAttachment = (target: string): boolean =>
    isImageAttachmentTarget(target) || isPdfAttachmentTarget(target) || isVideoAttachmentTarget(target);

const EmbedPicker = ({ titles, onPick }: { titles: Array<string>; onPick: (title: string) => void }) => {
    const [title, setTitle] = useState("");
    const listId = useId();
    const onChange = (event: ChangeEvent<HTMLInputElement>) => setTitle(event.target.value);
    const pick = () => {
        if (title.trim()) {onPick(title.trim());}
    };
    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== "Enter") {return;}
        event.preventDefault();
        pick();
    };
    return (
        <div className="flex gap-2 items-center p-3">
            <Input
                hiddenLabel
                autoFocus
                container="w-full"
                title="Note to embed"
                aria-label="Note to embed"
                placeholder="Note title, with #Heading or #^block"
                list={listId}
                value={title}
                onChange={onChange}
                onKeyDown={onKeyDown}
            />
            <datalist id={listId}>
                {titles.map((option) => (
                    <option key={option} value={option} />
                ))}
            </datalist>
            <Button size="tiny" theme="ghost-muted" onClick={pick}>
                Embed
            </Button>
        </div>
    );
};

const NoteEmbedView = ({ node, editor, updateAttributes }: NodeViewProps) => {
    const target = String(node.attrs.target ?? "");
    const subpath = (node.attrs.subpath as string | null) ?? null;
    const alias = (node.attrs.alias as string | null) ?? null;
    const [state, dispatch] = useGlobalStore((current) => ({ notes: current.notes }));
    const navigate = useNavigate();
    const contentRef = useRef<HTMLDivElement>(null);
    const self = getEditorNote(editor);
    const note = findEmbedTarget(state.notes, target);
    const isItself = note && note.id === self?.id && !subpath;
    const preview = useMemo(
        () =>
            note && !isItself
                ? renderNotePreview(editor, state.notes, note, subpath, new Set(self ? [embedKey(self.id, null)] : []))
                : null,
        [editor, state.notes, note, subpath, isItself],
    );
    useNoteContents(preview?.stubs.length ? preview.stubs : false);

    useEffect(() => {
        // Attachments of a local folder are paths the page cannot load by itself.
        const urls: Array<string> = [];
        let active = true;
        for (const image of contentRef.current?.querySelectorAll("img") ?? []) {
            void readLocalAsset(image.getAttribute("src") ?? "", note?.filePath).then((url) => {
                if (!url) {return;}
                if (!active) {return URL.revokeObjectURL(url);}
                urls.push(url);
                image.src = url;
            });
        }
        return () => {
            active = false;
            urls.forEach((url) => URL.revokeObjectURL(url));
        };
    }, [preview?.html, note?.filePath]);

    const open = async (noteId: string, at: string | null) => {
        await dispatch.selectNoteById(noteId);
        navigate(`/note/${noteId}`);
        scrollToSubpath(noteId, at);
    };
    const openTarget = () => {
        if (note) {void open(note.id, subpath);}
    };
    const createTarget = () => dispatch.setCreateNoteDialog({ isOpen: true, type: "note", initialTitle: target });
    const onPick = (value: string) => {
        const parsed = parseObsidianLinkBody(value, true);
        updateAttributes({ target: parsed.target, subpath: parsed.subpath, alias: parsed.alias });
    };
    const onLinkClick = (event: MouseEvent) => {
        const anchor = (event.target as HTMLElement).closest("a");
        if (!anchor) {return;}
        event.preventDefault();
        event.stopPropagation();
        const href = anchor.getAttribute("href") ?? "";
        if (/^(https?|mailto):/i.test(href)) {
            window.open(href, "_blank", "noopener,noreferrer");
            return;
        }
        const linked = findCompatibleNote(state.notes, {
            id: anchor.getAttribute("data-id"),
            path: href,
            target: anchor.getAttribute("data-obsidian-target"),
        });
        if (linked) {void open(linked.id, anchor.getAttribute("data-obsidian-subpath"));}
    };

    const heading = alias ?? `${note?.title ?? target}${subpath ? ` ${subpath}` : ""}`;
    const isLoading = preview !== null && preview.html === null && preview.stubs.length > 0;
    const notFound = !note ? "Note not found" : "Section not found";

    return (
        <NodeViewWrapper
            contentEditable={false}
            data-note-preview=""
            className="my-3 rounded-md border border-l-4 border-card-border"
        >
            {!target ? (
                <EmbedPicker titles={state.notes.filter((item) => item.id !== self?.id).map((item) => item.title)} onPick={onPick} />
            ) : (
                <section aria-label={`Embedded note ${heading}`}>
                    <header className="flex gap-2 justify-between items-center px-3 py-1.5 border-b border-card-border">
                        <span className="text-sm font-semibold truncate">{heading}</span>
                        {note ? (
                            <button type="button" title={`Open ${note.title}`} aria-label={`Open ${note.title}`} onClick={openTarget} className="p-1">
                                <ArrowSquareOutIcon size={14} />
                            </button>
                        ) : null}
                    </header>
                    {isItself ? (
                        <p className="px-3 py-2 text-sm text-muted-foreground">A note cannot embed itself.</p>
                    ) : preview?.html != null ? (
                        <div
                            ref={contentRef}
                            onClickCapture={onLinkClick}
                            className="overflow-auto px-3 py-2 max-h-96 writeme-note-preview"
                            dangerouslySetInnerHTML={{ __html: preview.html }}
                        />
                    ) : isLoading ? (
                        <output className="block px-3 py-2 text-sm text-muted-foreground">Loading…</output>
                    ) : (
                        <div className="flex gap-2 items-center px-3 py-2 text-sm text-muted-foreground">
                            <span>{notFound}</span>
                            {!note ? (
                                <Button size="tiny" theme="ghost-muted" onClick={createTarget}>
                                    Create note
                                </Button>
                            ) : null}
                        </div>
                    )}
                </section>
            )}
        </NodeViewWrapper>
    );
};

/** A paragraph whose only content is `![[Note]]` becomes a block. An embed inside a sentence stays a mention. */
function liftEmbeds(element: HTMLElement): void {
    for (const anchor of element.querySelectorAll('a[data-type="mention"][data-obsidian-embed="true"]')) {
        const paragraph = anchor.parentElement;
        if (paragraph?.tagName !== "P" || paragraph.closest("li, table")) {continue;}
        const alone = Array.from(paragraph.childNodes).every((child) => child === anchor || !child.textContent?.trim());
        if (!alone) {continue;}
        const embed = element.ownerDocument.createElement("div");
        embed.setAttribute("data-note-embed", "");
        embed.setAttribute("data-target", anchor.getAttribute("data-obsidian-target") ?? "");
        for (const name of ["subpath", "alias"]) {
            const value = anchor.getAttribute(`data-obsidian-${name}`);
            if (value) {embed.setAttribute(`data-${name}`, value);}
        }
        paragraph.replaceWith(embed);
    }
}

const attribute = (name: string) => ({
    default: null,
    parseHTML: (element: HTMLElement) => element.getAttribute(`data-${name}`),
    renderHTML: (attributes: Record<string, unknown>) =>
        attributes[name] ? { [`data-${name}`]: attributes[name] } : {},
});

export const NoteEmbed = Node.create({
    name: "noteEmbed",
    // Its input rule must run before the one that makes an inline mention.
    priority: 200,
    group: "block",
    atom: true,
    draggable: true,

    addAttributes() {
        return { target: attribute("target"), subpath: attribute("subpath"), alias: attribute("alias") };
    },

    parseHTML() {
        return [{ tag: "div[data-note-embed]" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["div", mergeAttributes(HTMLAttributes, { "data-note-embed": "" })];
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: any) {
                    const { target, subpath, alias } = node.attrs;
                    if (!target) {return;}
                    state.write(formatObsidianLink({ embed: true, target, subpath, alias }));
                    state.closeBlock(node);
                },
                parse: { updateDOM: liftEmbeds },
            },
        };
    },

    addInputRules() {
        return [
            new InputRule({
                find: /^!\[\[([^\]\n]+)\]\]$/,
                handler: ({ state, range, match }) => {
                    const $from = state.doc.resolve(range.from);
                    const body = match[1] ?? "";
                    const parsed = parseObsidianLinkBody(body, true);
                    if ($from.depth !== 1 || range.from !== $from.start() || isAttachment(parsed.target)) {return null;}
                    const embed = this.type.create({ target: parsed.target, subpath: parsed.subpath, alias: parsed.alias });
                    state.tr.replaceWith($from.before(), $from.after(), embed);
                    return undefined;
                },
            }),
        ];
    },

    addProseMirrorPlugins() {
        const type = this.type;
        return [
            new Plugin({
                props: {
                    // A note that starts with an embed opens with it selected. Typing must not replace it.
                    handleTextInput(view, from, to, text) {
                        const { selection, schema, tr } = view.state;
                        const paragraph = schema.nodes.paragraph;
                        if (!paragraph || !(selection instanceof NodeSelection) || selection.node.type !== type) {return false;}
                        // The caret may already be elsewhere while the state still holds the embed.
                        if (from !== selection.from || to !== selection.to) {return false;}
                        tr.insert(selection.to, paragraph.create(null, schema.text(text)));
                        tr.setSelection(TextSelection.create(tr.doc, selection.to + 1 + text.length));
                        view.dispatch(tr.scrollIntoView());
                        return true;
                    },
                },
            }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(NoteEmbedView);
    },
});

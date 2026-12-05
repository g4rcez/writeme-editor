import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import type { ComponentType, ReactNode } from "react";
import { getEditorAllNotes } from "@/lib/editor-storage";
import { innerUrl } from "@/lib/encoding";
import { createNoteLinkPreview, findMentionNote, LinkPreview, NoteMentionPreview } from "./link-preview";
import { useNoteContents } from "@/lib/note-contents";
import { useGlobalStore } from "@/store/global.store";
import { isNoteStub, type Note } from "@/store/note";

type LinkRendererProps = {
    href: string;
    title?: string;
    className?: string;
    children: ReactNode;
};

type LinkRenderer = ComponentType<LinkRendererProps>;

const DefaultLink = ({ href, title, className, children }: LinkRendererProps) => (
    <a data-component="default-link" href={href} title={title} className={className}>
        {children}
    </a>
);

export const MentionNodeView = (props: NodeViewProps) => {
    const id = getStringAttribute(props.node.attrs.id);
    const label = getStringAttribute(props.node.attrs.label);
    const path = getStringAttribute(props.node.attrs.path);
    const obsidianTarget = getStringAttribute(props.node.attrs.obsidianTarget);
    const obsidianSubpath = getStringAttribute(props.node.attrs.obsidianSubpath);
    const obsidianAlias = getStringAttribute(props.node.attrs.obsidianAlias);
    const obsidianEmbed = Boolean(props.node.attrs.obsidianEmbed);
    const href = path || innerUrl(`/note/${id}`, "mention");
    const title = label || id;
    const isFileReference = id.startsWith("file:");
    const notes = getEditorAllNotes(props.editor);
    const target = { id, label, path: href, target: `${obsidianTarget}${obsidianSubpath}` };
    const listed = findMentionNote(notes, target);
    const [current] = useGlobalStore((state): Note | undefined => state.notes.find((note) => note.id === listed?.id));
    // the hover card shows the start of the linked note
    useNoteContents(current && isNoteStub(current) ? [current.id] : false);
    const preview = createNoteLinkPreview(current ? [current] : notes, target, title);
    const LinkComp: LinkRenderer = props.extension.options.linkRenderer ?? DefaultLink;
    const trigger = isFileReference ? (
        <span className="mention">{title}</span>
    ) : (
        <LinkComp href={href} title={`writeme-mention:${id}`} className="mention">
            {title}
        </LinkComp>
    );

    return (
        <NodeViewWrapper
            as="span"
            data-id={id}
            data-path={href}
            data-label={label}
            data-obsidian-link={obsidianTarget || obsidianSubpath ? "true" : undefined}
            data-obsidian-target={obsidianTarget || undefined}
            data-obsidian-subpath={obsidianSubpath || undefined}
            data-obsidian-alias={obsidianAlias || undefined}
            data-obsidian-embed={obsidianEmbed ? "true" : undefined}
            data-link-text={title}
            data-link-url={href}
            className="mention-node"
            data-type="mention"
            contentEditable={false}
        >
            {isFileReference ? trigger : (
                <LinkPreview trigger={trigger}>
                    <NoteMentionPreview preview={preview} />
                </LinkPreview>
            )}
        </NodeViewWrapper>
    );
};

const getStringAttribute = (value: unknown): string => {
    return typeof value === "string" ? value : "";
};

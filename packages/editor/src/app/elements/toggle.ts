import { type Editor, getHTMLFromFragment, mergeAttributes, Node } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { type EditorState, Selection, TextSelection, type Transaction } from "@tiptap/pm/state";

/** Plain text stays as typed, so a hand-written `A & B` is not rewritten. Formatting is kept as HTML. */
function summaryMarkdown(summary: ProseMirrorNode): string {
    let isPlain = true;
    summary.forEach((child) => {
        isPlain &&= child.isText && child.marks.length === 0;
    });
    if (isPlain) {return summary.textContent.replaceAll(/&(?=#?\w+;)/g, "&amp;").replaceAll("<", "&lt;");}
    return getHTMLFromFragment(summary.content, summary.type.schema);
}

/** The body of a `<details>` element goes into one container, and the newlines between its tags are not content. */
function wrapDetailsContent(element: HTMLElement): void {
    for (const details of element.querySelectorAll("details")) {
        const content = element.ownerDocument.createElement("div");
        content.setAttribute("data-toggle-content", "");
        let summary: Element | null = null;
        for (const child of Array.from(details.childNodes)) {
            if (child.nodeName === "SUMMARY") {
                summary = child as Element;
            } else if (child.nodeName === "DIV" && (child as Element).hasAttribute("data-toggle-content")) {
                content.append(...child.childNodes);
                child.remove();
            } else if (child.nodeType !== window.Node.TEXT_NODE || child.textContent?.trim()) {
                content.append(child);
            } else {
                child.remove();
            }
        }
        if (!summary) {summary = element.ownerDocument.createElement("summary");}
        if (!content.firstChild) {content.append(element.ownerDocument.createElement("p"));}
        details.replaceChildren(summary, content);
    }
}

type ToggleAt = { node: ProseMirrorNode; pos: number; depth: number };

function findToggle(state: EditorState): ToggleAt | null {
    const { $from } = state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
        const node = $from.node(depth);
        if (node.type.name === "toggle") {return { node, pos: $from.before(depth), depth };}
    }
    return null;
}

/** The position inside the first textblock of the body, opening the toggle so that the caret shows. */
function enterContent(tr: Transaction, toggle: ToggleAt): Transaction {
    const contentStart = toggle.pos + 1 + toggle.node.firstChild!.nodeSize;
    tr.setNodeAttribute(toggle.pos, "open", true);
    return tr.setSelection(Selection.findFrom(tr.doc.resolve(contentStart), 1, true)!).scrollIntoView();
}

export const ToggleSummary = Node.create({
    name: "toggleSummary",
    content: "inline*",
    defining: true,
    selectable: false,

    parseHTML() {
        return [{ tag: "summary" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["summary", HTMLAttributes, 0];
    },

    addKeyboardShortcuts() {
        return {
            Enter: () => {
                const { state, view } = this.editor;
                const toggle = findToggle(state);
                if (!toggle || state.selection.$from.parent.type !== this.type) {return false;}
                view.dispatch(enterContent(state.tr, toggle));
                return true;
            },
            ArrowDown: () => {
                const { state, view } = this.editor;
                const toggle = findToggle(state);
                if (!toggle || toggle.node.attrs.open || state.selection.$from.parent.type !== this.type) {return false;}
                const after = Selection.findFrom(state.doc.resolve(toggle.pos + toggle.node.nodeSize), 1, true);
                if (!after) {return false;}
                view.dispatch(state.tr.setSelection(after).scrollIntoView());
                return true;
            },
            // At the start of the summary the toggle gives its text and body back as ordinary blocks.
            Backspace: () => {
                const { state, view } = this.editor;
                const toggle = findToggle(state);
                const { $from, empty } = state.selection;
                if (!toggle || !empty || $from.parent.type !== this.type || $from.parentOffset > 0) {return false;}
                const summary = toggle.node.firstChild!;
                const body = toggle.node.lastChild!.content;
                const paragraph = state.schema.nodes.paragraph!.create(null, summary.content);
                const isEmptyBody = body.childCount === 1 && body.firstChild!.content.size === 0;
                const blocks = isEmptyBody ? [paragraph] : [paragraph, ...body.content];
                const tr = state.tr.replaceWith(toggle.pos, toggle.pos + toggle.node.nodeSize, blocks);
                view.dispatch(tr.setSelection(TextSelection.create(tr.doc, toggle.pos + 1)).scrollIntoView());
                return true;
            },
        };
    },
});

export const ToggleContent = Node.create({
    name: "toggleContent",
    content: "block+",
    defining: true,
    selectable: false,

    parseHTML() {
        return [{ tag: "div[data-toggle-content]" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["div", mergeAttributes(HTMLAttributes, { "data-toggle-content": "" }), 0];
    },
});

export const Toggle = Node.create({
    name: "toggle",
    group: "block",
    content: "toggleSummary toggleContent",
    defining: true,

    addAttributes() {
        return {
            open: {
                default: false,
                parseHTML: (element) => element.hasAttribute("open"),
                renderHTML: (attributes) => (attributes.open ? { open: "" } : {}),
            },
        };
    },

    parseHTML() {
        return [{ tag: "details" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["details", HTMLAttributes, 0];
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: ProseMirrorNode) {
                    // Blank lines around the body make other readers, and this editor, parse it as markdown.
                    state.write(node.attrs.open ? "<details open>" : "<details>");
                    state.ensureNewLine();
                    state.write(`<summary>${summaryMarkdown(node.firstChild!)}</summary>`);
                    state.closeBlock(node);
                    state.renderContent(node.lastChild!);
                    state.write("</details>");
                    state.closeBlock(node);
                },
                parse: { updateDOM: wrapDetailsContent },
            },
        };
    },

    addNodeView() {
        return ({ node, editor, getPos }) => {
            const dom = document.createElement("div");
            dom.className = "writeme-toggle";
            const button = document.createElement("button");
            button.type = "button";
            button.contentEditable = "false";
            button.setAttribute("aria-label", "Show or hide the content");
            button.textContent = "▸";
            const contentDOM = document.createElement("div");
            contentDOM.className = "writeme-toggle-body";
            dom.append(button, contentDOM);

            let current = node;
            const show = () => {
                dom.dataset.open = String(Boolean(current.attrs.open));
                button.setAttribute("aria-expanded", String(Boolean(current.attrs.open)));
            };
            const flip = () => {
                const pos = getPos();
                if (pos === undefined) {return;}
                const open = !current.attrs.open;
                if (!editor.isEditable) {
                    current = current.type.create({ ...current.attrs, open }, current.content);
                    show();
                    return;
                }
                const tr = editor.state.tr.setNodeAttribute(pos, "open", open);
                const { from } = tr.selection;
                const bodyStart = pos + 1 + current.firstChild!.nodeSize;
                // A caret left in the hidden body would type where nothing shows.
                if (!open && from > bodyStart && from < pos + current.nodeSize) {
                    tr.setSelection(TextSelection.create(tr.doc, bodyStart - 1));
                }
                editor.view.dispatch(tr);
            };
            const keepFocus = (event: MouseEvent) => event.preventDefault();
            button.addEventListener("mousedown", keepFocus);
            button.addEventListener("click", flip);
            show();

            return {
                dom,
                contentDOM,
                update: (next) => {
                    if (next.type !== current.type) {return false;}
                    current = next;
                    show();
                    return true;
                },
                stopEvent: (event) => event.target === button,
                ignoreMutation: (mutation) => mutation.type !== "selection" && !contentDOM.contains(mutation.target),
            };
        };
    },
});

/** Turns the current paragraph into the title of a new, open toggle. */
export function insertToggle(editor: Editor): boolean {
    const { state, view } = editor;
    const { $from } = state.selection;
    if ($from.parent.type.name !== "paragraph") {return false;}
    const { toggle, toggleSummary, toggleContent, paragraph } = state.schema.nodes;
    const node = toggle!.create({ open: true }, [
        toggleSummary!.create(null, $from.parent.content),
        toggleContent!.create(null, paragraph!.create()),
    ]);
    const from = $from.before();
    const tr = state.tr.replaceRangeWith(from, $from.after(), node);
    const summaryEnd = from + 2 + $from.parent.content.size;
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, summaryEnd)).scrollIntoView());
    view.focus();
    return true;
}

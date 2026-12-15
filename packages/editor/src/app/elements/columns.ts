import { type Editor, mergeAttributes, Node } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Selection, TextSelection } from "@tiptap/pm/state";

type ColumnAt = { columns: ProseMirrorNode; columnsPos: number; index: number; column: ProseMirrorNode; depth: number };

function findColumn(editor: Editor): ColumnAt | null {
    const { $from } = editor.state.selection;
    for (let depth = $from.depth; depth > 1; depth--) {
        if ($from.node(depth).type.name !== "column") {continue;}
        return {
            column: $from.node(depth),
            columns: $from.node(depth - 1),
            columnsPos: $from.before(depth - 1),
            index: $from.index(depth - 1),
            depth,
        };
    }
    return null;
}

const isEmptyColumn = (column: ProseMirrorNode): boolean =>
    column.childCount === 1 && column.firstChild!.isTextblock && column.firstChild!.content.size === 0;

/** Lists, tasks and tables use Tab themselves. */
const usesTab = (editor: Editor): boolean =>
    ["listItem", "taskItem", "table", "codeBlock"].some((name) => editor.isActive(name));

function moveToColumn(editor: Editor, step: 1 | -1): boolean {
    const at = findColumn(editor);
    if (!at || usesTab(editor)) {return false;}
    const target = at.index + step;
    if (target < 0 || target >= at.columns.childCount) {return false;}
    let pos = at.columnsPos + 1;
    for (let index = 0; index < target; index++) {pos += at.columns.child(index).nodeSize;}
    const { state, view } = editor;
    view.dispatch(state.tr.setSelection(Selection.findFrom(state.doc.resolve(pos), 1, true)!).scrollIntoView());
    return true;
}

/** Backspace in an empty column removes it. With one column left, its content takes the place of the block. */
function removeEmptyColumn(editor: Editor): boolean {
    const at = findColumn(editor);
    const { selection } = editor.state;
    if (!at || !selection.empty || selection.$from.parentOffset > 0 || !isEmptyColumn(at.column)) {return false;}
    const rest = [...at.columns.content.content].filter((_, index) => index !== at.index);
    const replacement = rest.length > 1 ? at.columns.type.create(null, rest) : rest[0]!.content;
    const { state, view } = editor;
    const tr = state.tr.replaceWith(at.columnsPos, at.columnsPos + at.columns.nodeSize, replacement);
    const near = tr.doc.resolve(Math.min(selection.from, tr.doc.content.size));
    view.dispatch(tr.setSelection(Selection.near(near, -1)).scrollIntoView());
    return true;
}

export function insertColumns(editor: Editor, count: 2 | 3): boolean {
    const { state, view } = editor;
    const { $from } = state.selection;
    if ($from.parent.type.name !== "paragraph" || findColumn(editor)) {return false;}
    const { columns, column, paragraph } = state.schema.nodes;
    // The text of the current paragraph starts the first column.
    const node = columns!.create(
        null,
        Array.from({ length: count }, (_, index) =>
            column!.create(null, paragraph!.create(null, index === 0 ? $from.parent.content : null)),
        ),
    );
    const from = $from.before();
    const tr = state.tr.replaceRangeWith(from, $from.after(), node);
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + 3 + $from.parent.content.size)).scrollIntoView());
    view.focus();
    return true;
}

export const Column = Node.create({
    name: "column",
    content: "block+",
    isolating: true,

    parseHTML() {
        return [{ tag: "div[data-column]" }];
    },

    renderHTML({ HTMLAttributes }) {
        return ["div", mergeAttributes(HTMLAttributes, { "data-column": "" }), 0];
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: ProseMirrorNode) {
                    state.write("<div data-column>");
                    state.closeBlock(node);
                    state.renderContent(node);
                    state.write("</div>");
                    state.closeBlock(node);
                },
                parse: {},
            },
        };
    },

    addKeyboardShortcuts() {
        return {
            Tab: () => moveToColumn(this.editor, 1),
            "Shift-Tab": () => moveToColumn(this.editor, -1),
            Backspace: () => removeEmptyColumn(this.editor),
        };
    },
});

export const Columns = Node.create({
    name: "columns",
    group: "block",
    content: "column{2,3}",
    defining: true,

    parseHTML() {
        return [{ tag: "div[data-columns]" }];
    },

    renderHTML({ node, HTMLAttributes }) {
        return ["div", mergeAttributes(HTMLAttributes, { "data-columns": String(node.childCount) }), 0];
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: ProseMirrorNode) {
                    // Other markdown readers show the columns one after the other.
                    state.write(`<div data-columns="${node.childCount}">`);
                    state.closeBlock(node);
                    state.renderContent(node);
                    state.write("</div>");
                    state.closeBlock(node);
                },
                parse: {},
            },
        };
    },
});

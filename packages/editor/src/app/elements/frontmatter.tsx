import type { BundledLanguage } from "shiki";
import { negate } from "@g4rcez/components";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretUpIcon } from "@phosphor-icons/react/dist/csr/CaretUp";
import { GearIcon } from "@phosphor-icons/react/dist/csr/Gear";
import { CodeIcon } from "@phosphor-icons/react/dist/csr/Code";
import { ListBulletsIcon } from "@phosphor-icons/react/dist/csr/ListBullets";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { mergeAttributes, Node, NodeViewContent, ReactNodeViewRenderer } from "@tiptap/react";
import { useEffect, useMemo, useState } from "react";
import * as YAML from "yaml";
import { addFrontmatterToEditor } from "@/app/frontmatter";
import { getEditorNote } from "@/lib/editor-storage";
import { isEditableYaml, mergeFrontmatterMetadata } from "@/lib/properties";
import { globalDispatch, globalState } from "@/store/global.store";
import { getThemeForMode, ShikiPlugin, CodeBlockFrame } from "./code-block";
import { PropertiesForm } from "./properties-form";

const FRONTMATTER_ID = "frontmatter-block";

const FRONTMATTER_BUTTON_ID = `${FRONTMATTER_ID}-button`;

const FrontmatterView = (props: any) => {
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [showSource, setShowSource] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { node, editor, getPos } = props;
    const content = node.textContent;
    const showForm = !showSource && isEditableYaml(content);
    const [autoFocus] = useState(() => content === "");

    useEffect(() => {
        // The YAML is hidden behind the form, so a caret that moves into it shows the source instead of typing blind.
        const revealSource = () => {
            const pos = getPos();
            const current = editor.state.doc.nodeAt(pos);
            if (!current?.textContent || !editor.isFocused) {return;}
            const { from, to } = editor.state.selection;
            if (from > pos && to < pos + current.nodeSize) {setShowSource(true);}
        };
        editor.on("selectionUpdate", revealSource);
        return () => {
            editor.off("selectionUpdate", revealSource);
        };
    }, [editor, getPos]);

    useEffect(() => {
        try {
            const parsed = YAML.parse(content) || {};
            setError(null);
            const note = getEditorNote(editor);
            if (!note) {return;}
            const patch: Record<string, unknown> = {};
            if (parsed.title && typeof parsed.title === "string" && parsed.title !== note.title) {
                patch.title = parsed.title;
            }
            if (parsed.tags) {
                let newTags: Array<string> = [];
                if (Array.isArray(parsed.tags)) {
                    newTags = parsed.tags.map((t: any) => String(t).trim()).filter((t: string) => t.length > 0);
                } else if (typeof parsed.tags === "string") {
                    newTags = parsed.tags
                        .split(",")
                        .map((t: string) => t.trim())
                        .filter((t: string) => t.length > 0);
                }
                const currentTags = [...note.tags].sort().join(",");
                if ([...newTags].sort().join(",") !== currentTags) {patch.tags = newTags;}
            }
            const metadata = mergeFrontmatterMetadata(note.metadata, parsed);
            if (JSON.stringify(note.metadata || {}) !== JSON.stringify(metadata)) {patch.metadata = metadata;}
            if (Object.keys(patch).length > 0) {globalDispatch.syncNoteState({ ...note, ...patch } as any);}
        } catch (error_: any) {
            setError(error_.message);
        }
    }, [content, editor.storage.note]);

    const toggleCollapse = () => setIsCollapsed(negate);

    const convertToText = () => {
        const pos = getPos();
        const lines = `---\n${node.textContent}\n---`.split("\n");
        editor
            .chain()
            .focus()
            .command(({ tr, dispatch }: any) => {
                if (dispatch) {
                    const paragraphs = lines.map((line: string) =>
                        editor.schema.nodes.paragraph.create({}, line ? editor.schema.text(line) : undefined),
                    );
                    tr.replaceWith(pos, pos + node.nodeSize, paragraphs);
                }
                return true;
            })
            .run();
    };

    const replaceYaml = (yaml: string) => {
        if (yaml === node.textContent) {return;}
        const pos = getPos();
        const { tr, schema } = editor.state;
        editor.view.dispatch(tr.replaceWith(pos + 1, pos + node.nodeSize - 1, yaml ? schema.text(yaml) : []));
    };

    const toggleSource = () => setShowSource(negate);

    const metadataCount = useMemo(() => {
        try {
            return Object.keys(YAML.parse(content) || {}).length;
        } catch {
            return 0;
        }
    }, [content]);

    return (
        <CodeBlockFrame
            isTransparent
            id={FRONTMATTER_ID}
            isBodyVisible={!isCollapsed}
            lineCount={props.node.textContent.split("\n").length}
            header={
                <div className="flex justify-between items-center w-full border-t border-card-border">
                    <div className="flex gap-2 items-center py-2 px-4 max-sm:px-2 text-xs text-muted-foreground">
                        <GearIcon size={14} />
                        <span>Metadata ({metadataCount} keys)</span>
                        {error && <span className="ml-1 font-bold text-destructive">!</span>}
                    </div>
                    <div className="flex items-center">
                        <button
                            type="button"
                            onClick={convertToText}
                            title="Convert frontmatter to plain text"
                            className="py-2 px-4 max-sm:px-2 text-xs font-medium bg-transparent transition-colors text-muted-foreground hover:bg-muted/20 hover:text-foreground"
                        >
                            Convert to text
                        </button>
                        <button
                            type="button"
                            onClick={toggleSource}
                            className="flex gap-1 items-center py-2 px-4 max-sm:px-2 text-xs font-medium bg-transparent transition-colors text-muted-foreground hover:bg-muted/20 hover:text-foreground"
                        >
                            {showForm ? <CodeIcon size={14} /> : <ListBulletsIcon size={14} />}
                            {showForm ? "Source" : "Properties"}
                        </button>
                        <button
                            type="button"
                            onClick={toggleCollapse}
                            id={FRONTMATTER_BUTTON_ID}
                            className="flex gap-1 items-center py-2 px-4 max-sm:px-2 text-xs font-medium bg-transparent transition-colors text-muted-foreground hover:bg-muted/20 hover:text-foreground"
                        >
                            {isCollapsed ? <span>Expand</span> : <span>Collapse</span>}
                            {isCollapsed ? <CaretDownIcon size={14} /> : <CaretUpIcon size={14} />}
                        </button>
                    </div>
                </div>
            }
        >
            {showForm ? <PropertiesForm yaml={content} autoFocus={autoFocus} onChange={replaceYaml} /> : null}
            <NodeViewContent
                className={`font-mono whitespace-pre bg-transparent outline-none content is-editable code-content-renderer${showForm ? " hidden!" : ""}`}
            />
            {error && (
                <div className="flex gap-2 items-center mt-2 text-xs text-destructive">
                    <WarningCircleIcon size={14} />
                    <span>{error}</span>
                </div>
            )}
        </CodeBlockFrame>
    );
};

export const Frontmatter = Node.create({
    name: "frontmatter",
    group: "block",
    content: "text*",
    marks: "",
    code: true,
    defining: true,
    isolating: true,
    atom: false,

    addAttributes() {
        return {
            language: {
                default: "yaml",
            },
        };
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: any, node: any) {
                    state.write("---\n");
                    state.text(node.textContent, false);
                    state.write("\n---\n");
                    state.closeBlock(node);
                },
                parse: {
                    setup(marked: any) {
                        marked.use({
                            extensions: [
                                {
                                    name: "frontmatter",
                                    level: "block",
                                    start(src: string) {
                                        return src.startsWith("---") ? 0 : undefined;
                                    },
                                    tokenizer(src: string, tokens: Array<any>) {
                                        if (tokens.some((t: any) => t.type !== "space")) {return undefined;}
                                        const match = src.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
                                        if (match) {
                                            return {
                                                type: "frontmatter",
                                                raw: match[0],
                                                content: match[1],
                                            };
                                        }
                                        return undefined;
                                    },
                                    renderer(token: any) {
                                        return `<pre data-type="frontmatter" data-language="yaml"><code>${token.content}</code></pre>`;
                                    },
                                },
                            ],
                        });
                    },
                },
            },
        };
    },

    parseHTML() {
        return [
            {
                priority: 1000,
                preserveWhitespace: "full",
                tag: 'pre[data-type="frontmatter"]',
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            "pre",
            mergeAttributes(HTMLAttributes, {
                "data-type": "frontmatter",
                "data-language": "yaml",
            }),
            ["code", {}, 0],
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(FrontmatterView, {
            // Only the YAML is typed into. On a focused Android or iOS editor, React mounting the view otherwise reads as
            // an Enter key, which repeats forever.
            ignoreMutation: ({ mutation }) => {
                if (mutation.type === "selection") {return false;}
                if (mutation.type === "attributes") {return true;}
                const element = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
                return !element?.closest("[data-node-view-content-react]");
            },
        });
    },

    addKeyboardShortcuts() {
        return {
            "Mod-Alt-f": () => {
                const frontMatterBlock = document.getElementById(FRONTMATTER_ID);
                if (!frontMatterBlock) {addFrontmatterToEditor(this.editor);}
                const button = document.getElementById(FRONTMATTER_BUTTON_ID);
                if (button) {
                    button?.click();
                    button?.scrollIntoView();
                    return true;
                }
                return false;
            },
        };
    },

    addProseMirrorPlugins() {
        return [
            ShikiPlugin({
                name: this.name,
                renderBackground: false,
                defaultLanguage: "yaml" as BundledLanguage,
                getCurrentTheme: () => getThemeForMode(globalState().theme),
            }),
        ];
    },
});

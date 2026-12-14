import { readFileSync } from "node:fs";
import path from "node:path";
import { Editor } from "@tiptap/core";
import { Heading } from "@tiptap/extension-heading";
import { StarterKit } from "@tiptap/starter-kit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeadingNavigation } from "@/app/extensions/heading-navigation";

const DOC =
    "<p>intro</p><h1>One</h1><p>alpha</p><h2>Two</h2><p>beta</p><blockquote><h3>Nested</h3></blockquote><p>gamma</p><h2>Last</h2><p>end</p>";
let editor: Editor | null = null;

function mount(content = DOC): Editor {
    const container = document.createElement("div");
    container.id = "main-scroll-container";
    const element = document.createElement("div");
    container.append(element);
    document.body.append(container);
    editor = new Editor({
        element,
        extensions: [StarterKit.configure({ heading: false }), Heading.configure({ levels: [1, 2, 3, 4, 5, 6] }), HeadingNavigation],
        content,
    });
    return editor;
}

afterEach(() => {
    if (editor && !editor.isDestroyed) editor.destroy();
    editor = null;
    document.body.innerHTML = "";
});

function at(e: Editor, text: string, offset = 0): void {
    let found = -1;
    e.state.doc.descendants((node, pos) => {
        if (found < 0 && node.isTextblock && node.textContent === text) found = pos + 1 + offset;
    });
    e.commands.setTextSelection(found);
}

function press(e: Editor, key: "ArrowDown" | "ArrowUp"): void {
    e.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, altKey: true, ctrlKey: true, bubbles: true, cancelable: true }));
}

function expectAtHeading(e: Editor, text: string): void {
    const { $from, empty } = e.state.selection;
    expect([$from.parent.type.name, $from.parent.textContent, $from.parentOffset, empty]).toEqual(["heading", text, 0, true]);
}

const frames = () => new Promise((resolve) => setTimeout(resolve, 80));

describe("probe", () => {
    it("b: next from the first paragraph", () => {
        const e = mount();
        at(e, "intro");
        press(e, "ArrowDown");
        expectAtHeading(e, "One");
    });
    it("b: next from inside a heading skips to the following one", () => {
        const e = mount();
        at(e, "One", 1);
        press(e, "ArrowDown");
        expectAtHeading(e, "Two");
    });
    it("b: previous from body text", () => {
        const e = mount();
        at(e, "beta", 2);
        press(e, "ArrowUp");
        expectAtHeading(e, "Two");
    });
    it("b: previous from inside a heading", () => {
        const e = mount();
        at(e, "Two", 2);
        press(e, "ArrowUp");
        expectAtHeading(e, "One");
    });
    it("b: previous from the last paragraph", () => {
        const e = mount();
        at(e, "end");
        press(e, "ArrowUp");
        expectAtHeading(e, "Last");
    });
    it("b: named and enabled in the app editor", () => {
        expect(HeadingNavigation.name).toBe("headingNavigation");
        const used = ["extensions.tsx", "editor.tsx"].some((file) =>
            readFileSync(path.resolve(__dirname, "../app", file), "utf8")
                .split("\n")
                .some((line) => /\bHeadingNavigation\b/.test(line) && !/^\s*import\b/.test(line)),
        );
        expect(used).toBe(true);
    });
    it("s: no heading after keeps the selection", () => {
        const e = mount();
        at(e, "end", 1);
        const before = e.state.selection.from;
        press(e, "ArrowDown");
        expect(e.state.selection.from).toBe(before);
    });
    it("s: no heading before keeps the selection", () => {
        const e = mount();
        at(e, "intro", 2);
        const before = e.state.selection.from;
        press(e, "ArrowUp");
        expect(e.state.selection.from).toBe(before);
    });
    it("s: a document without headings is left alone", () => {
        const e = mount("<p>a</p><p>b</p>");
        at(e, "b");
        const before = e.state.selection.from;
        press(e, "ArrowDown");
        press(e, "ArrowUp");
        expect(e.state.selection.from).toBe(before);
    });
    it("s: reaches a heading nested in a blockquote", () => {
        const e = mount();
        at(e, "beta");
        press(e, "ArrowDown");
        expectAtHeading(e, "Nested");
    });
    it("s: scrolls the heading into view", async () => {
        const e = mount();
        at(e, "intro");
        e.view.coordsAtPos = () => ({ top: 5000, bottom: 5010, left: 0, right: 0 });
        const container = document.getElementById("main-scroll-container")!;
        const scrollIntoView = vi.fn();
        const scrollTo = vi.fn();
        window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
        container.scrollTo = scrollTo;
        let requested = false;
        e.on("transaction", ({ transaction }) => {
            requested ||= transaction.scrolledIntoView;
        });
        press(e, "ArrowDown");
        await frames();
        expect(requested || container.scrollTop > 0 || scrollIntoView.mock.calls.length > 0 || scrollTo.mock.calls.length > 0).toBe(true);
    });
    it("s: destroying the editor right after a jump does not throw", async () => {
        const errors: Array<unknown> = [];
        const onError = (event: ErrorEvent) => {
            errors.push(event.error);
            event.preventDefault();
        };
        window.addEventListener("error", onError);
        const e = mount();
        at(e, "intro");
        press(e, "ArrowDown");
        expectAtHeading(e, "One");
        e.destroy();
        await frames();
        window.removeEventListener("error", onError);
        expect(errors).toEqual([]);
    });
});

const LINE_ENDINGS_AT_END = /(?:\r?\n)+$/;

const comparable = (markdown: string): string => markdown.replaceAll("\r\n", "\n").replace(LINE_ENDINGS_AT_END, "");

/**
 * The rich editor writes Markdown without a final newline. This gives the serialised document the ending that the saved
 * note had, and returns the saved content itself when nothing but line endings differ, so there is nothing to write.
 */
export function withSavedEnding(saved: string, serialized: string): string {
    if (comparable(saved) === comparable(serialized)) {return saved;}
    const ending = saved.match(LINE_ENDINGS_AT_END)?.[0];
    return ending ? serialized.replace(LINE_ENDINGS_AT_END, "") + ending : serialized;
}

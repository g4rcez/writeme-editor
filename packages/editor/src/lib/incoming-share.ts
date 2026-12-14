import { isSafeHttpUrl } from "./read-it-later-library";

export type SharedLink = { url: string; title: string | null };

const SHARE_DEEP_LINK = /^writeme:\/\/share\/?(?:\?|$)/;
const LINK = /https?:\/\/[^\s<>"]+/g;

// Sentences end in punctuation and links come wrapped in parentheses; neither belongs to the address.
function trimPunctuation(link: string): string {
    const trimmed = link.replace(/[.,;:!?'\]]+$/, "");
    return trimmed.endsWith(")") && !trimmed.includes("(") ? trimPunctuation(trimmed.slice(0, -1)) : trimmed;
}

/** Apps share a link alone, after its title, or inside a sentence, so the link is picked out of the text. */
export function parseSharedLink({ text, subject }: { text: string; subject: string }): SharedLink | null {
    const links = text.match(LINK)?.map(trimPunctuation) ?? [];
    const url = links.find(isSafeHttpUrl);
    if (!url) {return null;}
    const words = text.replaceAll(LINK, " ").replaceAll(/\s+/g, " ").replaceAll(/^[\s\-–—|:(]+|[\s\-–—|:()]+$/g, "");
    const heading = subject.trim();
    const title = (heading && !isSafeHttpUrl(heading) ? heading : words) || null;
    return { url, title };
}

/** What a `writeme://share` link holds: a link, or null when nothing shared can be saved. Undefined for other links. */
export function readShareDeepLink(deepLink: string): SharedLink | null | undefined {
    if (!SHARE_DEEP_LINK.test(deepLink)) {return undefined;}
    const incoming = new URLSearchParams(deepLink.split("?")[1] ?? "");
    return parseSharedLink({ text: incoming.get("text") ?? "", subject: incoming.get("subject") ?? "" });
}

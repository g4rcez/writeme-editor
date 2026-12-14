import { ensureReadItLaterFrontmatter, isSafeHttpUrl } from "@/lib/read-it-later-library";
import { fetchReadItLaterUrl, parseReadItLaterHtml } from "@/lib/read-it-later-utils";
import { identifyDomain } from "@/lib/url-utils";
import { readItLaterHtmlToMarkdown } from "./read-it-later-content";

export type ReadItLaterDraft = {
    url: string;
    title: string;
    content: string;
    description: string | null;
    favicon: string | null;
    metadata: Record<string, unknown>;
};

export async function buildReadItLaterDraft(
    sourceUrl: string,
    theme: Parameters<typeof readItLaterHtmlToMarkdown>[1],
): Promise<ReadItLaterDraft> {
    if (!isSafeHttpUrl(sourceUrl)) {throw new Error("Use a valid HTTP or HTTPS URL.");}
    const video = identifyDomain(sourceUrl);
    if (video) {
        const videoUrl = video.url.replaceAll(/[()]/g, (character) => encodeURIComponent(character));
        return {
            url: video.url,
            title: "YouTube video",
            content: ensureReadItLaterFrontmatter(`![youtube](${videoUrl})\n`),
            description: null,
            favicon: null,
            metadata: { readItLaterSource: "youtube", videoId: video.id },
        };
    }
    const html = await fetchReadItLaterUrl(sourceUrl);
    const article = parseReadItLaterHtml(html, sourceUrl, window.location.origin);
    return {
        url: sourceUrl,
        title: article.title,
        content: ensureReadItLaterFrontmatter(readItLaterHtmlToMarkdown(article.html, theme)),
        description: article.description,
        favicon: article.favicon,
        metadata: { readItLaterSource: "web" },
    };
}

/** What is saved when the page cannot be read: the link itself. */
export function buildLinkOnlyDraft(sourceUrl: string): ReadItLaterDraft {
    return {
        url: sourceUrl,
        title: new URL(sourceUrl).hostname,
        content: ensureReadItLaterFrontmatter(`<${new URL(sourceUrl).href}>\n`),
        description: null,
        favicon: null,
        metadata: { readItLaterSource: "web" },
    };
}

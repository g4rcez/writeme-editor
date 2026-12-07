import type { MediaSource } from "@/store/ui.store";
import { isWorkspaceDocumentFile } from "@/types/workspace-files";

type Mime = { mediaType: MediaSource["type"]; mimeType: string };

export const MEDIA_EXTENSION_MAP = {
    ".bmp": { mediaType: "image", mimeType: "image/bmp" },
    ".gif": { mediaType: "image", mimeType: "image/gif" },
    ".mp4": { mediaType: "video", mimeType: "video/mp4" },
    ".ogg": { mediaType: "video", mimeType: "video/ogg" },
    ".png": { mediaType: "image", mimeType: "image/png" },
    ".jpg": { mediaType: "image", mimeType: "image/jpeg" },
    ".jpeg": { mediaType: "image", mimeType: "image/jpeg" },
    ".webm": { mediaType: "video", mimeType: "video/webm" },
    ".webp": { mediaType: "image", mimeType: "image/webp" },
    ".pdf": { mediaType: "pdf", mimeType: "application/pdf" },
    ".svg": { mediaType: "image", mimeType: "image/svg+xml" },
    ".mov": { mediaType: "video", mimeType: "video/quicktime" },
} satisfies Record<string, Mime>;

export type MediaExtension = keyof typeof MEDIA_EXTENSION_MAP;

export type FileKind =
    | { kind: "document" }
    | { kind: "json" }
    | ({ kind: "media" } & Mime)
    | { kind: "text" };

const EXTENSION_PATTERN = /\.[^./\\]+$/;

export function getFileExtension(filePath: string): string {
    return EXTENSION_PATTERN.exec(filePath)?.[0].toLowerCase() ?? "";
}

export function getMediaInfo(extension: string): Mime | null {
    return MEDIA_EXTENSION_MAP[extension.toLowerCase() as MediaExtension] ?? null;
}

/**
 * Decides how Writeme opens a file from its extension: markdown-like documents and plain text open as notes, JSON
 * opens as a JSON note, and images, videos and PDFs open in the media preview. Unknown extensions are plain text.
 */
export function classifyFile(filePath: string): FileKind {
    if (isWorkspaceDocumentFile(filePath)) {return { kind: "document" };}
    const extension = getFileExtension(filePath);
    if (extension === ".json") {return { kind: "json" };}
    const media = getMediaInfo(extension);
    if (media) {return { kind: "media", ...media };}
    return { kind: "text" };
}

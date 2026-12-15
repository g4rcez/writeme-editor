const NOTE_LINK = /^writeme:\/\/note\/([^/?#]+)$/;

export const noteCardLink = (noteId: string): string => `writeme://note/${encodeURIComponent(noteId)}`;

export function noteIdOfCard(link: string | null | undefined): string | null {
    const id = link ? NOTE_LINK.exec(link)?.[1] : undefined;
    return id ? decodeURIComponent(id) : null;
}

export const CARD_WIDTH = 360;
export const CARD_HEIGHT = 260;

type Box = { x: number; y: number; width?: number; height?: number; id?: string };

/** An Excalidraw embeddable that shows a note. Excalidraw fills in the other fields when it restores it. */
export function createNoteCard(noteId: string, { x, y, width = CARD_WIDTH, height = CARD_HEIGHT, id = crypto.randomUUID() }: Box) {
    return {
        type: "embeddable",
        id,
        x,
        y,
        width,
        height,
        link: noteCardLink(noteId),
        strokeColor: "#868e96",
        backgroundColor: "transparent",
        strokeWidth: 1,
        roughness: 0,
    };
}

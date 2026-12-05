import type { createAppRouter } from "./routes";

/** The window's router, for code that runs outside React such as ProseMirror plugins. */
export const routerRef: { current: ReturnType<typeof createAppRouter> | null } = { current: null };

export const MAX_RECENT_WORKSPACES = 8;

const withoutTrailingSeparator = (directory: string): string =>
    directory.length > 1 ? directory.replace(/[\\/]+$/u, "") || directory : directory;

/** The workspaces to remember after `directories` were used: those first, newest first, each once, and not too many. */
export function rememberWorkspaces(
    recent: ReadonlyArray<string>,
    ...directories: ReadonlyArray<string | null>
): Array<string> {
    const added = directories.filter((directory): directory is string => !!directory?.trim()).map(withoutTrailingSeparator);
    return [...new Set([...added.toReversed(), ...recent])].slice(0, MAX_RECENT_WORKSPACES);
}

/** The recent workspaces except the one that is open. */
export const otherWorkspaces = (recent: ReadonlyArray<string>, directory: string | null): Array<string> =>
    recent.filter((workspace) => workspace !== (directory ? withoutTrailingSeparator(directory) : null));

/** The name of the folder, which is what tells workspaces apart at a glance. */
export const workspaceName = (directory: string): string =>
    directory.split(/[\\/]/u).filter(Boolean).at(-1) ?? directory;

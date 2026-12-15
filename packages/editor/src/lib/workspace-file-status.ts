import { isElectron } from "@/lib/is-electron";
import { joinImportPath } from "@/lib/obsidian-import";

export type WorkspaceFileStatus = "checking" | "available" | "missing" | "outside-workspace" | "unavailable";

export const workspaceFileStatusKey = (directory: string | null, path: string): string => `${directory ?? ""}\u0000${path}`;

/** What `fs.statFile` said about a file, as a status. */
export function getWorkspaceFileStatus(result: unknown): WorkspaceFileStatus {
    if (
        result &&
        typeof result === "object" &&
        "success" in result &&
        result.success === true &&
        "exists" in result &&
        typeof result.exists === "boolean"
    ) {
        return result.exists ? "available" : "missing";
    }
    return "unavailable";
}

/** Asks the main process whether each referenced file exists in the workspace. Without a desktop app there is no answer. */
export async function loadWorkspaceFileStatuses(
    directory: string | null,
    paths: ReadonlyArray<string>,
): Promise<Record<string, WorkspaceFileStatus>> {
    if (!isElectron()) {return {};}
    const entries = await Promise.all(
        [...new Set(paths)].map(async (path) => {
            const key = workspaceFileStatusKey(directory, path);
            const filePath = directory ? joinImportPath(directory, path) : null;
            if (!filePath) {return [key, directory ? "outside-workspace" : "unavailable"] as const;}
            try {
                return [key, getWorkspaceFileStatus(await window.electronAPI.fs.statFile(filePath))] as const;
            } catch {
                return [key, "unavailable"] as const;
            }
        }),
    );
    return Object.fromEntries(entries);
}

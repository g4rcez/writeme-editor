import { useEffect, useState } from "react";
import { tildaDir } from "@/lib/file-utils";
import { isElectron } from "@/lib/is-electron";

/** The workspace folder with `~` in place of the home folder, or "Local notes" where there is no folder to show. */
export function useWorkspacePath(directory: string | null): string {
    const [path, setPath] = useState<string | null>(null);

    useEffect(() => {
        if (!isElectron()) {return;}
        let current = true;
        void window.electronAPI.env.getHome().then((home) => {
            if (current) {setPath(tildaDir(home, directory ?? home));}
        });
        return () => {
            current = false;
        };
    }, [directory]);

    return path ?? "Local notes";
}

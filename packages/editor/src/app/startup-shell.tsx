const line = "h-3 rounded-sm bg-muted";

/** What shows while storage loads: the outline of the window, so it does not stay blank. */
export function StartupShell({ compact }: { compact: boolean }) {
    return (
        <div aria-busy="true" aria-label="Loading Writeme" className="flex h-screen w-full bg-background" role="status">
            {!compact && (
                <div aria-hidden="true" className="hidden w-64 shrink-0 flex-col gap-4 border-r border-card-border p-4 md:flex">
                    <div className={`${line} w-2/3`} />
                    <div className={`${line} w-1/2`} />
                    <div className={`${line} w-3/4`} />
                </div>
            )}
            <div aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-4 p-8">
                <div className={`${line} w-1/3`} />
                <div className={`${line} w-3/4`} />
                <div className={`${line} w-2/3`} />
            </div>
        </div>
    );
}

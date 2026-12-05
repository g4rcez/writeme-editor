import { useNotification } from "@g4rcez/components";
import { lazy, Suspense, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { notificationRef } from "@/app/notification-ref";
import { registerHotkeys } from "@/lib/hotkeys";

// A quick note can link to any page. The full layout loads only if the user follows such a link.
const RootLayout = lazy(() => import("@/app/root-layout").then((m) => ({ default: m.RootLayout })));

const isQuickNotePath = (pathname: string): boolean => /^\/(?:quicknote|mathnote)(?:\/|$)/.test(pathname);

function QuickNoteShell() {
    notificationRef.current = useNotification();
    const navigate = useNavigate();

    useEffect(() => {
        document.documentElement.style.background = "transparent";
        document.body.style.background = "transparent";
    }, []);

    useEffect(
        () =>
            registerHotkeys([
                { hotkey: "Mod+W", options: { stopPropagation: true }, callback: () => window.close() },
                { hotkey: "Mod+,", callback: () => navigate("/settings") },
            ]),
        [navigate],
    );

    return (
        <div className="relative flex h-screen flex-col overflow-hidden rounded-none bg-background p-3 text-foreground ring-1 ring-border/40">
            <div className="quicknote-window-drag-strip" />
            <Suspense fallback={null}>
                <div className="flex h-full min-h-0 flex-1 flex-col">
                    <Outlet />
                </div>
            </Suspense>
        </div>
    );
}

/** The layout of the quick note and math note windows. */
export function QuickLayout() {
    const { pathname } = useLocation();
    if (isQuickNotePath(pathname)) {return <QuickNoteShell />;}
    return (
        <Suspense fallback={null}>
            <RootLayout />
        </Suspense>
    );
}

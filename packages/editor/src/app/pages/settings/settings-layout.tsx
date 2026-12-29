import { css } from "@g4rcez/components";
import { ListIcon } from "@phosphor-icons/react/dist/csr/List";
import type { JSX } from "react";
import { Outlet } from "react-router-dom";
import { usePhoneShell } from "@/app/hooks/use-is-compact";
import { createZustandCompatStore } from "@/store/zustand-compat";
import { SettingsNav } from "./settings-nav";

/** The drawer lives outside the page, because each Settings page is mounted again when the route changes. */
const useSectionsDrawer = createZustandCompatStore({ open: false }, (get) => ({
    toggle: () => ({ open: !get.state().open }),
}));

/**
 * The Settings pages with their own list of sections beside them. In a narrow window the list sits behind a button above
 * the page, and a phone shows the page alone.
 */
export default function SettingsLayout(): JSX.Element {
    const phone = usePhoneShell();
    const [{ open }, drawer] = useSectionsDrawer();

    if (phone) {return <Outlet />;}
    return (
        <div className="flex min-h-full w-full flex-col md:flex-row">
            <button
                type="button"
                aria-expanded={open}
                aria-controls="settings-sections"
                onClick={drawer.toggle}
                className="flex min-h-11 items-center gap-2 border-b border-border/50 px-4 text-sm text-muted-foreground md:hidden"
            >
                <ListIcon size={16} aria-hidden="true" />
                Settings sections
            </button>
            <aside
                id="settings-sections"
                aria-label="Settings navigation"
                className={css(
                    "shrink-0 overflow-y-auto border-b border-border/50 md:sticky md:top-0 md:block md:h-full md:max-h-screen md:w-60 md:self-start md:border-b-0 md:border-r",
                    open ? "block" : "hidden",
                )}
            >
                <SettingsNav />
            </aside>
            <div className="min-w-0 flex-1">
                <Outlet />
            </div>
        </div>
    );
}

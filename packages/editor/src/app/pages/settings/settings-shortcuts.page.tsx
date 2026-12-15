import { Button } from "@g4rcez/components";
import { useMemo, useState } from "react";
import { ShortcutSettingsControls } from "@/app/components/settings/settings-controls";
import type { AppCommand } from "@/app/keyboard/command-types";
import { availableAppCommands, commandTitle } from "@/app/keyboard/registry";
import { registerGlobalShortcuts, saveSettingsPatch } from "@/app/settings/save-settings-section";
import { useSettingsDraft } from "@/app/settings/use-settings-draft";
import { isElectron } from "@/lib/is-electron";
import { getTabNavigationHotkey } from "@/lib/keyboard-shortcuts";
import { uiDispatch } from "@/store/ui.store";
import { SettingsPageShell } from "./settings-page-shell";

type ReadonlyShortcut = {
    bind: string;
    title: string;
    description: string;
};

/** Shortcuts that no command owns. The editor and the tab bar handle them. */
const APP_SHORTCUT_REFERENCE: Array<ReadonlyShortcut> = [
    {
        bind: "mod+s",
        title: "Save current note",
        description: "Save the active editor immediately, including floating and quick notes.",
    },
    {
        bind: getTabNavigationHotkey("1-8", isElectron()),
        title: "Go to tab 1-8",
        description: "Switch directly to one of the first eight open tabs.",
    },
    {
        bind: getTabNavigationHotkey(9, isElectron()),
        title: "Go to last tab",
        description: "Switch directly to the last open tab.",
    },
];

const isTabNumberCommand = (command: AppCommand): boolean => command.id.startsWith("tabs.go-");

function getReadonlyShortcuts(): Array<ReadonlyShortcut> {
    const seen = new Set<string>();
    const commandShortcuts = availableAppCommands()
        .filter((command) => !isTabNumberCommand(command))
        .flatMap((command) =>
            (command.shortcuts ?? []).map((bind) => ({
                bind,
                title: commandTitle(command),
                description: command.description,
            })),
        );

    return [...APP_SHORTCUT_REFERENCE, ...commandShortcuts]
        .filter((shortcut) => {
            const key = `${shortcut.bind}:${shortcut.title}`;
            if (seen.has(key)) {return false;}
            seen.add(key);
            return true;
        })
        .toSorted((a, b) => a.bind.toLocaleLowerCase().localeCompare(b.bind.toLocaleLowerCase()));
}

function displayShortcut(bind: string): string {
    const isMac = navigator.platform.startsWith("Mac");
    return bind
        .split("+")
        .map((part) => {
            const key = part.toLocaleLowerCase();
            if (key === "mod") {return isMac ? "⌘" : "Ctrl";}
            if (key === "control" || key === "ctrl") {return "Ctrl";}
            if (key === "shift") {return isMac ? "⇧" : "Shift";}
            if (key === "alt") {return isMac ? "⌥" : "Alt";}
            if (key === "escape") {return isMac ? "Esc" : "Escape";}
            if (key === "tab") {return "Tab";}
            if (part.length === 1) {return part.toLocaleUpperCase();}
            return part;
        })
        .join(isMac ? "" : "+");
}

function ReadonlyShortcutRow({ shortcut }: { shortcut: ReadonlyShortcut }) {
    return (
        <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b border-border py-3 last:border-b-0">
            <div className="min-w-0">
                <span className="text-sm font-medium text-foreground">{shortcut.title}</span>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">{shortcut.description}</p>
            </div>
            <div className="max-w-36 text-right">
                <kbd className="break-words font-mono text-xs leading-5 text-foreground">
                    {displayShortcut(shortcut.bind)}
                </kbd>
            </div>
        </li>
    );
}

function ReadonlyShortcutList({ shortcuts }: { shortcuts: Array<ReadonlyShortcut> }) {
    return (
        <section className="mt-8" aria-labelledby="available-shortcuts-heading">
            <div className="mb-2 max-w-2xl">
                <h2 id="available-shortcuts-heading" className="text-sm font-semibold text-foreground">
                    Available shortcuts
                </h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    These built-in shortcuts are available in the app and are shown here for reference only.
                </p>
            </div>
            <ul>
                {shortcuts.map((shortcut) => (
                    <ReadonlyShortcutRow key={`${shortcut.bind}-${shortcut.title}`} shortcut={shortcut} />
                ))}
            </ul>
        </section>
    );
}

export default function SettingsShortcutsPage() {
    const { settings, patchSettings } = useSettingsDraft();
    const readonlyShortcuts = useMemo(() => getReadonlyShortcuts(), []);
    const [saving, setSaving] = useState(false);

    const onSave = async () => {
        if (!settings) {return;}
        setSaving(true);
        try {
            await saveSettingsPatch({
                quickNoteShortcut: settings.quickNoteShortcut,
                mathNoteShortcut: settings.mathNoteShortcut,
                floatingEditorShortcut: settings.floatingEditorShortcut,
            });
            const success = await registerGlobalShortcuts(settings);
            if (success) {
                uiDispatch.setAlert({
                    open: true,
                    message: "Shortcut settings saved.",
                    type: "success",
                });
            }
        } finally {
            setSaving(false);
        }
    };

    if (!settings)
        {return (
            <p role="status" className="text-sm text-muted-foreground">
                Loading settings...
            </p>
        );}

    return (
        <SettingsPageShell
            title="Shortcuts"
            description="Edit the global shortcuts that open quick capture and floating editor windows."
            actions={
                <Button size="small" disabled={saving} onClick={onSave}>
                    {saving ? "Saving..." : "Save Shortcuts"}
                </Button>
            }
        >
            <ShortcutSettingsControls settings={settings} onPatch={patchSettings} />
            <ReadonlyShortcutList shortcuts={readonlyShortcuts} />
        </SettingsPageShell>
    );
}

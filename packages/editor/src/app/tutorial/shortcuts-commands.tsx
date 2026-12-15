import { Input, Modal } from "@g4rcez/components";
import { type ChangeEvent, useMemo, useState } from "react";
import { mapShortcutOS } from "@/app/elements/shortcut-items";
import { isElectron } from "@/lib/is-electron";
import { useGlobalStore } from "@/store/global.store";
import { SettingsService } from "@/store/settings";
import { type CommandReferenceItem, getCommandReference } from "./command-reference";

function CommandReferenceRow({ item }: { item: CommandReferenceItem }) {
    const trigger = item.category === "Keyboard" ? mapShortcutOS(item.trigger) : item.trigger;

    return (
        <li className="flex flex-col gap-3 border-b border-card-border py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {item.category}
                    </span>
                    <span className="text-xs text-muted-foreground">{item.context}</span>
                </div>
                <p className="text-sm text-foreground">{item.description}</p>
            </div>
            <kbd className="w-fit shrink-0 rounded border border-border bg-background px-3 py-2 font-mono text-sm text-foreground sm:max-w-72">
                {trigger}
            </kbd>
        </li>
    );
}

/** The items that have every word of the query in their keys, description, category or context. */
export function filterCommandReference(
    items: ReadonlyArray<CommandReferenceItem>,
    query: string,
): Array<CommandReferenceItem> {
    const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
    if (words.length === 0) {return [...items];}
    return items.filter((item) => {
        const text = `${item.trigger} ${item.description} ${item.category} ${item.context}`.toLowerCase();
        return words.every((word) => text.includes(word));
    });
}

export function ShortcutsCommands() {
    const [state, dispatch] = useGlobalStore();
    const [query, setQuery] = useState("");
    const commands = useMemo(
        () => getCommandReference({ isDesktopApp: isElectron(), settings: SettingsService.load() }),
        [state.help],
    );
    const shown = useMemo(() => filterCommandReference(commands, query), [commands, query]);

    return (
        <Modal
            type="dialog"
            className="max-w-4xl"
            title="All shortcuts and commands"
            open={state.help}
            onChange={dispatch.help}
        >
            <Input
                autoFocus
                hiddenLabel
                value={query}
                title="Search shortcuts and commands"
                placeholder="Search shortcuts and commands…"
                onChange={(event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
            />
            {shown.length === 0 ? <p className="py-6 text-sm text-muted-foreground">Nothing matches.</p> : null}
            <ul aria-label="Shortcuts and commands" className="flex flex-col">
                {shown.map((item, index) => (
                    <CommandReferenceRow
                        key={`${item.category}-${item.context}-${item.trigger}-${index}`}
                        item={item}
                    />
                ))}
            </ul>
        </Modal>
    );
}

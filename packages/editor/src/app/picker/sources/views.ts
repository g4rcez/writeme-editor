import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";

export const viewsSource: PickerSource = {
    id: "views",
    label: "Views",
    dialogName: "Views",
    placeholder: "Find a View…",
    empty: (_query, env) => (env.data.loaded ? "No Views yet. Filter the notes list and save the filters as a View." : "Loading Views…"),
    items(query, env) {
        const { navigate } = env.commandContext;
        const items: Array<PickerItem> = env.data.views.map((view) => ({
            id: `view:${view.id}`,
            title: view.title,
            subtitle: view.query || undefined,
            tag: view.viewType,
            run: () => navigate(`/views/${view.id}`),
        }));
        return fuzzyFilter(items, query);
    },
};

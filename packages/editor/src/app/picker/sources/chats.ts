import { Dates } from "@/lib/dates";
import { supportsAI } from "@/lib/platform";
import { globalDispatch, globalState } from "@/store/global.store";
import type { PickerItem, PickerSource } from "../types";
import { fuzzyFilter } from "./fuzzy-filter";
import { reportFailure } from "./notify";

export const chatsSource: PickerSource = {
    id: "chats",
    label: "Chats",
    dialogName: "AI chats",
    placeholder: "Find a chat…",
    empty: () => (supportsAI() ? "No chats yet." : "AI chat is not available here."),
    items(query, env) {
        if (!supportsAI()) {return [];}
        const { navigate } = env.commandContext;
        const open = async (chatId: string): Promise<void> => {
            await globalDispatch.addAiChatTab(chatId);
            navigate(`/chat?chatId=${encodeURIComponent(chatId)}`);
        };
        const created: PickerItem = {
            id: "new-chat",
            title: "New chat",
            tag: "New",
            run: async () => {
                try {
                    const { createWorkspaceAiChat } = await import("@/app/ai/create-ai-chat");
                    await open((await createWorkspaceAiChat(globalState().directory)).id);
                } catch (error) {
                    reportFailure(error, "Could not start a chat.");
                }
            },
        };
        const items: Array<PickerItem> = env.data.chats
            .toSorted((left, right) => new Date(right.updatedAt ?? right.createdAt).getTime() - new Date(left.updatedAt ?? left.createdAt).getTime())
            .map((chat) => ({
                id: `chat:${chat.id}`,
                title: chat.title?.trim() || "New Chat",
                tag: Dates.yearMonthDay(new Date(chat.updatedAt ?? chat.createdAt)),
                run: () => open(chat.id),
            }));
        return [...fuzzyFilter([created], query), ...fuzzyFilter(items, query)];
    },
};

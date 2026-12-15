import { Checkbox, Input, Select, Textarea } from "@g4rcez/components";
import { ArrowSquareOutIcon } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { type ChangeEvent, type FocusEvent, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { findCompatibleNote } from "@/lib/note-lookup";
import { formatPropertyValue, type PropertyType, toPropertyValue } from "@/lib/properties";
import { useGlobalStore } from "@/store/global.store";

type Props = {
    name: string;
    type: PropertyType;
    value: unknown;
    options: Array<string>;
    onChange: (value: unknown) => void;
};

const NATIVE_INPUT: Partial<Record<PropertyType, "date" | "datetime-local">> = { date: "date", datetime: "datetime-local" };

export const PropertyInput = ({ name, type, value, options, onChange }: Props) => {
    // The text stays as typed while the input has focus: "4." and "a, " are not their YAML values yet.
    const [draft, setDraft] = useState<string | null>(null);
    const [state, dispatch] = useGlobalStore((current) => ({ notes: current.notes }));
    const listId = useId();
    const navigate = useNavigate();
    const text = draft ?? formatPropertyValue(type, value);
    const label = `${name} value`;

    const commit = (next: string) => {
        setDraft(next);
        onChange(toPropertyValue(type, next));
    };
    const onInput = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        commit(event.target.value);
    const onCheck = (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.checked);
    const onBlur = (_: FocusEvent) => setDraft(null);

    if (type === "checkbox") {
        return <Checkbox size="tiny" aria-label={label} checked={value === true} onChange={onCheck} />;
    }

    if (type === "select") {
        const choices = [...new Set(["", ...options, text])];
        return (
            <Select
                hiddenLabel
                title={label}
                aria-label={label}
                value={text}
                container="w-full"
                options={choices.map((choice) => ({ value: choice, label: choice || "—" }))}
                onChange={onInput}
            />
        );
    }

    if (type === "multiline" || type === "object") {
        return (
            <Textarea aria-label={label} title={label} value={text} onChange={onInput} onBlur={onBlur} />
        );
    }

    const isLink = type === "link";
    const linked = isLink && text ? findCompatibleNote(state.notes, text) : undefined;
    const openLinked = async () => {
        if (!linked) {return;}
        await dispatch.selectNoteById(linked.id);
        navigate(`/note/${linked.id}`);
    };

    return (
        <div className="flex gap-1 items-center w-full">
            <Input
                hiddenLabel
                container="w-full"
                title={label}
                aria-label={label}
                type={NATIVE_INPUT[type] ?? "text"}
                inputMode={type === "number" ? "decimal" : undefined}
                list={isLink ? listId : undefined}
                value={text}
                onChange={onInput}
                onBlur={onBlur}
            />
            {isLink ? (
                <datalist id={listId}>
                    {state.notes.map((note) => (
                        <option key={note.id} value={note.title} />
                    ))}
                </datalist>
            ) : null}
            {linked ? (
                <button type="button" title={`Open ${linked.title}`} onClick={openLinked} className="p-1">
                    <ArrowSquareOutIcon size={14} />
                </button>
            ) : null}
        </div>
    );
};

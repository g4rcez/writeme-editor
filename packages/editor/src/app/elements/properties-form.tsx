import { Button, Input, Select } from "@g4rcez/components";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { TrashIcon } from "@phosphor-icons/react/dist/csr/Trash";
import { type ChangeEvent, type FocusEvent, type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { savePropertyType, usePropertyTypes } from "@/app/hooks/use-property-types";
import {
    convertPropertyValue,
    inferPropertyType,
    parseProperties,
    noteProperties,
    PROPERTY_TYPES,
    type PropertyRegistry,
    type PropertyType,
    removeProperty,
    renameProperty,
    setProperty,
    toPropertyValue,
} from "@/lib/properties";
import { useGlobalStore } from "@/store/global.store";
import { PropertyInput } from "./property-input";

const TYPE_LABELS: Record<PropertyType, string> = {
    text: "Text",
    number: "Number",
    date: "Date",
    datetime: "Date and time",
    checkbox: "Checkbox",
    list: "List",
    select: "Select",
    link: "Link to note",
    multiline: "Multiline",
    object: "Object",
};

const TYPE_OPTIONS = PROPERTY_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] }));

type RowProps = {
    name: string;
    value: unknown;
    yaml: string;
    registry: PropertyRegistry;
    onChange: (yaml: string) => void;
};

const PropertyRow = ({ name, value, yaml, registry, onChange }: RowProps) => {
    const type = inferPropertyType(name, value, registry);
    const options = registry[name]?.options ?? [];

    const onValue = (next: unknown) => onChange(setProperty(yaml, name, next));
    const onRemove = () => onChange(removeProperty(yaml, name));
    const onRename = (event: FocusEvent<HTMLInputElement>) => {
        const next = event.target.value.trim();
        const renamed = renameProperty(yaml, name, next);
        if (renamed === yaml) {
            event.target.value = name;
            return;
        }
        if (registry[name]) {savePropertyType(next, registry[name]);}
        onChange(renamed);
    };
    const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {event.currentTarget.blur();}
    };
    const onType = (event: ChangeEvent<HTMLSelectElement>) => {
        const next = event.target.value as PropertyType;
        // A list of choices starts from what the property holds now.
        const seed = next === "select" && options.length === 0 && typeof value === "string" && value ? [value] : options;
        savePropertyType(name, { type: next, options: seed });
        const converted = convertPropertyValue(value, type, next);
        if (converted !== value) {onChange(setProperty(yaml, name, converted));}
    };
    const onOptions = (event: FocusEvent<HTMLInputElement>) =>
        savePropertyType(name, { type, options: toPropertyValue("list", event.target.value) as Array<string> });

    return (
        <li className="grid grid-cols-[minmax(0,10rem)_8rem_minmax(0,1fr)_auto] gap-2 items-center max-sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
            <Input
                hiddenLabel
                key={name}
                container="w-full"
                title={`${name} name`}
                aria-label={`${name} name`}
                defaultValue={name}
                onBlur={onRename}
                onKeyDown={onEnter}
            />
            <Select
                hiddenLabel
                title={`${name} type`}
                aria-label={`${name} type`}
                value={type}
                options={TYPE_OPTIONS}
                onChange={onType}
            />
            <div className="flex flex-col gap-1 min-w-0 max-sm:order-last max-sm:col-span-3">
                <PropertyInput name={name} type={type} value={value} options={options} onChange={onValue} />
                {type === "select" ? (
                    <Input
                        hiddenLabel
                        key={options.join(",")}
                        container="w-full"
                        title={`${name} choices`}
                        aria-label={`${name} choices`}
                        placeholder="Choices, separated by commas"
                        defaultValue={options.join(", ")}
                        onBlur={onOptions}
                        onKeyDown={onEnter}
                    />
                ) : null}
            </div>
            <button
                type="button"
                title={`Delete ${name}`}
                aria-label={`Delete ${name}`}
                onClick={onRemove}
                className="p-1 text-muted-foreground hover:text-danger"
            >
                <TrashIcon size={14} />
            </button>
        </li>
    );
};

type FormProps = {
    yaml: string;
    autoFocus: boolean;
    onChange: (yaml: string) => void;
};

export const PropertiesForm = ({ yaml, autoFocus, onChange }: FormProps) => {
    const registry = usePropertyTypes();
    const [state] = useGlobalStore((current) => ({ notes: current.notes }));
    const [name, setName] = useState("");
    const [type, setType] = useState<PropertyType | "auto">("auto");
    const listId = useId();
    const nameRef = useRef<HTMLInputElement>(null);
    const properties = parseProperties(yaml);

    useEffect(() => {
        if (!autoFocus) {return;}
        // The command that added the block focuses the editor one frame later, so this waits for it.
        const timer = setTimeout(() => nameRef.current?.focus(), 50);
        return () => clearTimeout(timer);
    }, [autoFocus]);

    const knownKeys = useMemo(
        () => [...new Set([...Object.keys(registry), ...state.notes.flatMap((n) => Object.keys(noteProperties(n)))])],
        [registry, state.notes],
    );
    const unusedKeys = knownKeys.filter((key) => !Object.hasOwn(properties, key));

    const onName = (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value);
    const onType = (event: ChangeEvent<HTMLSelectElement>) => setType(event.target.value as PropertyType | "auto");
    const add = () => {
        const key = name.trim();
        if (!key || Object.hasOwn(properties, key)) {return;}
        const chosen = type === "auto" ? (registry[key]?.type ?? "text") : type;
        if (type !== "auto") {savePropertyType(key, { type, options: registry[key]?.options ?? [] });}
        onChange(setProperty(yaml, key, toPropertyValue(chosen, "")));
        setName("");
        setType("auto");
    };
    const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== "Enter") {return;}
        event.preventDefault();
        add();
    };

    return (
        <div contentEditable={false} className="flex flex-col gap-2 font-sans whitespace-normal">
            <ul className="flex flex-col gap-2 m-0! p-0! list-none!">
                {Object.entries(properties).map(([key, value]) => (
                    <PropertyRow key={key} name={key} value={value} yaml={yaml} registry={registry} onChange={onChange} />
                ))}
            </ul>
            <div className="flex flex-wrap gap-2 items-center">
                <Input
                    hiddenLabel
                    ref={nameRef}
                    title="New property name"
                    aria-label="New property name"
                    placeholder="Property name"
                    list={listId}
                    value={name}
                    onChange={onName}
                    onKeyDown={onEnter}
                />
                <datalist id={listId}>
                    {unusedKeys.map((key) => (
                        <option key={key} value={key} />
                    ))}
                </datalist>
                <Select
                    hiddenLabel
                    title="New property type"
                    aria-label="New property type"
                    value={type}
                    options={[{ value: "auto", label: "Automatic" }, ...TYPE_OPTIONS]}
                    onChange={onType}
                />
                <Button theme="ghost-muted" size="tiny" onClick={add}>
                    <PlusIcon size={14} />
                    Add property
                </Button>
            </div>
        </div>
    );
};

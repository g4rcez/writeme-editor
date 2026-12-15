import { Button, Input } from "@g4rcez/components";
import { ArrowLeftIcon, CodeIcon, FunnelIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { View, ViewColumn, ViewDisplayType } from "@/store/repositories/entities/view";
import { ViewBoard } from "@/app/components/views/view-board";
import { ViewCards } from "@/app/components/views/view-cards";
import { usePropertyFields } from "@/app/hooks/use-property-fields";
import { writeNoteProperty } from "@/app/hooks/write-note-property";
import { ColumnPicker } from "@/app/components/views/column-picker";
import { FilterBuilder } from "@/app/components/views/filter-builder";
import { QueryEditor } from "@/app/components/views/query-editor";
import { ViewTable } from "@/app/components/views/view-table";
import { useViewQuery } from "@/app/hooks/use-view-query";
import { parse } from "@/lib/views/parser";
import { astToFilterGroup, filterGroupToQueryString, type FilterGroup } from "@/lib/views/query-builder";
import { useGlobalStore } from "@/store/global.store";
import { repositories } from "@/store/repositories";

type Tab = "sql" | "filters";

const viewColumns = [{ field: "title", label: "Title" }];

const LAYOUTS: Array<{ value: ViewDisplayType; label: string }> = [
    { value: "table", label: "Table" },
    { value: "cards", label: "Cards" },
    { value: "kanban", label: "Board" },
];

export default function ViewDetailPage() {
    const { viewId } = useParams<{ viewId: string }>();
    const navigate = useNavigate();
    const [state] = useGlobalStore();
    const [view, setView] = useState<View | null>(null);
    const [loadResult, setLoadResult] = useState<{ id: string; error: string | null } | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [title, setTitle] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [columns, setColumns] = useState<Array<ViewColumn>>(viewColumns);
    const [activeTab, setActiveTab] = useState<Tab>("sql");
    const [filterGroup, setFilterGroup] = useState<FilterGroup>({
        filters: [],
        logic: "AND",
        id: crypto.randomUUID(),
    });
    const [isFilterComplex, setIsFilterComplex] = useState(false);
    const [filterError, setFilterError] = useState<string | null>(null);
    const filterModifiers = useRef<Parameters<typeof filterGroupToQueryString>[1]>({});

    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const pendingPatch = useRef<Partial<View>>({});
    const [layout, setLayout] = useState<ViewDisplayType>("table");
    const [groupBy, setGroupBy] = useState<string | undefined>(undefined);
    const [writeError, setWriteError] = useState<string | null>(null);
    const propertyFields = usePropertyFields();

    const { results, error, timing, query: parsedQuery } = useViewQuery(query);

    const joinedTables = useMemo(() => {
        try {
            if (!parsedQuery) {return [];}
            const tables: Array<string> = [];
            if (parsedQuery.from) {tables.push(parsedQuery.from);}
            for (const j of parsedQuery.joins) {tables.push(j.table);}
            return tables.length > 1 ? tables : [];
        } catch {
            return [];
        }
    }, [parsedQuery]);

    const displayColumns = useMemo<Array<ViewColumn>>(() => {
        if (parsedQuery?.select && parsedQuery.select.columns.length > 0) {
            return parsedQuery.select.columns.map((item) => {
                if (item.type === "Column") {
                    const field = item.path.join(".");
                    return { field, label: item.alias ?? field };
                }
                const colStr = item.column ? item.column.path.join(".") : "*";
                const field = `${item.fn}(${colStr})`;
                return { field, label: item.alias ?? field };
            });
        }
        if (
            (parsedQuery?.select ||
                parsedQuery?.groupBy ||
                parsedQuery?.joins.length ||
                (parsedQuery?.from && parsedQuery.from !== "notes")) &&
            results.length > 0
        ) {
            return Object.keys(results[0]!).map((field) => ({ field, label: field }));
        }
        return columns;
    }, [parsedQuery, results, columns]);

    useEffect(() => {
        if (!viewId) {return;}
        let active = true;
        repositories.views
            .getOne(viewId)
            .then((v) => {
                if (!active) {return;}
                setLoadResult({ id: viewId, error: v ? null : "This View no longer exists." });
                if (!v) {
                    return;
                }
                setView(v);
                setTitle(v.title);
                setQuery(v.query);
                setLayout(v.viewType);
                setGroupBy(typeof v.viewConfig?.groupBy === "string" ? v.viewConfig.groupBy : undefined);
                pendingPatch.current = {};
                setColumns(v.columns.length > 0 ? v.columns : [{ field: "title", label: "Title" }]);
                setActiveTab("sql");
            })
            .catch(() => {
                if (active)
                    {setLoadResult({ id: viewId, error: "Could not load this View. Check storage and try again." });}
            });
        return () => {
            active = false;
        };
    }, [viewId, loadAttempt]);

    const showVisualFilters = (): void => {
        try {
            const parsed = parse(query);
            const group = astToFilterGroup(parsed.where, filterGroup.id);
            if (group && !parsed.select && !parsed.from && parsed.joins.length === 0 && !parsed.groupBy) {
                setFilterGroup(group);
                filterModifiers.current = {
                    orderBy: parsed.orderBy
                        ? { field: parsed.orderBy.column.path.join("."), dir: parsed.orderBy.direction }
                        : undefined,
                    limit: parsed.limit,
                };
                setFilterError(null);
                setIsFilterComplex(false);
            } else {
                setIsFilterComplex(true);
            }
        } catch {
            setIsFilterComplex(true);
        }
        setActiveTab("filters");
    };

    const scheduleSave = useCallback(
        (patch: Partial<View>) => {
            // Edits inside one delay are saved together; the last timer must not drop the earlier ones.
            pendingPatch.current = { ...pendingPatch.current, ...patch };
            clearTimeout(timer.current);
            timer.current = setTimeout(async () => {
                if (!view) {return;}
                const updated = { ...view, ...pendingPatch.current, updatedAt: new Date() };
                pendingPatch.current = {};
                await repositories.views.update(view.id, updated);
                setView(updated as View);
            }, 600);
        },
        [view],
    );

    const onChange = () => {
        if (title === null) {return;}
        const trimmed = title.trim();
        setTitle(trimmed);
        scheduleSave({ title: trimmed });
    };

    const handleQueryChange = (newQuery: string) => {
        setQuery(newQuery);
        scheduleSave({ query: newQuery });
    };

    const handleColumnsChange = (newColumns: Array<ViewColumn>) => {
        setColumns(newColumns);
        scheduleSave({ columns: newColumns });
    };

    const handleFilterGroupChange = (group: FilterGroup) => {
        setFilterGroup(group);
        try {
            const newQuery = filterGroupToQueryString(group, filterModifiers.current);
            setFilterError(null);
            setQuery(newQuery);
            scheduleSave({ query: newQuery });
        } catch (error) {
            clearTimeout(timer.current);
            setFilterError(error instanceof Error ? error.message : "Enter a valid filter value.");
        }
    };

    const changeLayout = (next: ViewDisplayType) => {
        setLayout(next);
        scheduleSave({ viewType: next });
    };

    const changeGroupBy = (key: string) => {
        setGroupBy(key);
        scheduleSave({ viewConfig: { ...view?.viewConfig, groupBy: key } });
    };

    const writeValue = (noteId: string, key: string, value: unknown) => {
        setWriteError(null);
        writeNoteProperty(noteId, key, value).catch((error_: unknown) => {
            setWriteError(error_ instanceof Error ? error_.message : "Could not save the property.");
        });
    };

    const metadataKeys = useMemo(() => {
        const keys = new Set<string>();
        for (const note of state.notes) {
            if (note.metadata) {
                for (const k of Object.keys(note.metadata)) {keys.add(k);}
            }
        }
        return Array.from(keys);
    }, [state.notes]);

    if (!view || view.id !== viewId) {
        return (
            <div className="flex min-h-full flex-col items-center justify-center gap-3 text-foreground text-sm">
                {!loadResult || loadResult.id !== viewId ? (
                    <output>Loading View…</output>
                ) : (
                    <>
                        <p role="alert">{loadResult.error}</p>
                        <Button
                            size="small"
                            theme="muted"
                            onClick={() => {
                                setLoadResult(null);
                                setView(null);
                                setLoadAttempt((attempt) => attempt + 1);
                            }}
                        >
                            Retry
                        </Button>
                        <Button size="small" theme="ghost-muted" onClick={() => navigate("/views")}>
                            All Views
                        </Button>
                    </>
                )}
            </div>
        );
    }

    return (
        <div className="relative flex-col py-6 gap-6 mx-auto max-w-safe">
            <button type="button"
                onClick={() => navigate("/views")}
                className="flex items-center gap-1.5 mb-4 text-sm text-muted hover:underline"
            >
                <ArrowLeftIcon className="w-4 h-4" />
                All Views
            </button>
            <div className="mb-6">
                <Input
                    autoFocus
                    hiddenLabel
                    title="View title"
                    onBlur={onChange}
                    placeholder="View title"
                    value={title ?? ""}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {onChange();}
                        if (e.key === "Escape") {setTitle(null);}
                    }}
                />
            </div>
            <div>
                <div className="flex items-center gap-0 border-b border-border">
                    <button type="button"
                        onClick={() => setActiveTab("sql")}
                        className={`flex items-center gap-1.5 px-3 py-2 text-sm transition-colors border-b-2 ${
                            activeTab === "sql"
                                ? "border-primary text-primary"
                                : "border-transparent text-foreground/50 hover:text-foreground"
                        }`}
                    >
                        <CodeIcon size={13} />
                        SQL Query
                    </button>
                    <button type="button"
                        onClick={showVisualFilters}
                        className={`flex items-center gap-1.5 px-3 py-2 text-sm transition-colors border-b-2 ${
                            activeTab === "filters"
                                ? "border-primary text-primary"
                                : "border-transparent text-foreground/50 hover:text-foreground"
                        }`}
                    >
                        <FunnelIcon size={13} />
                        Visual Filters
                    </button>
                    <div className="ml-auto pb-1 flex items-center gap-2">
                        <div role="group" aria-label="Layout" className="flex">
                            {LAYOUTS.map((item) => (
                                <button
                                    key={item.value}
                                    type="button"
                                    aria-pressed={layout === item.value}
                                    onClick={() => changeLayout(item.value)}
                                    className={`px-2 py-1.5 text-sm rounded-md ${layout === item.value ? "bg-muted text-foreground" : "text-foreground/50 hover:text-foreground"}`}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                        <ColumnPicker
                            columns={columns}
                            onChange={handleColumnsChange}
                            metadataKeys={metadataKeys}
                            propertyKeys={propertyFields.map((field) => field.key)}
                            joinedTables={joinedTables}
                        />
                    </div>
                </div>
                <div className="py-4">
                    {activeTab === "sql" ? (
                        <QueryEditor
                            value={query}
                            onChange={handleQueryChange}
                            error={error}
                            resultCount={error ? null : results.length}
                            timing={timing}
                        />
                    ) : isFilterComplex ? (
                        <div className="text-sm text-foreground/50 py-2">
                            Complex query — switch to the SQL Query tab to edit it directly.
                        </div>
                    ) : (
                        <>
                            <FilterBuilder group={filterGroup} onChange={handleFilterGroupChange} />
                            {filterError && (
                                <p role="alert" className="mt-2 text-sm text-danger">
                                    {filterError}
                                </p>
                            )}
                        </>
                    )}
                </div>
            </div>
            {writeError && (
                <p role="alert" className="text-sm text-danger">
                    {writeError}
                </p>
            )}
            {layout === "cards" ? (
                <ViewCards rows={results} columns={displayColumns} />
            ) : layout === "kanban" ? (
                <ViewBoard
                    rows={results}
                    columns={displayColumns}
                    fields={propertyFields}
                    groupBy={groupBy}
                    onGroupBy={changeGroupBy}
                    onMove={writeValue}
                />
            ) : (
                <ViewTable rows={results} columns={displayColumns} onWrite={writeValue} />
            )}
        </div>
    );
}

import { describe, expect, it } from "vitest";
import { executeQuery } from "../engine";
import { parse } from "../parser";
import { astToFilterGroup, filterGroupToQueryString, toFieldPath } from "../query-builder";

describe("visual numeric filters", () => {
    it.each(["1e3", "+1000", "0x3e8", ".5", "1e-7", "-1e21", "1e21", "5e-324"])(
        "serializes %s in the supported decimal grammar",
        (value) => {
            const group = astToFilterGroup(parse("WHERE fileSize = 0").where);
            if (!group) {throw new Error("Expected editable numeric filter");}
            group.filters[0]!.value = value;
            const query = filterGroupToQueryString(group, { orderBy: { field: "title", dir: "DESC" }, limit: 1 });
            const parsed = parse(query);
            expect(parsed.where).toMatchObject({ value: { type: "Number", value: Number(value) } });
            expect(
                executeQuery(parsed, { notes: [{ id: "match", title: "Match", fileSize: Number(value) }] }).map(
                    (row) => row["notes.id"],
                ),
            ).toEqual(["match"]);
            expect(parsed.orderBy).toMatchObject({ direction: "DESC", column: { path: ["title"] } });
            expect(parsed.limit).toBe(1);
        },
    );

    it.each(["1e", "-", "Infinity", "NaN"])("rejects numeric intermediate %s until corrected or removed", (value) => {
        const group = astToFilterGroup(parse("WHERE fileSize >= 10").where);
        if (!group) {throw new Error("Expected editable numeric filter");}
        group.filters[0]!.value = value;
        expect(() => filterGroupToQueryString(group)).toThrow("Enter a finite number");
        group.filters[0]!.value = "1000";
        expect(parse(filterGroupToQueryString(group)).where).toMatchObject({ value: { type: "Number", value: 1000 } });
        group.filters = [];
        expect(parse(filterGroupToQueryString(group)).where).toBeNull();
    });
});

describe("property paths", () => {
    it("quotes names the tokenizer cannot read and reads them back", () => {
        const field = toFieldPath(["properties", "due date"]);
        expect(field).toBe("properties.`due date`");
        expect(toFieldPath(["properties", "order"])).toBe("properties.`order`");
        expect(toFieldPath(["properties", "revisão"])).toBe("properties.revisão");
        const group = astToFilterGroup(parse(`WHERE ${field} CONTAINS '12'`).where)!;
        expect(group.filters[0]?.field).toBe(field);
        expect(filterGroupToQueryString(group)).toBe(`WHERE ${field} CONTAINS '12'`);
    });

    it("filters and sorts notes by typed properties", () => {
        const notes = [
            { id: "a", properties: { rating: 4, due: "2026-12-20", tags: ["x"] } },
            { id: "b", properties: { rating: 10, due: "2027-01-05", tags: [] } },
        ];
        const ids = (query: string) => executeQuery(parse(query), { notes }).map((row) => row["notes.id"]);
        expect(ids("WHERE properties.rating > 5")).toEqual(["b"]);
        expect(ids("WHERE properties.due < '2027-01-01'")).toEqual(["a"]);
        expect(ids("WHERE properties.tags CONTAINS 'x'")).toEqual(["a"]);
        expect(ids("ORDER BY properties.rating DESC")).toEqual(["b", "a"]);
    });
});

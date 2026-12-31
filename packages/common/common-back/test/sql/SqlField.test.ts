import {expect, it} from "vitest";
import {SqlQueryFilter} from "../../src/sql/SqlQueryFilter.js";
import {BadRequestError} from "../../src/errors/BadRequestError.js";
import {SqlSort} from "../../src/sql/SqlSort.js";

it("reads nested fields from their JSON column", () => {
    const {where, params} = SqlQueryFilter.applyFilters("", [
        {field: "createdBy.id", operator: "eq", value: "1"},
        {field: "name", operator: "eq", value: "a"},
    ] as any);

    expect(where.trim()).toBe("WHERE json_extract(createdBy, '$.id') = ? AND name = ?");
    expect(params).toEqual(["1", "a"]);
    expect(SqlSort.applySort("createdBy.id", "asc")).toContain("json_extract(createdBy, '$.id')");
    expect(SqlSort.applySort("name", "asc")).toBe(" ORDER BY name");
});

it.each(["name; DROP TABLE users", "name--", "(SELECT 1)", "name, other", "a.'b", "1=1"])(
    "rejects %j as a field name", (field) => {
        expect(() => SqlSort.applySort(field, "asc")).toThrow(BadRequestError);
        expect(() => SqlQueryFilter.applyFilters("", [{field, operator: "eq", value: "1"}] as any)).toThrow(BadRequestError);
    });

it("binds booleans as SQLite stores them", () => {
    const {params} = SqlQueryFilter.applyFilters("", [{field: "active", operator: "eq", value: true}] as any);
    expect(params).toEqual([1]);
});

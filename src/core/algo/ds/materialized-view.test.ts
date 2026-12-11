/**
 * materialized-view.test.ts – Operation-level tests for the materialized view.
 *
 * The oracle recomputes GROUP BY department, SUM(salary) from the base rows
 * reported on each frame and compares that with the stored view.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./materialized-view";

interface Row {
    id: string;
    dept: string;
    salary: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle(rows: Row[]): Record<string, { sum: number; count: number }> {
    const groups: Record<string, { sum: number; count: number }> = {};
    for (const row of rows) {
        const group = groups[row.dept] ?? { sum: 0, count: 0 };
        group.sum += row.salary;
        group.count += 1;
        groups[row.dept] = group;
    }
    return groups;
}

describe("Materialized view", () => {
    it("emits well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("grid");
        });
    });

    it("keeps the view equal to a fresh GROUP BY on every frame", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            const rows = frame.meta.base as unknown as Row[];
            const view = frame.meta.view as Record<string, { sum: number; count: number }>;
            const fresh = oracle(rows);
            expect(view).toEqual(fresh);
            expect(frame.meta.matches).toBe(true);
            for (const group of Object.values(view)) {
                expect(group.count).toBeGreaterThan(0);
            }
        }
        const last = frames[frames.length - 1];
        expect(last?.meta.queryValue).toBe(220);
    });

    it("handles empty input and invalid operations", () => {
        const empty = collect({ rows: [], ops: [], queryDept: "eng" });
        const emptyLast = empty[empty.length - 1];
        expect(emptyLast?.meta.view).toEqual({});
        expect(emptyLast?.meta.queryValue).toBe(0);

        const odd = collect({
            rows: [{ id: "a", dept: "d", salary: 5 }],
            ops: [
                { op: "delete", id: "missing" },
                { op: "insert", id: "a", dept: "d", salary: 9 },
            ],
            queryDept: "d",
        });
        const oddLast = odd[odd.length - 1];
        expect(oddLast?.meta.view).toEqual({ d: { sum: 5, count: 1 } });
        expect(oddLast?.meta.queryValue).toBe(5);
    });

    it("references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode ?? [];
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(500);
    });
});

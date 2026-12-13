/**
 * nestedness-nodf.test.ts - Independent NODF oracle, perfect-nesting bound,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./nestedness-nodf";
import type { VisualFrame } from "@/types";

interface NestedInput {
    left: Record<string, string[]>;
    right?: string[];
}

/** Independent NODF: rebuild the matrix, sort, and average overlaps. */
function nodfOracle(input: NestedInput): number {
    const rows = Object.keys(input.left).sort();
    const columns = [
        ...new Set([...(input.right ?? []), ...Object.values(input.left).flat()]),
    ].sort();
    const inRow = (row: string, column: string): boolean =>
        (input.left[row] ?? []).includes(column);
    const rowDegree = (row: string): number => columns.filter((c) => inRow(row, c)).length;
    const columnDegree = (column: string): number => rows.filter((r) => inRow(r, column)).length;
    const sortedRows = [...rows].sort((a, b) => rowDegree(b) - rowDegree(a) || a.localeCompare(b));
    const sortedColumns = [...columns].sort(
        (a, b) => columnDegree(b) - columnDegree(a) || a.localeCompare(b),
    );
    let total = 0;
    let pairs = 0;
    for (let i = 0; i < sortedRows.length; i += 1) {
        for (let j = i + 1; j < sortedRows.length; j += 1) {
            const a = sortedRows[i] as string;
            const b = sortedRows[j] as string;
            const da = rowDegree(a);
            const db = rowDegree(b);
            if (da <= db) continue;
            const shared = columns.filter((c) => inRow(a, c) && inRow(b, c)).length;
            total += (shared / db) * 100;
            pairs += 1;
        }
    }
    for (let i = 0; i < sortedColumns.length; i += 1) {
        for (let j = i + 1; j < sortedColumns.length; j += 1) {
            const a = sortedColumns[i] as string;
            const b = sortedColumns[j] as string;
            const da = columnDegree(a);
            const db = columnDegree(b);
            if (da <= db) continue;
            const shared = rows.filter((r) => inRow(r, a) && inRow(r, b)).length;
            total += (shared / db) * 100;
            pairs += 1;
        }
    }
    return pairs > 0 ? total / pairs : 0;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Nestedness (NODF)", () => {
    it("matches an independent NODF computation", () => {
        const cases: NestedInput[] = [
            { left: { L1: ["a", "b", "c", "d"], L2: ["a", "b", "c"], L3: ["a", "b"], L4: ["a"] } },
            {
                left: {
                    P1: ["x", "y", "z"],
                    P2: ["x", "z"],
                    P3: ["y", "z"],
                    P4: ["x"],
                },
                right: ["x", "y", "z"],
            },
            { left: { A: ["u", "v"], B: ["v", "w"], C: ["u", "w"] } },
            { left: {} },
        ];
        for (const input of cases) {
            const frames = collect(input);
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(last.meta["nodf"]).toBeCloseTo(nodfOracle(input), 6);
        }
    });

    it("scores perfect nesting as 100 and a disrupted matrix lower", () => {
        const perfect = collect({
            left: { L1: ["a", "b", "c"], L2: ["a", "b"], L3: ["a"] },
        }).at(-1) as VisualFrame;
        expect(perfect.meta["nodf"]).toBeCloseTo(100, 6);
        const disrupted = collect({
            left: { L1: ["a", "b", "c"], L2: ["b", "c"], L3: ["a"] },
        }).at(-1) as VisualFrame;
        expect(disrupted.meta["nodf"] as number).toBeLessThan(100);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

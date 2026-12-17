/**
 * sort-aggregation.test.ts - Brute-force group-by oracle, permutation invariant,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sort-aggregation";
import type { VisualFrame } from "@/types";

interface Row {
    group: string;
    value: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    mod.pseudocode?.forEach((_line, index) => expect(used.has(index)).toBe(true));
}

function oracle(rows: Row[]): string[] {
    const sums = new Map<string, number>();
    for (const row of rows) sums.set(row.group, (sums.get(row.group) ?? 0) + row.value);
    return [...sums.entries()].map(([group, sum]) => `${group}=${sum}`).sort();
}

describe("SortAggregation", () => {
    it("matches a brute-force group-by on the default input", () => {
        const input = mod.defaultInput as { rows: Row[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const results = frames[frames.length - 1]?.meta["results"] as string[];
        expect(results.slice().sort()).toEqual(oracle(input.rows));
    });

    it("preserves every input row through the sort", () => {
        const rows: Row[] = [
            { group: "z", value: 1 },
            { group: "y", value: 2 },
            { group: "z", value: 3 },
        ];
        const frames = [...mod.run({ rows })];
        const order = frames[1]?.meta["order"] as string[];
        expect(order.slice().sort()).toEqual(rows.map((row) => `${row.group}:${row.value}`).sort());
        expect((frames[frames.length - 1]?.meta["results"] as string[]).slice().sort()).toEqual(
            oracle(rows),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

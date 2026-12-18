/**
 * hash-aggregation.test.ts - Brute-force group-by oracle, collision handling,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hash-aggregation";
import type { VisualFrame } from "@/types";

interface Row {
    group: string;
    value: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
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

describe("HashAggregation", () => {
    it("matches a brute-force group-by on the default input", () => {
        const input = mod.defaultInput as { rows: Row[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect((frames[frames.length - 1]?.meta["output"] as string[]).slice().sort()).toEqual(
            oracle(input.rows),
        );
    });

    it("keeps groups separate under linear-probing collisions", () => {
        const rows: Row[] = [
            { group: "a", value: 1 },
            { group: "d", value: 2 },
            { group: "e", value: 4 },
            { group: "a", value: 8 },
        ];
        const frames = [...mod.run({ rows, buckets: 4 })];
        checkFrames(frames);
        expect((frames[frames.length - 1]?.meta["output"] as string[]).slice().sort()).toEqual(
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

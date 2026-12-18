/**
 * window-function.test.ts - Brute-force running-window oracle, partition
 * independence, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./window-function";
import type { VisualFrame } from "@/types";

interface Row {
    part: string;
    order: number;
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

/** For each row, sum every row in its partition at or before it in order. */
function oracle(rows: Row[]): string[] {
    const out: string[] = [];
    for (const row of rows) {
        const window = rows
            .filter((other) => other.part === row.part && other.order <= row.order)
            .reduce((sum, other) => sum + other.value, 0);
        out.push(`${row.part}:${row.order}=${window}`);
    }
    return out.sort();
}

describe("WindowFunction", () => {
    it("matches a brute-force running sum on the default input", () => {
        const input = mod.defaultInput as { rows: Row[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect((frames[frames.length - 1]?.meta["results"] as string[]).slice().sort()).toEqual(
            oracle(input.rows),
        );
    });

    it("keeps partitions independent when keys are interleaved", () => {
        const rows: Row[] = [
            { part: "b", order: 2, value: 10 },
            { part: "a", order: 1, value: 1 },
            { part: "b", order: 1, value: 2 },
            { part: "a", order: 2, value: 3 },
            { part: "a", order: 3, value: 4 },
        ];
        const frames = [...mod.run({ rows })];
        checkFrames(frames);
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

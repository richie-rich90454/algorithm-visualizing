/**
 * wavefront-parallel-dp.test.ts - Independent sequential DP oracle, wavefront
 * structure checks, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wavefront-parallel-dp";
import type { VisualFrame } from "@/types";

/** Independent edit distance with a rolling row. */
function reference(a: string, b: string): number {
    let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i += 1) {
        const current = [i];
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
        }
        previous = current;
    }
    return previous[b.length]!;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("wavefront-parallel-dp", () => {
    it("matches the sequential edit distance on many string pairs", () => {
        const pairs: Array<[string, string]> = [
            ["PARALLEL", "DISTRIBUTED"],
            ["kitten", "sitting"],
            ["", "abc"],
            ["abc", ""],
            ["same", "same"],
            ["flaw", "lawn"],
            ["intention", "execution"],
        ];
        for (const [a, b] of pairs) {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames, a.length + 1, b.length + 1);
            const expected = reference(a, b);
            expect(frames.at(-1)?.meta["distance"]).toBe(expected);
            const cells = frames.at(-1)?.entities ?? [];
            expect(cells[cells.length - 1]?.metadata["value"]).toBe(expected);
        }
    });

    it("keeps every active wave on one anti-diagonal", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let waves = 0;
        for (const frame of frames) {
            const active = frame.entities.filter((entity) => entity.state === "active");
            if (active.length === 0) continue;
            waves += 1;
            const diagonals = new Set(active.map((entity) => entity.metadata["diagonal"]));
            expect(diagonals.size).toBe(1);
            const d = Number(frame.meta["diagonal"]);
            expect([...diagonals][0]).toBe(d);
            expect(frame.meta["width"]).toBe(active.length);
        }
        expect(waves).toBeGreaterThan(0);
    });

    it("never reads a cell from the same wave", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = new Map<string, number>();
        for (const frame of frames) {
            const d = Number(frame.meta["diagonal"]);
            for (const entity of frame.entities) {
                const value = Number(entity.metadata["value"]);
                if (value < 0) continue;
                const key = `${entity.metadata["row"]},${entity.metadata["col"]}`;
                const previous = values.get(key);
                if (previous !== undefined) expect(value).toBe(previous);
                values.set(key, value);
                if (Number(entity.metadata["diagonal"]) === d) {
                    // A value first appearing on the active wave may only use older waves.
                    const row = Number(entity.metadata["row"]);
                    const col = Number(entity.metadata["col"]);
                    if (row > 0 && col > 0) {
                        expect(values.has(`${row - 1},${col}`) || row - 1 + col < d).toBe(true);
                    }
                }
            }
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

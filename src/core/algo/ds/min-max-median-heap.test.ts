/**
 * min-max-median-heap.test.ts - Independent multiset oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./min-max-median-heap";

type Op = ["insert", number] | ["delete-median"];

/** Reference: keep a sorted multiset and read the lower median. */
function oracle(ops: Op[]): { removed: number[]; median: number | null } {
    const sorted: number[] = [];
    const removed: number[] = [];
    for (const op of ops) {
        if (op[0] === "insert") {
            const value = op[1];
            let at = 0;
            while (at < sorted.length && (sorted[at] as number) <= value) {
                at += 1;
            }
            sorted.splice(at, 0, value);
        } else if (sorted.length > 0) {
            const index = Math.floor((sorted.length - 1) / 2);
            removed.push(sorted[index] as number);
            sorted.splice(index, 1);
        }
    }
    return {
        removed,
        median: sorted.length > 0
            ? (sorted[Math.floor((sorted.length - 1) / 2)] as number)
            : null,
    };
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Min-Max-Median Heap", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(2);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches the sorted-multiset oracle on the default input", () => {
        const expected = oracle((mod.defaultInput as { ops: Op[] }).ops);
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta.removed).toEqual(expected.removed);
        expect(last?.meta.median).toBe(expected.median ?? -1);
    });

    it("matches the oracle on random operation batches", () => {
        const random = seeded(20251213);
        for (let trial = 0; trial < 50; trial += 1) {
            const ops: Op[] = [];
            for (let i = 0; i < 16; i += 1) {
                if (random() < 0.65) {
                    ops.push(["insert", Math.floor(random() * 40)]);
                } else {
                    ops.push(["delete-median"]);
                }
            }
            const expected = oracle(ops);
            const frames = [...mod.run({ ops })];
            const last = frames[frames.length - 1];
            expect(last?.meta.removed, `trial ${trial}`).toEqual(expected.removed);
            expect(last?.meta.median, `trial ${trial}`).toBe(expected.median ?? -1);
        }
    });

    it("handles delete-median on an empty heap", () => {
        const frames = [...mod.run({ ops: [["delete-median"]] })];
        const last = frames[frames.length - 1];
        expect(last?.meta.removed).toEqual([]);
        expect(last?.meta.median).toBe(-1);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

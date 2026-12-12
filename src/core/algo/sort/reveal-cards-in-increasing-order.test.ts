/**
 * reveal-cards-in-increasing-order.test.ts – Replay oracle, frame shape,
 * termination, determinism, and full pseudocode coverage.
 */

import { describe, expect, it } from "vitest";
import mod from "./reveal-cards-in-increasing-order";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: replay the dealer's two moves on the built deck. */
function reveal(deck: number[]): number[] {
    const queue = [...deck];
    const output: number[] = [];
    while (queue.length > 0) {
        output.push(queue.shift() as number);
        if (queue.length > 0) {
            queue.push(queue.shift() as number);
        }
    }
    return output;
}

function finalArrangement(frames: ReturnType<typeof collect>): number[] {
    return frames[frames.length - 1]!.entities.map((entity) => Number(entity.value));
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("RevealCardsInIncreasingOrder", () => {
    it("produces an arrangement whose reveal is the sorted input", () => {
        const rnd = seeded(411);
        for (let trial = 0; trial < 100; trial += 1) {
            const n = 1 + Math.floor(rnd() * 12);
            const deck = Array.from({ length: n }, () => Math.floor(rnd() * 9));
            const arrangement = finalArrangement(collect(deck));
            expect(reveal(arrangement)).toEqual([...deck].sort((a, b) => a - b));
            expect([...arrangement].sort((a, b) => a - b)).toEqual([...deck].sort((a, b) => a - b));
        }
    });

    it("handles an empty deck", () => {
        const frames = collect([]);
        expect(frames.length).toBeGreaterThan(0);
        expect(finalArrangement(frames)).toEqual([]);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.layout).toBe("array");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.meta).toBeDefined();
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-/);
                expect(VALID.has(entity.state)).toBe(true);
            }
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((frame) => ({
                step: frame.stepNumber,
                description: frame.description,
                line: frame.codeLineNumber,
                labels: frame.entities.map((entity) => entity.label),
                states: frame.entities.map((entity) => entity.state),
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });
});

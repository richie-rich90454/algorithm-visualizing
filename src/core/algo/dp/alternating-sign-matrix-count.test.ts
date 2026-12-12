/**
 * alternating-sign-matrix-count.test.ts – Independent backtracking enumeration
 * of monotone triangles, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./alternating-sign-matrix-count";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function answerFor(n: number): number {
    const frames = collect({ n });
    const last = frames[frames.length - 1]!;
    return Number(last.meta["answer"]);
}

/** Enumerate monotone triangles directly by backtracking. */
function brute(n: number): number {
    let count = 0;
    const descend = (level: number, cur: number[]): void => {
        if (level === 1) {
            count += 1;
            return;
        }
        const prev: number[] = [];
        const choose = (pos: number): void => {
            if (pos === level - 1) {
                descend(level - 1, prev.slice());
                return;
            }
            const lo = cur[pos] ?? 1;
            const hi = cur[pos + 1] ?? n;
            for (let value = lo; value <= hi; value += 1) {
                const last = prev[prev.length - 1];
                if (last !== undefined && value <= last) {
                    continue;
                }
                prev.push(value);
                choose(pos + 1);
                prev.pop();
            }
        };
        choose(0);
    };
    descend(n, Array.from({ length: n }, (_, index) => index + 1));
    return count;
}

describe("AlternatingSignMatrixCount", () => {
    it("matches direct monotone-triangle enumeration", () => {
        for (let n = 1; n <= 6; n += 1) {
            expect(answerFor(n)).toBe(brute(n));
        }
    });

    it("reproduces the known ASM sequence", () => {
        const known = [1, 2, 7, 42, 429, 7436];
        known.forEach((expected, index) => {
            expect(answerFor(index + 1)).toBe(expected);
        });
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with a numeric answer", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBe(429);
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

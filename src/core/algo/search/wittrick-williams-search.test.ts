/**
 * wittrick-williams-search.test.ts – Behavioral tests for the
 * Wittrick-Williams eigenvalue search.
 */
import { describe, expect, it } from "vitest";
import mod from "./wittrick-williams-search";

interface Task {
    diagonal: number[];
    offDiagonal: number[];
    index: number;
}

const collect = (input: unknown) => [...mod.run(input)];

const tasks: Task[] = [
    { diagonal: [2, 2, 2, 2], offDiagonal: [-1, -1, -1], index: 2 },
    { diagonal: [2, 2, 2, 2], offDiagonal: [-1, -1, -1], index: 1 },
    { diagonal: [2, 2, 2, 2], offDiagonal: [-1, -1, -1], index: 4 },
    { diagonal: [0, 0, 0], offDiagonal: [-1, -1], index: 2 },
    { diagonal: [5], offDiagonal: [], index: 1 },
];

/** Closed form for a Toeplitz tridiagonal matrix: a + 2b cos(kπ/(n+1)). */
function oracle({ diagonal, offDiagonal, index }: Task): number {
    const n = diagonal.length;
    const a = diagonal[0] ?? 0;
    const b = offDiagonal[0] ?? 0;
    const values = Array.from(
        { length: n },
        (_, i) => a + 2 * b * Math.cos(((i + 1) * Math.PI) / (n + 1)),
    ).sort((x, y) => x - y);
    return values[Math.min(n, Math.max(1, index)) - 1] ?? 0;
}

describe("Wittrick-Williams Eigenvalue Search", () => {
    it("matches the closed-form eigenvalue oracle", () => {
        for (const task of tasks) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last).toBeDefined();
            expect(Number(last?.meta.eigenvalue)).toBeCloseTo(oracle(task), 4);
        }
    });

    it("emits well-shaped matrix frames with in-range pseudocode indices", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frameData, index) => {
            expect(frameData.stepNumber).toBe(index);
            expect(frameData.layout).toBe("matrix");
            expect(Array.isArray(frameData.edges)).toBe(true);
            expect(frameData.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frameData.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frameData.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        });
    });

    it("terminates and is deterministic", () => {
        for (const task of tasks) {
            const first = collect(task);
            expect(first.length).toBeGreaterThan(0);
            expect(first.length).toBeLessThan(300);
            expect(JSON.stringify(first)).toBe(JSON.stringify(collect(task)));
        }
    });

    it("keeps the target index inside the bisection bracket", () => {
        const frames = collect(mod.defaultInput);
        for (const frameData of frames) {
            if (typeof frameData.meta.lo === "number" && typeof frameData.meta.hi === "number") {
                expect(frameData.meta.lo).toBeLessThanOrEqual(frameData.meta.hi);
            }
        }
    });

    it("references every pseudocode line at least once on the default input", () => {
        const used = new Set(
            collect(mod.defaultInput).map((frameData) => frameData.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});

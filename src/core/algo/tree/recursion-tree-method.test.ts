/**
 * recursion-tree-method.test.ts - checks for the recursion tree solver.
 */

import { describe, expect, it } from "vitest";
import module from "./recursion-tree-method";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const A = 2;
const B = 2;
const N = 8;

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: iterate the recurrence level by level. */
function oracle(a: number, b: number, n: number): { costs: number[]; total: number } {
    const costs: number[] = [];
    let size = n;
    let count = 1;
    let total = 0;
    for (;;) {
        const cost = count * size;
        costs.push(cost);
        total += cost;
        if (size <= 1) {
            break;
        }
        size = Math.max(1, Math.floor(size / b));
        count *= a;
    }
    return { costs, total };
}

describe("RecursionTreeMethod", () => {
    it("matches an independent level-cost oracle", () => {
        const expected = oracle(A, B, N);
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.total).toBe(expected.total);
        expect(last.meta.height).toBe(expected.costs.length - 1);
        expect(last.meta.levels).toBe(expected.costs.length);

        const levelFrames = all.filter((frame) => frame.codeLineNumber === 4);
        expect(levelFrames.map((frame) => frame.meta.cost)).toEqual(expected.costs);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});

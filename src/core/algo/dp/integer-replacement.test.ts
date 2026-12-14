/**
 * integer-replacement.test.ts - Breadth-first shortest-path oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./integer-replacement";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Shortest number of operations from n to 1, found by BFS. */
function oracle(start: number): number {
    const dist = new Map<number, number>([[start, 0]]);
    const queue = [start];
    const limit = 2 * start + 2;
    for (let head = 0; head < queue.length; head += 1) {
        const x = queue[head] ?? 1;
        const d = dist.get(x) ?? 0;
        if (x === 1) return d;
        const next = x % 2 === 0 ? [x / 2] : [x - 1, x + 1];
        for (const y of next) {
            if (y >= 1 && y <= limit && !dist.has(y)) {
                dist.set(y, d + 1);
                queue.push(y);
            }
        }
    }
    return -1;
}

describe("Integer Replacement", () => {
    it("matches a breadth-first shortest-path search", () => {
        for (const n of [1, 2, 3, 7, 8, 10, 15, 16, 21, 50]) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(n));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

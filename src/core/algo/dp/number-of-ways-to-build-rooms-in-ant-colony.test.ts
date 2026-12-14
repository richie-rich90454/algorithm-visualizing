/**
 * number-of-ways-to-build-rooms-in-ant-colony.test.ts - Permutation oracle,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./number-of-ways-to-build-rooms-in-ant-colony";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count permutations in which every room appears after its parent. */
function oracle(parent: number[]): number {
    const n = parent.length;
    const order = Array.from({ length: n }, (_, i) => i);
    const position = new Array<number>(n).fill(0);
    let count = 0;

    const check = (): void => {
        order.forEach((room, index) => {
            position[room] = index;
        });
        for (let i = 1; i < n; i += 1) {
            const p = parent[i] ?? -1;
            if (p >= 0 && position[p]! > position[i]!) return;
        }
        count += 1;
    };

    const permute = (k: number): void => {
        if (k === n) {
            check();
            return;
        }
        for (let i = k; i < n; i += 1) {
            [order[k], order[i]] = [order[i]!, order[k]!];
            permute(k + 1);
            [order[k], order[i]] = [order[i]!, order[k]!];
        }
    };

    permute(0);
    return count;
}

describe("Ways to Build Rooms in an Ant Colony", () => {
    it("matches the permutation oracle", () => {
        const cases = [
            [-1],
            [-1, 0],
            [-1, 0, 0],
            [-1, 0, 1],
            [-1, 0, 1, 2],
            [-1, 0, 0, 1, 1, 2],
            [-1, 0, 0, 0],
            [-1, 0, 0, 1, 2],
            [-1, 0, 1, 1, 2, 2, 3],
        ];
        for (const parent of cases) {
            const frames = collect({ parent });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(parent));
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

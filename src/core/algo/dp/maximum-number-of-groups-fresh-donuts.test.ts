/**
 * maximum-number-of-groups-fresh-donuts.test.ts - Independent permutation
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-number-of-groups-fresh-donuts";

interface Task {
    batches: number[];
    batchSize: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Best group count over every distinct ordering of the batches. */
function oracle(task: Task): number {
    const b = task.batchSize;
    const seen = new Set<string>();
    let best = 0;
    const walk = (rest: number[], order: number[]): void => {
        if (rest.length === 0) {
            const signature = order.join(",");
            if (seen.has(signature)) return;
            seen.add(signature);
            let sum = 0;
            let groups = 0;
            for (const value of order) {
                sum += value;
                if (sum % b === 0) {
                    groups += 1;
                    sum = 0;
                }
            }
            best = Math.max(best, groups);
            return;
        }
        const used = new Set<number>();
        for (let i = 0; i < rest.length; i += 1) {
            const value = rest[i] ?? 0;
            if (used.has(value)) continue;
            used.add(value);
            walk([...rest.slice(0, i), ...rest.slice(i + 1)], [...order, value]);
        }
    };
    walk(task.batches, []);
    return best;
}

describe("Maximum Number of Groups Getting Fresh Donuts", () => {
    it("matches the permutation oracle", () => {
        const cases: Task[] = [
            { batches: [1, 2, 3, 4], batchSize: 3 },
            { batches: [2, 2, 2], batchSize: 2 },
            { batches: [1, 1, 1, 1], batchSize: 5 },
            { batches: [3, 3], batchSize: 3 },
            { batches: [5], batchSize: 2 },
            { batches: [1, 2, 3], batchSize: 4 },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(task)).toBe(oracle(task));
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
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

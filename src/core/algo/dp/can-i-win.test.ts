/**
 * can-i-win.test.ts - Independent bottom-up game-table oracle, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./can-i-win";

interface Task {
    maxChoosableInteger: number;
    desiredTotal: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Bottom-up table: iterate masks from full to empty, which is the reverse
 * order of the module's top-down memoized recursion.
 */
function oracle(task: Task): boolean {
    const max = task.maxChoosableInteger;
    const target = task.desiredTotal;
    const size = 1 << max;
    const totals = new Array<number>(size).fill(0);
    for (let mask = 1; mask < size; mask += 1) {
        const low = mask & -mask;
        const index = Math.log2(low);
        totals[mask] = (totals[mask ^ low] ?? 0) + index + 1;
    }
    const win = new Array<boolean>(size).fill(false);
    for (let mask = size - 1; mask >= 0; mask -= 1) {
        if (mask === size - 1) {
            win[mask] = false;
            continue;
        }
        for (let i = 1; i <= max; i += 1) {
            const bit = 1 << (i - 1);
            if ((mask & bit) !== 0) continue;
            if ((totals[mask] ?? 0) + i >= target || win[mask | bit] === false) {
                win[mask] = true;
                break;
            }
        }
    }
    return win[0] ?? false;
}

describe("Can I Win", () => {
    it("matches the bottom-up game table", () => {
        const cases: Task[] = [
            { maxChoosableInteger: 4, desiredTotal: 6 },
            { maxChoosableInteger: 3, desiredTotal: 6 },
            { maxChoosableInteger: 5, desiredTotal: 8 },
            { maxChoosableInteger: 6, desiredTotal: 10 },
            { maxChoosableInteger: 2, desiredTotal: 3 },
            { maxChoosableInteger: 4, desiredTotal: 0 },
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
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

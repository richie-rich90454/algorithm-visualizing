/** Kostka Numbers: brute-force tableau oracle, hook-length check, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./kostka-numbers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function countSSYT(shape: number[], content: number[]): number {
    const cells: Array<[number, number]> = [];
    for (let row = 0; row < shape.length; row += 1) {
        for (let col = 0; col < (shape[row] ?? 0); col += 1) cells.push([row, col]);
    }
    const grid: number[][] = shape.map((length) => new Array<number>(length).fill(0));
    const remaining = content.slice();
    const walk = (index: number): number => {
        if (index === cells.length) return remaining.every((count) => count === 0) ? 1 : 0;
        const [row, col] = cells[index] as [number, number];
        let total = 0;
        for (let choice = 0; choice < remaining.length; choice += 1) {
            if ((remaining[choice] ?? 0) === 0) continue;
            const value = choice + 1;
            const left = col > 0 ? (grid[row]?.[col - 1] ?? 0) : 0;
            const above = row > 0 ? (grid[row - 1]?.[col] ?? 0) : 0;
            if (value < left || value <= above) continue;
            grid[row]![col] = value;
            remaining[choice] = (remaining[choice] ?? 0) - 1;
            total += walk(index + 1);
            remaining[choice] = (remaining[choice] ?? 0) + 1;
            grid[row]![col] = 0;
        }
        return total;
    };
    return walk(0);
}

function hookCount(shape: number[]): number {
    const n = shape.reduce((total, part) => total + part, 0);
    let factorial = 1;
    for (let i = 2; i <= n; i += 1) factorial *= i;
    let hooks = 1;
    for (let row = 0; row < shape.length; row += 1) {
        for (let col = 0; col < (shape[row] ?? 0); col += 1) {
            const right = (shape[row] ?? 0) - col - 1;
            let below = 0;
            for (let lower = row + 1; lower < shape.length; lower += 1) {
                if ((shape[lower] ?? 0) > col) below += 1;
            }
            hooks *= right + below + 1;
        }
    }
    return factorial / hooks;
}

function resultOf(shape: number[], content: number[]): number {
    const frames = [...mod.run({ shape, content })];
    return Number((frames[frames.length - 1]?.meta["result"] as number) ?? -1);
}

describe("Kostka Numbers", () => {
    it("matches brute-force tableau enumeration", () => {
        const cases: Array<[number[], number[]]> = [
            [[3, 2], [2, 2, 1]],
            [[2, 1], [1, 1, 1]],
            [[2, 2], [2, 2]],
            [[3, 2, 1], [2, 2, 2]],
            [[4, 2], [3, 2, 1]],
            [[3, 1], [2, 1, 1]],
            [[2, 2, 1], [2, 2, 1]],
        ];
        for (const [shape, content] of cases) expect(resultOf(shape, content)).toBe(countSSYT(shape, content));
    });

    it("equals one only for a single row when the content is a single value", () => {
        expect(resultOf([5], [5])).toBe(1);
        expect(resultOf([3, 2], [5])).toBe(0);
        expect(resultOf([4, 1], [5])).toBe(0);
    });

    it("equals the hook-length count when the content is all ones", () => {
        for (const shape of [[3], [3, 2], [4, 2], [3, 2, 1], [2, 2, 2]]) {
            expect(resultOf(shape, new Array<number>(shape.reduce((a, b) => a + b, 0)).fill(1))).toBe(hookCount(shape));
        }
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

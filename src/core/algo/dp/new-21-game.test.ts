/**
 * new-21-game.test.ts - New 21 Game.
 *
 * The oracle is a memoized recursion on the current score, averaging over all
 * draws, which is independent of the module's sliding-window iteration.
 */

import { describe, expect, it } from "vitest";
import mod from "./new-21-game";

function oracle(n: number, k: number, w: number): number {
    if (k === 0) {
        return 1;
    }
    const memo = new Map<number, number>();
    const win = (score: number): number => {
        if (score >= k) {
            return score <= n ? 1 : 0;
        }
        const cached = memo.get(score);
        if (cached !== undefined) {
            return cached;
        }
        let total = 0;
        for (let draw = 1; draw <= w; draw += 1) {
            total += win(score + draw) / w;
        }
        memo.set(score, total);
        return total;
    };
    return win(0);
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("New21Game", () => {
    it("matches the recursive oracle", () => {
        for (const input of [
            mod.defaultInput,
            { n: 6, k: 1, w: 10 },
            { n: 21, k: 17, w: 10 },
            { n: 0, k: 0, w: 5 },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { n: number; k: number; w: number };
            expect(last?.meta.answer as number).toBeCloseTo(
                oracle(task.n, task.k, task.w),
                9,
            );
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? lines.length).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(second).toEqual(first);
    });
});

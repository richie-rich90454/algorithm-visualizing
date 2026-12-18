/** colonel-blotto.test.ts - Exhaustive best-response oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./colonel-blotto";
import type { VisualFrame } from "@/types";

/** All ways to split total troops into parts nonnegative integers. */
function compositions(total: number, parts: number): number[][] {
    if (parts === 1) return [[total]];
    const result: number[][] = [];
    for (let a = 0; a <= total; a += 1) {
        for (const rest of compositions(total - a, parts - 1)) result.push([a, ...rest]);
    }
    return result;
}

function payoff(allocation: number[], enemy: number[], values: number[]): number {
    return allocation.reduce((sum, a, i) => sum + values[i]! * Math.sign(a - enemy[i]!), 0);
}

function checkFrames(frames: VisualFrame[], fields: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(fields * 2);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("colonel-blotto", () => {
    it("matches an exhaustive best response on small games", () => {
        const cases: Array<{ troops: number; enemy: number[]; values: number[] }> = [
            { troops: 10, enemy: [3, 2, 5], values: [1, 2, 3] },
            { troops: 7, enemy: [1, 1], values: [2, 3] },
            { troops: 12, enemy: [4, 4, 4, 4], values: [1, 1, 1, 1] },
            { troops: 5, enemy: [0, 0, 0], values: [1, 2, 3] },
            { troops: 9, enemy: [2, 6, 1], values: [5, 1, 4] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.enemy.length);
            const final = frames[frames.length - 1]!.meta;
            const allocation = final["allocation"] as number[];
            expect(allocation.reduce((a, b) => a + b, 0)).toBe(input.troops);

            const all = compositions(input.troops, input.enemy.length);
            const best = Math.max(
                ...all.map((candidate) => payoff(candidate, input.enemy, input.values)),
            );
            expect(Number(final["payoff"])).toBe(best);
            expect(payoff(allocation, input.enemy, input.values)).toBe(best);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

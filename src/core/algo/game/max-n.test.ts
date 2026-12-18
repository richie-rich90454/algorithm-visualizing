/**
 * max-n.test.ts - Memoized Max^n oracle, payoff conservation, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./max-n";
import type { VisualFrame } from "@/types";

/** Independent memoized backward induction over explicit positions. */
function oracle(coins: number, takes: number[]): number[] {
    const memo = new Map<string, number[]>();
    const solve = (remaining: number, scores: number[], player: number): number[] => {
        if (remaining === 0) return [...scores];
        const key = `${remaining}|${scores.join(",")}|${player}`;
        const cached = memo.get(key);
        if (cached) return cached;
        let best: number[] | null = null;
        for (const take of takes) {
            if (take > remaining) continue;
            const next = [...scores];
            next[player] = (next[player] ?? 0) + take;
            const child = solve(remaining - take, next, (player + 1) % 3);
            if (best === null || child[player]! > best[player]!) best = child;
        }
        const value = best ?? [...scores];
        memo.set(key, value);
        return value;
    };
    return solve(coins, [0, 0, 0], 0);
}

/** Number of terminal nodes in the unshared game tree. */
function countLeaves(remaining: number, takes: number[]): number {
    if (remaining === 0) return 1;
    return takes
        .filter((take) => take <= remaining)
        .reduce((sum, take) => sum + countLeaves(remaining - take, takes), 0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Max^n", () => {
    it("matches an independent backward-induction oracle", () => {
        const cases: Array<{ coins: number; takes: number[] }> = [
            { coins: 6, takes: [1, 2] },
            { coins: 5, takes: [1, 2] },
            { coins: 7, takes: [1, 3] },
            { coins: 4, takes: [1, 2, 3] },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const expected = oracle(testCase.coins, testCase.takes);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["vector"]).toEqual(expected);
            const terminalFrames = frames.filter(
                (frame) => frame.meta["phase"] === "terminal",
            ).length;
            expect(terminalFrames).toBe(countLeaves(testCase.coins, testCase.takes));
        }
    });

    it("conserves the coins across the final payoff vector", () => {
        const frames = [...mod.run({ coins: 6, takes: [1, 2] })];
        const vector = frames[frames.length - 1]?.meta["vector"] as number[];
        expect(vector.reduce((sum, value) => sum + value, 0)).toBe(6);
        expect(vector.every((value) => value >= 0)).toBe(true);
    });

    it("counts one frame per visited node and reports it in meta", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const visited = frames.filter(
            (frame) => frame.meta["phase"] === "enter" || frame.meta["phase"] === "terminal",
        ).length;
        expect(frames[frames.length - 1]?.meta["nodes"]).toBe(visited);
    });

    it("emits deterministic frames and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});

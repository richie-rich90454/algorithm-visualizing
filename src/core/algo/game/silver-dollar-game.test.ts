/** silver-dollar-game.test.ts - Brute-force winner, move legality, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./silver-dollar-game";
import type { VisualFrame } from "@/types";

/** Exact normal-play solver over all legal slides. */
function winning(coins: number[], memo = new Map<string, boolean>()): boolean {
    const key = coins.join(",");
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    for (let i = 0; i < coins.length; i += 1) {
        const low = i === 0 ? 0 : coins[i - 1]! + 1;
        for (let position = low; position < coins[i]!; position += 1) {
            const next = [...coins];
            next[i] = position;
            if (!winning(next, memo)) {
                memo.set(key, true);
                return true;
            }
        }
    }
    memo.set(key, false);
    return false;
}

/** Every subset of the given size from the available squares. */
function combinations(squares: number[], size: number): number[][] {
    if (size === 0) return [[]];
    const result: number[][] = [];
    for (let i = 0; i <= squares.length - size; i += 1) {
        for (const rest of combinations(squares.slice(i + 1), size - 1)) {
            result.push([squares[i]!, ...rest]);
        }
    }
    return result;
}

function checkFrames(frames: VisualFrame[], strip: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(strip);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("SilverDollarGame", () => {
    it("agrees with the exact solver on small strips", () => {
        const strip = 6;
        const squares = Array.from({ length: strip }, (_, i) => i);
        for (let size = 1; size <= 3; size += 1) {
            for (const coins of combinations(squares, size)) {
                const frames = [...mod.run({ coins, strip })];
                checkFrames(frames, strip);
                expect(Boolean(frames[frames.length - 1]!.meta["winner"])).toBe(winning(coins));
            }
        }
    });

    it("makes a legal move that leaves a zero xor", () => {
        for (const coins of [
            [0, 2, 5, 8],
            [0, 1, 4],
            [1, 3, 6, 9],
            [0, 3],
        ]) {
            const strip = 12;
            const frames = [...mod.run({ coins, strip })];
            const initial = frames[0]!.meta["nim"] as number;
            const final = frames[frames.length - 1]!.meta;
            const after = final["coins"] as number[];
            if (initial === 0) {
                expect(after).toEqual(coins);
                continue;
            }
            expect(Number(final["nim"])).toBe(0);
            expect(after.length).toBe(coins.length);
            const changed = after.map((c, i) => (c !== coins[i] ? i : -1)).filter((i) => i >= 0);
            expect(changed.length).toBe(1);
            const index = changed[0]!;
            expect(after[index]!).toBeLessThan(coins[index]!);
            expect(after[index]!).toBeGreaterThan(index === 0 ? -1 : after[index - 1]!);
        }
    });

    it("exercises every pseudocode line in the default run", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});

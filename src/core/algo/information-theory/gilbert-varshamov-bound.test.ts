/**
 * gilbert-varshamov-bound.test.ts - Ball volume and bound properties.
 */

import { describe, expect, it } from "vitest";
import mod from "./gilbert-varshamov-bound";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], d: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(d * 3 + 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("gilbert-varshamov");
    });
}

/** Independent binomial via Pascal's triangle. */
function choose(n: number, k: number): number {
    const table: number[][] = [];
    for (let i = 0; i <= n; i += 1) {
        table[i] = [];
        for (let j = 0; j <= i; j += 1) {
            table[i]![j] = j === 0 || j === i ? 1 : (table[i - 1]![j - 1] ?? 0) + (table[i - 1]![j] ?? 0);
        }
    }
    return table[n]?.[k] ?? 0;
}

function ballVolume(n: number, d: number): number {
    let total = 0;
    for (let i = 0; i <= d - 1; i += 1) total += choose(n, i);
    return total;
}

describe("Gilbert-Varshamov Bound", () => {
    it("computes the ball volume and bound for n = 7, d = 3", () => {
        const frames = [...mod.run({ n: 7, d: 3 })];
        checkFrames(frames, 3);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["volume"])).toBe(29);
        expect(Number(meta?.["bound"])).toBeCloseTo(128 / 29, 5);
        expect(Number(meta?.["guaranteed"])).toBe(5);
    });

    it("degenerates correctly at d = 1 and d = n+1", () => {
        const low = [...mod.run({ n: 6, d: 1 })];
        expect(Number(low[low.length - 1]?.meta["volume"])).toBe(1);
        expect(Number(low[low.length - 1]?.meta["bound"])).toBe(64);
        const high = [...mod.run({ n: 6, d: 7 })];
        expect(Number(high[high.length - 1]?.meta["volume"])).toBe(64);
        expect(Number(high[high.length - 1]?.meta["bound"])).toBe(1);
    });

    it("agrees with an independent volume and never exceeds 2^n", () => {
        for (const [n, d] of [[5, 2], [9, 4], [10, 5], [8, 3]] as Array<[number, number]>) {
            const frames = [...mod.run({ n, d })];
            const meta = frames[frames.length - 1]?.meta;
            const volume = ballVolume(n, d);
            expect(Number(meta?.["volume"])).toBe(volume);
            expect(Number(meta?.["bound"])).toBeCloseTo(2 ** n / volume, 5);
            expect(Number(meta?.["bound"])).toBeLessThanOrEqual(2 ** n + 1e-9);
        }
    });

    it("is monotone non-increasing in d", () => {
        const values = [1, 2, 3, 4, 5].map((d) => Number([...mod.run({ n: 8, d })].slice(-1)[0]?.meta["bound"]));
        for (let i = 1; i < values.length; i += 1) expect(values[i]).toBeLessThanOrEqual(values[i - 1]! + 1e-9);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

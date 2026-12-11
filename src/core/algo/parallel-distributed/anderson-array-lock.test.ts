/** anderson-array-lock.test.ts - Mutual exclusion, FIFO handoff, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./anderson-array-lock";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], threads: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(threads);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("anderson-array-lock", () => {
    it("never lets two threads hold the lock at once", () => {
        for (const threads of [2, 4, 6]) {
            const frames = [...mod.run({ threads, spins: 2 })];
            checkFrames(frames, threads);
            for (const frame of frames) {
                const holders = frame.entities.filter((e) => e.state === "active");
                expect(holders.length).toBeLessThanOrEqual(1);
                const flags = frame.meta["flags"] as boolean[];
                expect(flags.filter(Boolean).length).toBeLessThanOrEqual(1);
            }
        }
    });

    it("hands the lock off in slot order exactly once per thread", () => {
        const threads = 5;
        const frames = [...mod.run({ threads, spins: 1 })];
        const entered = frames
            .filter((f) => f.codeLineNumber === 3 && String(f.description).includes("enters the critical section"))
            .map((f) => Number(f.meta["holder"]));
        expect(entered).toEqual([0, 1, 2, 3, 4]);
        const final = frames[frames.length - 1]!.meta;
        expect((final["done"] as number[]).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
        expect((final["flags"] as boolean[])[0]).toBe(true);
    });

    it("spins only on the waiting thread's own slot", () => {
        const frames = [...mod.run({ threads: 4, spins: 3 })];
        const spinFrames = frames.filter((f) => f.codeLineNumber === 2);
        expect(spinFrames.length).toBe(9);
        for (const frame of spinFrames) {
            const spinner = frame.entities.find((e) => e.state === "comparing");
            expect(spinner).toBeDefined();
            expect(spinner!.metadata["flag"]).toBe(false);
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

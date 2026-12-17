/**
 * hierarchical-timing-wheel.test.ts - Naive timer reference, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hierarchical-timing-wheel";
import type { VisualFrame } from "@/types";

type Timer = { id: string; expire: number };

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Naive reference: at each tick fire every timer whose expiry has passed. */
function reference(timers: Timer[], ticks: number): Array<{ id: string; time: number }> {
    const fired: Array<{ id: string; time: number }> = [];
    for (let now = 0; now < ticks; now += 1) {
        for (const timer of timers) {
            if (timer.expire === now) fired.push({ id: timer.id, time: now });
        }
    }
    return fired;
}

describe("Hierarchical Timing Wheel", () => {
    it("fires every timer exactly at its expiry, matching the naive reference", () => {
        const cases: Array<{ timers: Timer[]; ticks: number }> = [
            {
                timers: [
                    { id: "a", expire: 2 },
                    { id: "b", expire: 5 },
                    { id: "c", expire: 9 },
                    { id: "d", expire: 14 },
                ],
                ticks: 16,
            },
            {
                timers: [
                    { id: "x", expire: 0 },
                    { id: "y", expire: 3 },
                    { id: "z", expire: 7 },
                ],
                ticks: 12,
            },
            {
                timers: [
                    { id: "p", expire: 15 },
                    { id: "q", expire: 1 },
                    { id: "r", expire: 8 },
                ],
                ticks: 20,
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const finalFired = frames[frames.length - 1]?.meta["fired"] as string[];
            expect(finalFired).toEqual(reference(testCase.timers, testCase.ticks).map((f) => f.id));
        }
    });

    it("never reports a timer before its expiry", () => {
        const timers: Timer[] = [
            { id: "a", expire: 6 },
            { id: "b", expire: 2 },
            { id: "c", expire: 11 },
        ];
        const frames = [...mod.run({ timers, ticks: 14 })];
        checkFrames(frames);
        const byId = new Map(timers.map((t) => [t.id, t.expire]));
        const seen = new Set<string>();
        for (const frame of frames) {
            const now = Number(frame.meta["now"]);
            for (const id of frame.meta["fired"] as string[]) {
                expect(now).toBeGreaterThanOrEqual(byId.get(id) ?? 0);
                seen.add(id);
            }
        }
        expect([...seen].sort()).toEqual(["a", "b", "c"]);
    });

    it("cascades coarse buckets as the fine wheel wraps", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["cascades"])).toBeGreaterThan(0);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

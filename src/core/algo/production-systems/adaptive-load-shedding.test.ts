/** adaptive-load-shedding.test.ts - Independent reference loop, accounting identities, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { simulateLoadShedding } from "./adaptive-load-shedding";
import type { VisualFrame } from "@/types";

/** Independent reference written with a while loop and local copies. */
function reference(arrivals: number[], capacity: number, target: number, initialLimit: number) {
    const maxLimit = Math.max(initialLimit, target * 3);
    let limit = initialLimit;
    let queue = 0;
    let admitted = 0;
    let shed = 0;
    let peak = 0;
    const queues: number[] = [];
    const limits: number[] = [];
    const admittedPerTick: number[] = [];
    const shedPerTick: number[] = [];
    for (let t = 0; t < arrivals.length; t += 1) {
        let remaining = queue;
        let served = 0;
        while (remaining > 0 && served < capacity) {
            remaining -= 1;
            served += 1;
        }
        queue = remaining;
        if (queue > target) {
            limit = Math.max(1, Math.floor(limit * 0.75));
        } else {
            limit = Math.min(maxLimit, limit + 1);
        }
        const free = Math.max(0, limit - queue);
        const take = Math.min(arrivals[t] ?? 0, free);
        queue += take;
        admitted += take;
        shed += (arrivals[t] ?? 0) - take;
        peak = Math.max(peak, queue);
        queues.push(queue);
        limits.push(limit);
        admittedPerTick.push(take);
        shedPerTick.push((arrivals[t] ?? 0) - take);
    }
    return {
        queues,
        limits,
        admittedPerTick,
        shedPerTick,
        admitted,
        shed,
        peak,
        finalLimit: limit,
    };
}

function checkFrames(frames: VisualFrame[], ticks: number, pseudocodeLength: number): void {
    expect(frames.length).toBe(ticks * 4 + 2);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(ticks);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Adaptive Load Shedding", () => {
    it("matches an independent reference loop on several traces", () => {
        const cases: Array<{
            arrivals: number[];
            capacity: number;
            target: number;
            limit: number;
        }> = [
            { arrivals: [4, 6, 8, 10, 12, 9, 7, 11, 13, 8], capacity: 6, target: 6, limit: 10 },
            { arrivals: [1, 1, 1, 1], capacity: 1, target: 2, limit: 4 },
            { arrivals: [20, 20, 20, 20, 20], capacity: 5, target: 3, limit: 8 },
            { arrivals: [0, 5, 0, 5, 0], capacity: 3, target: 4, limit: 6 },
        ];
        for (const testCase of cases) {
            const result = simulateLoadShedding(
                testCase.arrivals,
                testCase.capacity,
                testCase.target,
                testCase.limit,
            );
            const expected = reference(
                testCase.arrivals,
                testCase.capacity,
                testCase.target,
                testCase.limit,
            );
            expect(result.ticks.map((t) => t.queue)).toEqual(expected.queues);
            expect(result.ticks.map((t) => t.limit)).toEqual(expected.limits);
            expect(result.ticks.map((t) => t.admitted)).toEqual(expected.admittedPerTick);
            expect(result.ticks.map((t) => t.shed)).toEqual(expected.shedPerTick);
            expect(result.admitted).toBe(expected.admitted);
            expect(result.shed).toBe(expected.shed);
            expect(result.peakQueue).toBe(expected.peak);
            expect(result.finalLimit).toBe(expected.finalLimit);
        }
    });

    it("keeps arrivals conserved and the queue within the limit", () => {
        const arrivals = [4, 6, 8, 10, 12, 9, 7, 11, 13, 8];
        const result = simulateLoadShedding(arrivals, 6, 6, 10);
        const totalArrivals = arrivals.reduce((a, b) => a + b, 0);
        expect(result.admitted + result.shed).toBe(totalArrivals);
        for (const entry of result.ticks) {
            expect(entry.admitted + entry.shed).toBeLessThanOrEqual(arrivals[entry.tick] ?? 0);
            expect(entry.queue).toBeGreaterThanOrEqual(0);
            expect(entry.queue).toBeLessThanOrEqual(entry.limit);
            expect(entry.admitted).toBeGreaterThanOrEqual(0);
        }
        expect(result.shed).toBeGreaterThan(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as { arrivals: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.arrivals.length, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        expect(Number(final?.["admitted"]) + Number(final?.["shed"])).toBe(
            input.arrivals.reduce((a, b) => a + b, 0),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

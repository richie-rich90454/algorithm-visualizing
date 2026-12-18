/** cache-stampede-early-expiration.test.ts - Independent policy simulation, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { simulateStampede } from "./cache-stampede-early-expiration";
import type { VisualFrame } from "@/types";

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

/** Independent re-implementation of both policies over shared draws. */
function reference(
    steps: number,
    arrivals: number,
    ttl: number,
    beta: number,
    delta: number,
    seed: number,
) {
    const random = lcg(seed);
    const draws: number[][] = [];
    for (let t = 0; t < steps; t += 1) {
        draws.push(Array.from({ length: arrivals }, () => 0.0005 + 0.999 * random()));
    }
    const policy = (early: boolean) => {
        let expiry = ttl;
        let refreshes = 0;
        let waiters = 0;
        let peakWaiters = 0;
        const perStep: number[] = [];
        for (let t = 0; t < steps; t += 1) {
            let want = 0;
            for (const u of draws[t]!) {
                if ((early ? t - delta * beta * Math.log(u) : t) >= expiry) want += 1;
            }
            if (want > 0) {
                refreshes += 1;
                waiters += want - 1;
                expiry = t + ttl;
            }
            peakWaiters = Math.max(peakWaiters, Math.max(0, want - 1));
            perStep.push(want);
        }
        return { perStep, refreshes, waiters, peakWaiters };
    };
    return { naive: policy(false), xfetch: policy(true) };
}

function checkFrames(frames: VisualFrame[], steps: number): void {
    expect(frames.length).toBe(steps + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * steps);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(steps);
    });
}

describe("Cache Stampede Early Expiration", () => {
    it("matches an independent simulation for several configurations", () => {
        const cases = [
            { steps: 24, arrivals: 4, ttl: 6, beta: 1, delta: 1, seed: 7 },
            { steps: 12, arrivals: 2, ttl: 3, beta: 2, delta: 1, seed: 11 },
            { steps: 30, arrivals: 6, ttl: 5, beta: 0.5, delta: 2, seed: 3 },
            { steps: 8, arrivals: 1, ttl: 2, beta: 1, delta: 1, seed: 5 },
        ];
        for (const testCase of cases) {
            const result = simulateStampede(
                testCase.steps,
                testCase.arrivals,
                testCase.ttl,
                testCase.beta,
                testCase.delta,
                testCase.seed,
            );
            const expected = reference(
                testCase.steps,
                testCase.arrivals,
                testCase.ttl,
                testCase.beta,
                testCase.delta,
                testCase.seed,
            );
            expect(result.naive.perStep).toEqual(expected.naive.perStep);
            expect(result.xfetch.perStep).toEqual(expected.xfetch.perStep);
            expect(result.naive.refreshes).toBe(expected.naive.refreshes);
            expect(result.xfetch.refreshes).toBe(expected.xfetch.refreshes);
            expect(result.naive.waiters).toBe(expected.naive.waiters);
            expect(result.xfetch.waiters).toBe(expected.xfetch.waiters);
            expect(result.naive.peakWaiters).toBe(expected.naive.peakWaiters);
            expect(result.xfetch.peakWaiters).toBe(expected.xfetch.peakWaiters);
        }
    });

    it("smooths the herd on the default workload", () => {
        const result = simulateStampede(24, 4, 6, 1, 1, 7);
        expect(result.naive.peakWaiters).toBe(3);
        expect(result.xfetch.peakWaiters).toBeLessThan(result.naive.peakWaiters);
        expect(result.xfetch.waiters).toBeLessThan(result.naive.waiters);
    });

    it("reports the same totals in well-formed frames", () => {
        const input = mod.defaultInput as { steps: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, input.steps);
        const result = simulateStampede(24, 4, 6, 1, 1, 7);
        const final = frames[frames.length - 1]!.meta;
        expect(final["naivePeak"]).toBe(result.naive.peakWaiters);
        expect(final["xfetchPeak"]).toBe(result.xfetch.peakWaiters);
        expect(final["naiveRefreshes"]).toBe(result.naive.refreshes);
        expect(final["xfetchRefreshes"]).toBe(result.xfetch.refreshes);
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

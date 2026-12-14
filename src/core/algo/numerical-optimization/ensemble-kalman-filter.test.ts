/**
 * ensemble-kalman-filter.test.ts - Exact Kalman filter oracle, gain bounds,
 * frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ensemble-kalman-filter";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], members: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(members + 2);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("ensemble-kalman-filter", () => {
    it("tracks an exact Kalman filter on the same observations", () => {
        const input = mod.defaultInput as { processNoise: number; observationNoise: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, Number(frames[0]?.meta["ensembleSize"]));

        const q = input.processNoise * input.processNoise;
        const r = input.observationNoise * input.observationNoise;
        let mean = Number(frames[0]?.meta["mean"]);
        let covariance = Number(frames[0]?.meta["variance"]);

        for (const frame of frames.slice(1)) {
            const phase = frame.meta["phase"];
            const observation = Number(frame.meta["observation"]);
            if (phase === "observe") {
                mean += 1;
                covariance += q;
            }
            if (phase === "estimate") {
                const gain = covariance / (covariance + r);
                mean += gain * (observation - mean);
                covariance = (1 - gain) * covariance;
                expect(Math.abs(Number(frame.meta["estimate"]) - mean)).toBeLessThan(1.5);
            }
        }
        const final = frames.at(-1)?.meta;
        expect(Number(final?.["error"])).toBeLessThan(2);
        expect(Number(final?.["estimate"])).toBeGreaterThan(0);
    });

    it("keeps the gain in [0, 1] and shrinks the spread after the analysis", () => {
        for (const frame of mod.run(mod.defaultInput)) {
            if (frame.meta["phase"] !== "gain") continue;
            const gain = Number(frame.meta["gain"]);
            const prior = Number(frame.meta["priorVariance"]);
            expect(gain).toBeGreaterThan(0);
            expect(gain).toBeLessThanOrEqual(1);
            expect(gain).toBeCloseTo(prior / (prior + 1), 12);
        }
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.meta["phase"] !== "analysis") continue;
            const prior = Number(frame.meta["priorVariance"]);
            const posterior = Number(frame.meta["variance"]);
            expect(posterior).toBeGreaterThanOrEqual(0);
            expect(posterior).toBeLessThanOrEqual(prior + 1e-9);
        }
    });

    it("reports an estimate equal to the member mean", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.meta["phase"] !== "estimate" && frame.meta["phase"] !== "done") continue;
            const members = frame.entities
                .filter((entity) => entity.metadata["role"] === "member")
                .map((entity) => Number(entity.value));
            const average = members.reduce((a, b) => a + b, 0) / members.length;
            expect(Number(frame.meta["estimate"])).toBeCloseTo(average, 10);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/** hedged-requests.test.ts - Independent policy check, percentile oracle, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./hedged-requests";
import type { VisualFrame } from "@/types";

function percentile(values: number[], p: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    const rank = Math.max(1, Math.ceil(p * sorted.length));
    return sorted[Math.min(sorted.length, rank) - 1] ?? 0;
}

function checkFrames(frames: VisualFrame[], count: number): void {
    expect(frames.length).toBeGreaterThan(count);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(count);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Hedged Requests", () => {
    it("applies the first-response policy independently", () => {
        const input = mod.defaultInput as { requests: number; hedgeDelay: number; seed: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.requests);
        const final = frames[frames.length - 1]?.meta;
        const effective = final?.["effective"] as number[];
        const primary = final?.["primary"] as number[];
        const hedge = final?.["hedge"] as number[];
        expect(effective.length).toBe(input.requests);
        for (let i = 0; i < input.requests; i += 1) {
            const expected = Math.min(primary[i] ?? 0, (hedge[i] ?? 0) + input.hedgeDelay);
            expect(effective[i]).toBe(expected);
            expect(effective[i] ?? 0).toBeLessThanOrEqual(primary[i] ?? 0);
        }
    });

    it("reports percentiles that match a recomputation", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const effective = final?.["effective"] as number[];
        const plain = final?.["plain"] as number[];
        expect(final?.["p95Hedged"]).toBe(percentile(effective, 0.95));
        expect(final?.["p99Hedged"]).toBe(percentile(effective, 0.99));
        expect(final?.["p95Plain"]).toBe(percentile(plain, 0.95));
        expect(final?.["p99Plain"]).toBe(percentile(plain, 0.99));
        expect(percentile(effective, 0.99)).toBeLessThanOrEqual(percentile(plain, 0.99));
    });

    it("hedges at least one slow request in the default stream", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["saved"])).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

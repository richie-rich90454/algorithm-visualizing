/**
 * selective-repeat-arq.test.ts - Replay-based invariants, in-order delivery,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./selective-repeat-arq";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], total: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * total);
        expect(frame.entities.filter((e) => e.metadata["row"] === 0)).toHaveLength(total);
        expect(frame.entities.filter((e) => e.metadata["row"] === 1)).toHaveLength(total);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("selective-repeat-arq", () => {
    it("delivers every frame exactly once and in order", () => {
        const input = mod.defaultInput as { total: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, input.total);
        const final = frames.at(-1)?.meta;
        expect(final?.["complete"]).toBe(true);
        expect(final?.["delivered"]).toBe(input.total);
        expect(final?.["expected"]).toBe(input.total);
        expect(final?.["base"]).toBe(input.total);
        expect(final?.["retransmissions"]).toBeGreaterThan(0);
        expect(final?.["drops"]).toBeGreaterThan(0);
    });

    it("keeps the window invariants at every frame", () => {
        const input = mod.defaultInput as { window: number; total: number };
        let previousExpected = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            const base = Number(frame.meta["base"]);
            const expected = Number(frame.meta["expected"]);
            const delivered = Number(frame.meta["delivered"]);
            const window = Number(frame.meta["window"]);
            const acked = frame.meta["acked"] as number[];
            const buffered = frame.meta["buffered"] as number[];

            expect(expected).toBe(delivered);
            expect(expected).toBeGreaterThanOrEqual(previousExpected);
            previousExpected = expected;
            expect(base).toBeGreaterThanOrEqual(0);
            expect(base).toBeLessThanOrEqual(expected);
            expect(expected).toBeLessThanOrEqual(base + window);
            expect(acked.every((seq, i) => i === 0 || seq > acked[i - 1]!)).toBe(true);
            expect(new Set(acked).size).toBe(acked.length);
            expect(buffered.every((seq) => seq > expected && seq < expected + window)).toBe(true);
            expect(buffered.some((seq) => seq < expected)).toBe(false);
            expect(Math.max(...acked, 0)).toBeLessThan(input.total);

            const deliveredCells = frame.entities.filter(
                (entity) => entity.metadata["row"] === 1 && entity.metadata["delivered"] === true,
            );
            expect(deliveredCells).toHaveLength(expected);
        }
    });

    it("never acknowledges a frame the receiver did not accept", () => {
        let previous = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            const acked = new Set(frame.meta["acked"] as number[]);
            for (const seq of previous) expect(acked.has(seq)).toBe(true);
            previous = acked;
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

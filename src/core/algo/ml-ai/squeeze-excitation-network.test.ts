/**
 * squeeze-excitation-network.test.ts - Independent forward pass from the
 * exposed weights, gate range, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./squeeze-excitation-network";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], channels: number): void {
    expect(frames.length).toBeGreaterThan(channels + 4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(channels);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Recompute the block with explicit loops from the weights in the first frame. */
function reference(channels: number[], weights1: number[][], weights2: number[][]) {
    const hidden = weights1.length;
    const descriptor = channels.slice();
    const pre = new Array<number>(hidden).fill(0);
    for (let h = 0; h < hidden; h += 1) {
        for (let i = 0; i < descriptor.length; i += 1) {
            pre[h] += (weights1[h]?.[i] ?? 0) * (descriptor[i] ?? 0);
        }
    }
    const bottleneck = pre.map((value) => (value > 0 ? value : 0));
    const scores = new Array<number>(channels.length).fill(0);
    for (let c = 0; c < channels.length; c += 1) {
        for (let h = 0; h < hidden; h += 1) {
            scores[c] += (weights2[c]?.[h] ?? 0) * (bottleneck[h] ?? 0);
        }
    }
    const gate = scores.map((value) => 1 / (1 + Math.exp(-value)));
    const scaled = channels.map((value, index) => value * (gate[index] ?? 0));
    return { gate, scaled };
}

describe("SqueezeExcitationNetwork", () => {
    it("matches an independent forward pass and keeps gates in (0, 1)", () => {
        const input = mod.defaultInput as { channels: number[]; reduction: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.channels.length);
        const weights1 = frames[0]?.meta["weights1"] as number[][];
        const weights2 = frames[0]?.meta["weights2"] as number[][];
        const expected = reference(input.channels, weights1, weights2);
        const final = frames[frames.length - 1];
        const gate = final?.meta["gate"] as number[];
        const scaled = final?.meta["scaled"] as number[];
        expect(gate.length).toBe(input.channels.length);
        gate.forEach((value, index) => {
            expect(value).toBeGreaterThan(0);
            expect(value).toBeLessThan(1);
            expect(value).toBeCloseTo(expected.gate[index] ?? 0, 12);
            expect(scaled[index]).toBeCloseTo(expected.scaled[index] ?? 0, 12);
        });
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

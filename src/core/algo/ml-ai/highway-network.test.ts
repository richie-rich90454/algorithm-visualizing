/**
 * highway-network.test.ts - Independent forward pass, gate bounds, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./highway-network";
import type { VisualFrame } from "@/types";

interface Layer {
    wt: number[][];
    bt: number[];
    wh: number[][];
    bh: number[];
}

interface Input {
    input: number[];
    layers: Layer[];
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

/** Recompute the highway stack from the formulas, independently of the module. */
function reference(input: Input): number[] {
    let x = [...input.input];
    for (const layer of input.layers) {
        const gate = layer.wt.map((row, i) =>
            sigmoid(row.reduce((s, w, j) => s + w * (x[j] ?? 0), layer.bt[i] ?? 0)),
        );
        const candidate = layer.wh.map((row, i) =>
            Math.tanh(row.reduce((s, w, j) => s + w * (x[j] ?? 0), layer.bh[i] ?? 0)),
        );
        x = gate.map((t, i) => t * (candidate[i] ?? 0) + (1 - t) * (x[i] ?? 0));
    }
    return x;
}

function checkFrames(frames: VisualFrame[], units: number): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(units * 4);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("HighwayNetwork", () => {
    it("matches the direct gate-and-candidate formula", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.input.length);
        const final = frames[frames.length - 1];
        const expected = reference(input);
        const actual = final?.meta["output"] as number[];
        actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i] ?? 0, 10));
    });

    it("keeps gates in the unit interval and blends consistently", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const gate = frame.meta["gate"] as number[];
            const candidate = frame.meta["candidate"] as number[];
            const source = frame.meta["input"] as number[];
            const output = frame.meta["output"] as number[];
            if (frame.meta["revealed"] === 3) {
                gate.forEach((t, i) => {
                    expect(t).toBeGreaterThanOrEqual(0);
                    expect(t).toBeLessThanOrEqual(1);
                    expect(output[i]).toBeCloseTo(t * (candidate[i] ?? 0) + (1 - t) * (source[i] ?? 0), 12);
                });
            }
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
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

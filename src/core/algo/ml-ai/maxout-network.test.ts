/**
 * maxout-network.test.ts - Independent forward pass, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maxout-network";
import type { VisualFrame } from "@/types";

interface Piece {
    w: number;
    b: number;
}

interface Input {
    inputs: number[];
    layers: Piece[][];
}

/** Recompute the network output directly from the definition of maxout. */
function reference(input: Input): number[] {
    let values = [...input.inputs];
    for (const pieces of input.layers) {
        values = values.map((x) => Math.max(...pieces.map((p) => p.w * x + p.b)));
    }
    return values;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(
        (mod.pseudocode ?? []).map((_, i) => i),
    );
}

describe("MaxoutNetwork", () => {
    it("matches the direct maximum-over-pieces definition", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.inputs.length);
        const final = frames[frames.length - 1];
        expect(final?.meta["values"]).toEqual(reference(input));
    });

    it("never drops below a piece inside each layer envelope", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        let pending: number[][] = [];
        for (const frame of frames) {
            const layer = Number(frame.meta["layer"]);
            const piece = Number(frame.meta["piece"]);
            const values = frame.meta["values"] as number[];
            if (piece >= 0) {
                pending.push(values);
            } else if (frame.meta["max"] === true) {
                const envelope = frame.meta["envelope"] as number[];
                for (const pieceValues of pending) {
                    pieceValues.forEach((v, i) => {
                        expect(envelope[i]).toBeGreaterThanOrEqual(v - 1e-12);
                    });
                }
                expect(envelope).toEqual(
                    input.inputs.map((_, i) => Math.max(...pending.map((p) => p[i] ?? -Infinity))),
                );
                pending = [];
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

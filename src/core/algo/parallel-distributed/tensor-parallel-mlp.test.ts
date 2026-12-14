/**
 * tensor-parallel-mlp.test.ts - Full single-device MLP oracle, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./tensor-parallel-mlp";
import type { VisualFrame } from "@/types";

const X = [
    [1, 2, 3, 4],
    [0, 1, 0, 1],
];
const W1 = [
    [1, 0, 1, 0],
    [0, 1, 0, 1],
    [1, 1, 0, 0],
    [0, 0, 1, 1],
];
const B1 = [1, 2, 0, -1];
const W2 = [
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 1],
];
const B2 = [0.5, -0.5];

/** Plain single-device forward pass written directly from the definition. */
function fullMlp(): number[][] {
    const hidden = X.map((row) =>
        W1[0]!.map((_, j) => row.reduce((sum, value, k) => sum + value * W1[k]![j]!, 0) + B1[j]!),
    );
    const activated = hidden.map((row) => row.map((value) => (value > 0 ? value : 0)));
    const out = activated.map((row) =>
        W2[0]!.map((_, j) => row.reduce((sum, value, k) => sum + value * W2[k]![j]!, 0) + B2[j]!),
    );
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("TensorParallelMlp", () => {
    it("matches the single-device forward pass", () => {
        const frames = [...mod.run({ ranks: 2 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const expected = fullMlp();
        const output = final.meta["output"] as number[][];
        expect(output.length).toBe(expected.length);
        output.forEach((row, i) => {
            expect(row.length).toBe(expected[i]!.length);
            row.forEach((value, j) => expect(value).toBeCloseTo(expected[i]![j]!, 12));
        });
    });

    it("all-reduce equals the sum of the rank shards", () => {
        const final = [...mod.run({ ranks: 2 })][0]!;
        const shards = final.meta["zShards"] as number[][][];
        const combined = final.meta["z"] as number[][];
        expect(shards.length).toBe(2);
        combined.forEach((row, i) => row.forEach((value, j) => {
            expect(value).toBeCloseTo(shards[0]![i]![j]! + shards[1]![i]![j]!, 12);
        }));
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});

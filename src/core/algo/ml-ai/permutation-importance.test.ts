/**
 * permutation-importance.test.ts - Independent k-NN oracle, permutation invariant, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./permutation-importance";
import type { VisualFrame } from "@/types";

interface Input {
    features: number[][];
    labels: number[];
    repeats: number;
    seed: number;
}

/** Independent leave-one-out nearest-neighbor accuracy built from sorted distances. */
function oracleAccuracy(features: number[][], labels: number[]): number {
    let hits = 0;
    for (let i = 0; i < features.length; i += 1) {
        const distances = features
            .map((row, j) => ({
                j,
                distance: row.reduce((sum, value, k) => sum + (value - (features[i]![k] ?? 0)) ** 2, 0),
            }))
            .filter((entry) => entry.j !== i)
            .sort((a, b) => a.distance - b.distance);
        const nearest = distances[0]?.j ?? -1;
        if (nearest >= 0 && labels[nearest] === labels[i]) {
            hits += 1;
        }
    }
    return hits / features.length;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    const dimensions = input.features[0]!.length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(dimensions * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Permutation Feature Importance", () => {
    it("matches an independent nearest-neighbor baseline", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        expect(Number(frames[0]!.meta["baseline"])).toBeCloseTo(oracleAccuracy(input.features, input.labels), 10);
    });

    it("only rearranges values within each shuffled column", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        let checked = 0;
        for (const frame of frames) {
            const shuffled = frame.meta["shuffled"];
            if (!Array.isArray(shuffled)) {
                continue;
            }
            const feature = Number(frame.meta["feature"]);
            const original = input.features.map((row) => row[feature] ?? 0);
            expect([...shuffled].sort((a, b) => Number(a) - Number(b))).toEqual([...original].sort((a, b) => a - b));
            checked += 1;
        }
        expect(checked).toBe(input.features[0]!.length * input.repeats);
    });

    it("reports the mean of the recorded drops", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const dimensions = input.features[0]!.length;
        const drops = new Map<string, number>();
        for (const frame of frames) {
            if (typeof frame.meta["drop"] === "number") {
                const feature = Number(frame.meta["feature"]);
                const repeat = Number(frame.meta["repeat"]);
                drops.set(`${feature}-${repeat}`, Number(frame.meta["drop"]));
            }
        }
        const final = frames[frames.length - 1]!.meta["meanDrop"] as number[];
        for (let feature = 0; feature < dimensions; feature += 1) {
            let total = 0;
            for (let repeat = 0; repeat < input.repeats; repeat += 1) {
                total += drops.get(`${feature}-${repeat}`) ?? 0;
            }
            expect(final[feature]).toBeCloseTo(total / input.repeats, 10);
        }
        expect(drops.size).toBe(dimensions * input.repeats);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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

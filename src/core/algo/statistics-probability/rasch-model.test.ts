/**
 * rasch-model.test.ts - Sufficient-statistic optimality, likelihood ascent,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rasch-model";
import type { VisualFrame } from "@/types";

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Rasch Item Response Model", () => {
    it("matches observed scores with expected scores at the fit", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const theta = final.meta["theta"] as number[];
        const b = final.meta["b"] as number[];
        const responses = final.meta["responses"] as number[][];

        const personMean = theta.reduce((sum, value) => sum + value, 0) / theta.length;
        expect(personMean).toBeCloseTo(0, 10);

        for (let i = 0; i < responses.length; i += 1) {
            let observed = 0;
            let expected = 0;
            for (let j = 0; j < responses[i]!.length; j += 1) {
                observed += responses[i]![j]!;
                expected += sigmoid(theta[i]! - b[j]!);
            }
            expect(expected).toBeCloseTo(observed, 6);
        }
        for (let j = 0; j < b.length; j += 1) {
            let observed = 0;
            let expected = 0;
            for (let i = 0; i < responses.length; i += 1) {
                observed += responses[i]![j]!;
                expected += sigmoid(theta[i]! - b[j]!);
            }
            expect(expected).toBeCloseTo(observed, 6);
        }
    });

    it("never decreases the log-likelihood", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const values = frames
            .filter((frame) => frame.codeLineNumber === 6)
            .map((frame) => Number(frame.meta["logLik"]));
        expect(values.length).toBeGreaterThan(1);
        for (let index = 1; index < values.length; index += 1) {
            expect(values[index]!).toBeGreaterThanOrEqual(values[index - 1]! - 1e-9);
        }
        expect(values[values.length - 1]!).toBeGreaterThan(values[0]!);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["theta"]).toEqual(b[b.length - 1]?.meta["theta"]);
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

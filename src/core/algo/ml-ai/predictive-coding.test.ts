/**
 * predictive-coding.test.ts - Independent reference, energy descent,
 * frame shape, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./predictive-coding";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    steps: number;
    lr: number;
}

interface ReferenceResult {
    h1: number[];
    h2: number[];
    energy: number;
    energies: number[];
}

/** Independent reimplementation of the two-layer relaxation. */
function reference(input: Input): ReferenceResult {
    const w1 = [
        [0.5, -0.3],
        [0.2, 0.6],
    ];
    const b1 = [0.1, -0.1];
    const w2 = [
        [0.4, 0.1],
        [-0.2, 0.5],
    ];
    const b2 = [0.05, 0];
    let h1 = [0.5, 0.5];
    let h2 = [0.2, 0.2];
    const energies: number[] = [];

    for (let t = 0; t < input.steps; t += 1) {
        const e0 = [0, 1].map(
            (i) => (input.x[i] ?? 0) - (b1[i]! + w1[i]!.reduce((acc, value, j) => acc + value * h1[j]!, 0)),
        );
        const e1 = [0, 1].map(
            (j) => h1[j]! - (b2[j]! + w2[j]!.reduce((acc, value, k) => acc + value * h2[k]!, 0)),
        );
        const h1Before = [...h1];
        const h2Before = [...h2];
        h1 = h1.map((value, j) => {
            const drive = w1.reduce((acc, row, i) => acc + row[j]! * e0[i]!, 0);
            return value + input.lr * (drive - e1[j]!);
        });
        h2 = h2.map((value, k) => {
            const drive = w2.reduce((acc, row, j) => acc + row[k]! * e1[j]!, 0);
            return value + input.lr * drive;
        });
        for (let i = 0; i < w1.length; i += 1) {
            b1[i] = b1[i]! + input.lr * e0[i]!;
            for (let j = 0; j < w1[i]!.length; j += 1) {
                w1[i]![j] = w1[i]![j]! + input.lr * e0[i]! * h1Before[j]!;
            }
        }
        for (let j = 0; j < w2.length; j += 1) {
            b2[j] = b2[j]! + input.lr * e1[j]!;
            for (let k = 0; k < w2[j]!.length; k += 1) {
                w2[j]![k] = w2[j]![k]! + input.lr * e1[j]! * h2Before[k]!;
            }
        }
        energies.push(0.5 * (e0.reduce((acc, value) => acc + value * value, 0) + e1.reduce((acc, value) => acc + value * value, 0)));
    }
    return { h1, h2, energy: energies[energies.length - 1] ?? 0, energies };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(8);
    });
}

describe("Predictive Coding", () => {
    it("matches an independent reference for activities and energy", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);

        const final = frames[frames.length - 1]!.meta;
        const h1 = final["h1"] as number[];
        const h2 = final["h2"] as number[];
        for (let i = 0; i < 2; i += 1) {
            expect(h1[i]!).toBeCloseTo(expected.h1[i]!, 8);
            expect(h2[i]!).toBeCloseTo(expected.h2[i]!, 8);
        }
        expect(Number(final["energy"])).toBeCloseTo(expected.energy, 8);

        const energyFrames = frames.filter((frame) => frame.codeLineNumber === 4).slice(0, input.steps);
        expect(energyFrames.length).toBe(input.steps);
        energyFrames.forEach((frame, index) => {
            expect(Number(frame.meta["energy"])).toBeCloseTo(expected.energies[index]!, 8);
        });
    });

    it("reduces the total prediction error over the run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const energies = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["energy"]));
        expect(energies[energies.length - 1]!).toBeLessThan(energies[0]!);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

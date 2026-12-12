/**
 * equilibrium-propagation.test.ts - Independent energy oracle, local-minimum
 * property, correlation update, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./equilibrium-propagation";
import type { VisualFrame } from "@/types";

interface Input {
    weights: number[][];
    visibleBias: number[];
    hiddenBias: number[];
    data: number[];
    beta: number;
    learningRate: number;
    maxSweeps: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function energy(
    visible: number[],
    hidden: number[],
    weights: number[][],
    visibleBias: number[],
    hiddenBias: number[],
    extra: number[],
): number {
    let total = 0;
    visible.forEach((v, i) => {
        hidden.forEach((h, j) => {
            total -= v * (weights[i]?.[j] ?? 0) * h;
        });
        total -= (visibleBias[i] ?? 0) * v + (extra[i] ?? 0) * v;
    });
    hidden.forEach((h, j) => {
        total -= (hiddenBias[j] ?? 0) * h;
    });
    return total;
}

function stateOf(frame: VisualFrame, visibleCount: number, hiddenCount: number) {
    const value = (id: string): number => Number(frame.entities.find((entity) => entity.id === id)?.value ?? 0);
    return {
        visible: Array.from({ length: visibleCount }, (_value, i) => value(`v${i}`)),
        hidden: Array.from({ length: hiddenCount }, (_value, j) => value(`h${j}`)),
    };
}

/** True when no single-unit flip would lower the energy. */
function isLocalMinimum(
    visible: number[],
    hidden: number[],
    weights: number[][],
    visibleBias: number[],
    hiddenBias: number[],
    extra: number[],
): boolean {
    const base = energy(visible, hidden, weights, visibleBias, hiddenBias, extra);
    for (let i = 0; i < visible.length; i += 1) {
        const flipped = visible.slice();
        flipped[i] = -(flipped[i] ?? 0);
        if (energy(flipped, hidden, weights, visibleBias, hiddenBias, extra) < base - 1e-12) {
            return false;
        }
    }
    for (let j = 0; j < hidden.length; j += 1) {
        const flipped = hidden.slice();
        flipped[j] = -(flipped[j] ?? 0);
        if (energy(visible, flipped, weights, visibleBias, hiddenBias, extra) < base - 1e-12) {
            return false;
        }
    }
    return true;
}

describe("Equilibrium Propagation", () => {
    it("settles the free phase at a local energy minimum", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const settled = frames.find((frame) => frame.meta["phase"] === "free-settled");
        expect(settled).toBeDefined();
        const { visible, hidden } = stateOf(settled!, input.weights.length, input.weights[0]?.length ?? 0);
        expect(isLocalMinimum(visible, hidden, input.weights, input.visibleBias, input.hiddenBias, [0, 0, 0].slice(0, visible.length))).toBe(true);
    });

    it("computes the weight update from the two correlation matrices", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const hiddenCount = input.weights[0]?.length ?? 0;
        const freeFrame = frames.find((frame) => frame.meta["phase"] === "free-correlations");
        expect(freeFrame).toBeDefined();
        const free = freeFrame!.meta["correlations"] as number[][];
        const nudgedFrames = frames.filter((frame) => frame.meta["phase"] === "nudged");
        const lastNudged = nudgedFrames[nudgedFrames.length - 1];
        expect(lastNudged).toBeDefined();
        const { visible, hidden } = stateOf(lastNudged!, input.weights.length, hiddenCount);
        const updateFrame = frames.find((frame) => frame.meta["phase"] === "update");
        expect(updateFrame).toBeDefined();
        const delta = updateFrame!.meta["delta"] as number[][];
        input.weights.forEach((row, i) => {
            row.forEach((_weight, j) => {
                const expected = visible[i]! * hidden[j]! - (free[i]?.[j] ?? 0);
                expect(delta[i]?.[j]).toBeCloseTo(expected, 12);
            });
        });
        const finalWeights = frames[frames.length - 1]?.meta["weights"] as number[][];
        input.weights.forEach((row, i) => {
            row.forEach((weight, j) => {
                expect(finalWeights[i]?.[j]).toBeCloseTo(weight + (input.learningRate * (delta[i]?.[j] ?? 0)) / input.beta, 12);
            });
        });
    });

    it("never increases the free-phase energy", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const init = Number(frames[0]?.meta["energy"]);
        const settled = frames.find((frame) => frame.meta["phase"] === "free-settled");
        expect(Number(settled?.meta["energy"])).toBeLessThanOrEqual(init + 1e-12);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

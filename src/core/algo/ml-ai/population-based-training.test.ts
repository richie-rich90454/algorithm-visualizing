/**
 * population-based-training.test.ts - Independent PBT loop, monotone best
 * loss, learning-rate bounds, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./population-based-training";
import type { VisualFrame } from "@/types";

interface Input {
    population: number;
    generations: number;
    seed: number;
    target: number;
    lrMin: number;
    lrMax: number;
}

interface Member {
    weight: number;
    lr: number;
    loss: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Independent reimplementation of the population-based training loop. */
function reference(input: Input): { bestLoss: number; bestLr: number; perGeneration: number[] } {
    const rng = makeRng(input.seed);
    const members: Member[] = [];
    for (let i = 0; i < input.population; i += 1) {
        const weight = (rng() * 2 - 1) * 4;
        const lr = input.lrMin + rng() * (input.lrMax - input.lrMin);
        members.push({ weight, lr, loss: 0.5 * (weight - input.target) ** 2 });
    }
    const bestIndex = (): number => {
        let best = 0;
        for (let i = 1; i < members.length; i += 1) {
            if ((members[i]?.loss ?? Infinity) < (members[best]?.loss ?? Infinity)) best = i;
        }
        return best;
    };
    const perGeneration: number[] = [];
    for (let generation = 0; generation < input.generations; generation += 1) {
        for (const member of members) {
            member.weight -= member.lr * (member.weight - input.target);
            member.loss = 0.5 * (member.weight - input.target) ** 2;
        }
        const order = members
            .map((_, index) => index)
            .sort((a, b) => ((members[a]?.loss ?? Infinity) - (members[b]?.loss ?? Infinity)) || a - b);
        const top = Math.max(1, Math.floor(input.population / 2));
        for (let rank = top; rank < order.length; rank += 1) {
            const donor = members[order[rank % top] ?? 0];
            const victim = members[order[rank] ?? 0];
            if (donor && victim) {
                victim.weight = donor.weight;
                victim.lr = donor.lr;
                victim.loss = donor.loss;
            }
        }
        for (let rank = top; rank < order.length; rank += 1) {
            const member = members[order[rank] ?? 0];
            if (member) {
                const factor = 0.8 + 0.4 * rng();
                member.lr = Math.min(input.lrMax, Math.max(input.lrMin, member.lr * factor));
            }
        }
        perGeneration.push(members[bestIndex()]?.loss ?? 0);
    }
    const best = members[bestIndex()];
    return { bestLoss: best?.loss ?? 0, bestLr: best?.lr ?? 0, perGeneration };
}

function checkFrames(frames: VisualFrame[], population: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(population);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? 0);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("Population-Based Training", () => {
    it("matches an independent loop at every generation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.population);
        const expected = reference(input);
        for (let generation = 0; generation < input.generations; generation += 1) {
            const explore = frames[5 + generation * 5];
            expect(Number(explore?.meta["bestLoss"])).toBeCloseTo(expected.perGeneration[generation] ?? 0, 10);
        }
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["bestLoss"])).toBeCloseTo(expected.bestLoss, 10);
        expect(Number(final?.meta["bestLr"])).toBeCloseTo(expected.bestLr, 10);
    });

    it("never increases the best loss and keeps learning rates in bounds", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        let previous = Infinity;
        for (const frame of frames) {
            const best = Number(frame.meta["bestLoss"]);
            expect(best).toBeLessThanOrEqual(previous + 1e-12);
            previous = best;
            for (const entity of frame.entities) {
                const lr = Number(entity.metadata["lr"]);
                expect(lr).toBeGreaterThanOrEqual(input.lrMin - 1e-9);
                expect(lr).toBeLessThanOrEqual(input.lrMax + 1e-9);
            }
        }
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run({ seed: 11 })].map((frame) => frame.meta["bestLoss"]);
        const b = [...mod.run({ seed: 11 })].map((frame) => frame.meta["bestLoss"]);
        expect(a).toEqual(b);
        const c = [...mod.run({ seed: 12 })].map((frame) => frame.meta["bestLoss"]);
        expect(c).not.toEqual(a);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

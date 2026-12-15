/**
 * typical-sampling.test.ts - Independent entropy and typical-set oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./typical-sampling";
import type { VisualFrame } from "@/types";

interface Input {
    weights: number[];
    tau: number;
}

/** Rebuild the typical set from scratch with a different code path. */
function reference(input: Input) {
    const total = input.weights.reduce((a, b) => a + b, 0);
    const probs = input.weights.map((w) => w / total);
    let entropy = 0;
    for (const p of probs) {
        entropy -= p * Math.log(p);
    }
    const ranked = probs
        .map((p, index) => ({ index, score: Math.abs(-Math.log(p) - entropy) }))
        .sort((a, b) => a.score - b.score || a.index - b.index);
    const kept: number[] = [];
    let mass = 0;
    for (const entry of ranked) {
        kept.push(entry.index);
        mass += probs[entry.index] ?? 0;
        if (mass >= input.tau) {
            break;
        }
    }
    return { entropy, probs, ranked, kept, mass };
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
    expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
}

describe("TypicalSampling", () => {
    it("matches the independent entropy and typical set", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.weights.length);
        const brute = reference(input);
        const final = frames[frames.length - 1];
        expect(Number(final?.meta["entropy"])).toBeCloseTo(brute.entropy, 10);
        expect(final?.meta["kept"]).toEqual(brute.kept);
        expect(Number(final?.meta["keptMass"])).toBeCloseTo(brute.mass, 10);
    });

    it("keeps a shortest prefix that reaches tau and renormalizes to one", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const kept = final?.meta["kept"] as number[];
        const keptMass = Number(final?.meta["keptMass"]);
        expect(keptMass).toBeGreaterThanOrEqual(input.tau - 1e-12);
        const lastProbability = (final?.meta["probabilities"] as number[])[kept[kept.length - 1] ?? 0] ?? 0;
        expect(keptMass - lastProbability).toBeLessThan(input.tau);
        const renormalized = final?.meta["order"] as number[];
        const sum = renormalized.reduce((acc, token) => {
            const entity = final?.entities.find((e) => e.id === `token-${token}`);
            return acc + Number(entity?.value ?? 0);
        }, 0);
        expect(sum).toBeCloseTo(1, 10);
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

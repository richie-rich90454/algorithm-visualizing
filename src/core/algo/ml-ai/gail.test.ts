/**
 * gail.test.ts - Finite-difference discriminator gradient oracle, direct loss
 * and reward formulas, exponentiated-gradient policy update, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gail";
import type { VisualFrame } from "@/types";

interface Input {
    expert: number[];
    policy: number[];
    initialLogits: number[];
    lrD: number;
    lrPi: number;
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("GAIL step", () => {
    const input = mod.defaultInput as Input;

    it("matches a finite-difference discriminator gradient", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const pE = input.expert.map((v) => v / input.expert.reduce((s, x) => s + x, 0));
        const pPi = input.policy.map((v) => v / input.policy.reduce((s, x) => s + x, 0));
        const loss = (weights: number[]): number =>
            weights.reduce((sum, w, j) => {
                const d = sigmoid(w);
                return sum - (pE[j]! * Math.log(d) + pPi[j]! * Math.log(1 - d));
            }, 0);
        const h = 1e-6;
        input.initialLogits.forEach((w, j) => {
            const plus = input.initialLogits.map((v, k) => (k === j ? v + h : v));
            const minus = input.initialLogits.map((v, k) => (k === j ? v - h : v));
            const numeric = (loss(plus) - loss(minus)) / (2 * h);
            expect((final["gradient"] as number[])[j]!).toBeCloseTo(numeric, 6);
            expect((final["updatedWeights"] as number[])[j]!).toBeCloseTo(w - input.lrD * numeric, 6);
        });
        expect(Number(final["loss"])).toBeCloseTo(loss(input.initialLogits), 10);
    });

    it("forms the reward and applies the exponentiated-gradient policy step", () => {
        const final = [...mod.run(input)].at(-1)!.meta;
        const discriminator = final["discriminator"] as number[];
        const reward = final["reward"] as number[];
        discriminator.forEach((d, j) => {
            expect(reward[j]!).toBeCloseTo(-Math.log(1 - d), 12);
            expect(d).toBeGreaterThan(0);
            expect(d).toBeLessThan(1);
        });
        const updated = final["updatedPolicy"] as number[];
        for (let s = 0; s < 4; s += 1) {
            const p0 = input.policy[2 * s]!;
            const p1 = input.policy[2 * s + 1]!;
            const base = [p0 / (p0 + p1), p1 / (p0 + p1)];
            const z = base.map((p, a) => Math.log(p) + input.lrPi * reward[2 * s + a]!);
            const e = z.map(Math.exp);
            const norm = e[0]! + e[1]!;
            expect(updated[2 * s]!).toBeCloseTo(e[0]! / norm, 12);
            expect(updated[2 * s + 1]!).toBeCloseTo(e[1]! / norm, 12);
            expect(updated[2 * s]! + updated[2 * s + 1]!).toBeCloseTo(1, 12);
            const ratio0 = updated[2 * s]! / base[0]!;
            const ratio1 = updated[2 * s + 1]! / base[1]!;
            if (reward[2 * s]! > reward[2 * s + 1]!) expect(ratio0).toBeGreaterThan(ratio1);
            if (reward[2 * s]! < reward[2 * s + 1]!) expect(ratio0).toBeLessThan(ratio1);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

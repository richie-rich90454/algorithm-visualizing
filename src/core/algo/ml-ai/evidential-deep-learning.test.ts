/**
 * evidential-deep-learning.test.ts - Independent update oracle, Dirichlet identity, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./evidential-deep-learning";
import type { VisualFrame } from "@/types";

interface Input {
    classes: number;
    targetClass: number;
    lr: number;
    epochs: number;
}

interface Snap {
    logits: number[];
    belief: number[];
    uncertainty: number;
    loss: number;
}

function snapshot(logits: number[], target: number[]): Snap {
    const k = logits.length;
    const evidence = logits.map((z) => Math.exp(z));
    const alpha = evidence.map((e) => e + 1);
    const S = alpha.reduce((a, b) => a + b, 0);
    const belief = evidence.map((e) => e / S);
    const uncertainty = k / S;
    const loss = uncertainty + belief.reduce((acc, b, i) => acc + (b - (target[i] ?? 0)) ** 2, 0);
    return { logits: logits.slice(), belief, uncertainty, loss };
}

/** Independent reimplementation of the gradient step. */
function reference(input: Input): Snap {
    const k = input.classes;
    const target = Array.from({ length: k }, (_v, i) => (i === input.targetClass ? 1 : 0));
    const logits = new Array<number>(k).fill(0);
    let current = snapshot(logits, target);
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        const mass = k / current.uncertainty;
        const c = current.belief.reduce((acc, b, i) => acc + (b - (target[i] ?? 0)) * b, 0);
        const gradient = current.logits.map((_z, j) => {
            const e = Math.exp(current.logits[j] ?? 0);
            const b = current.belief[j] ?? 0;
            return (e / mass) * (2 * (b - (target[j] ?? 0)) - 2 * c - current.uncertainty);
        });
        for (let j = 0; j < k; j += 1) {
            logits[j] = Math.max(-15, Math.min(15, (logits[j] ?? 0) - input.lr * (gradient[j] ?? 0)));
        }
        current = snapshot(logits, target);
    }
    return current;
}

function checkFrames(frames: VisualFrame[], k: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const belief = frame.meta["belief"];
        const uncertainty = frame.meta["uncertainty"];
        if (Array.isArray(belief) && typeof uncertainty === "number") {
            const sum = (belief as number[]).reduce((a, b) => a + b, 0);
            expect(sum + uncertainty).toBeCloseTo(1, 10);
            expect(uncertainty).toBeGreaterThan(0);
            expect((belief as number[]).length).toBe(k);
        }
        const alpha = frame.meta["alpha"];
        const evidence = frame.meta["evidence"];
        if (Array.isArray(alpha) && Array.isArray(evidence)) {
            (alpha as number[]).forEach((a, i) => {
                expect(a).toBeCloseTo(((evidence as number[])[i] ?? 0) + 1, 12);
            });
        }
    });
}

describe("Evidential Classification", () => {
    it("matches an independent gradient implementation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.classes);
        const ref = reference(input);
        const final = frames[frames.length - 1]?.meta;
        const logits = final?.["logits"] as number[];
        for (let i = 0; i < input.classes; i += 1) {
            expect(logits[i]).toBeCloseTo(ref.logits[i] ?? 0, 10);
        }
        expect(Number(final?.["loss"])).toBeCloseTo(ref.loss, 10);
        expect(Number(final?.["uncertainty"])).toBeCloseTo(ref.uncertainty, 10);
    });

    it("references every pseudocode line and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const used = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * adaptive-resonance-theory.test.ts - Independent ART1 simulation, subset property, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./adaptive-resonance-theory";
import type { VisualFrame } from "@/types";

interface Input {
    patterns: number[][];
    vigilance: number;
    alpha: number;
    beta: number;
}

function intersection(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        if ((a[i] ?? 0) > 0 && (b[i] ?? 0) > 0) {
            sum += 1;
        }
    }
    return sum;
}

function ones(a: number[]): number {
    return a.filter((value) => value > 0).length;
}

/** Independent ART1 simulation. */
function reference(input: Input): number[][] {
    const prototypes: number[][] = [];
    for (const pattern of input.patterns) {
        if (ones(pattern) === 0) {
            continue;
        }
        const reset = new Set<number>();
        for (;;) {
            const scores = prototypes.map((prototype, index) =>
                reset.has(index) ? -1 : intersection(pattern, prototype) / (input.alpha + ones(prototype)),
            );
            let best = -1;
            let bestScore = -1;
            for (let index = 0; index < prototypes.length; index += 1) {
                if (!reset.has(index) && (scores[index] ?? 0) > bestScore) {
                    bestScore = scores[index] ?? 0;
                    best = index;
                }
            }
            if (best === -1) {
                prototypes.push(pattern.slice());
                break;
            }
            const match = intersection(pattern, prototypes[best] ?? []) / ones(pattern);
            if (match >= input.vigilance) {
                const template = prototypes[best] ?? [];
                for (let c = 0; c < template.length; c += 1) {
                    const shared = (pattern[c] ?? 0) > 0 && (template[c] ?? 0) > 0 ? 1 : 0;
                    template[c] = input.beta * shared + (1 - input.beta) * (template[c] ?? 0);
                }
                break;
            }
            reset.add(best);
        }
    }
    return prototypes;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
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

describe("ART1 Adaptive Resonance", () => {
    it("matches an independent simulation of prototypes", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const expected = reference(input);
        expect(final["prototypes"]).toEqual(expected);
        expect(Number(final["prototypeCount"])).toBe(expected.length);
    });

    it("keeps every prototype a subset of some input", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const prototypes = frames[frames.length - 1]!.meta["prototypes"] as number[][];
        for (const prototype of prototypes) {
            const covered = input.patterns.some((pattern) =>
                prototype.every((bit, index) => bit === 0 || (pattern[index] ?? 0) > 0),
            );
            expect(covered).toBe(true);
        }
    });

    it("never creates more prototypes than inputs", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const count = Number(frames[frames.length - 1]!.meta["prototypeCount"]);
        expect(count).toBeLessThanOrEqual(input.patterns.length);
        expect(count).toBeGreaterThan(0);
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

/**
 * k-best-viterbi.test.ts - Exhaustive path enumeration oracle, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./k-best-viterbi";

interface Trellis {
    initial: number[];
    transition: number[][];
    emission: number[][];
    k: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every path, score it, and return the K largest scores. */
function bruteForce(input: Trellis): number[] {
    const T = input.emission.length;
    const S = input.initial.length;
    const scores: number[] = [];
    const walk = (t: number, last: number, score: number): void => {
        if (t === T) {
            scores.push(score);
            return;
        }
        for (let s = 0; s < S; s += 1) {
            const add =
                (input.emission[t]?.[s] ?? 0) +
                (t === 0 ? (input.initial[s] ?? 0) : (input.transition[last]?.[s] ?? 0));
            walk(t + 1, s, score + add);
        }
    };
    walk(0, 0, 0);
    return scores.sort((a, b) => b - a).slice(0, input.k);
}

describe("K-Best Viterbi", () => {
    it("matches exhaustive path enumeration", () => {
        const cases: Trellis[] = [
            mod.defaultInput as Trellis,
            { ...(mod.defaultInput as Trellis), k: 1 },
            { ...(mod.defaultInput as Trellis), k: 8 },
            {
                initial: [1, -1],
                transition: [
                    [0, 2],
                    [1, 0],
                ],
                emission: [
                    [2, 0],
                    [0, 1],
                    [1, 1],
                ],
                k: 4,
            },
        ];
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1];
            expect(last?.meta.bestScores, JSON.stringify(c)).toEqual(bruteForce(c));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

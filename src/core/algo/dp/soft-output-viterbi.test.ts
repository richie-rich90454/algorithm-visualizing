/**
 * soft-output-viterbi.test.ts - Exhaustive path enumeration oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./soft-output-viterbi";

interface Trellis {
    initial: number[];
    transition: number[][];
    emission: number[][];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Score every path by brute force and derive the per-step margins. */
function bruteForce(input: Trellis): { bestScore: number; states: number[]; margins: number[] } {
    const T = input.emission.length;
    const S = input.initial.length;
    const scores = new Map<string, number>();
    const walk = (t: number, states: number[], score: number): void => {
        if (t === T) {
            scores.set(states.join(","), score);
            return;
        }
        for (let s = 0; s < S; s += 1) {
            const add =
                (input.emission[t]?.[s] ?? 0) +
                (t === 0 ? (input.initial[s] ?? 0) : (input.transition[states[t - 1] ?? 0]?.[s] ?? 0));
            walk(t + 1, [...states, s], score + add);
        }
    };
    walk(0, [], 0);

    const states: number[] = [];
    const margins: number[] = [];
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const [key, score] of scores) {
        bestScore = Math.max(bestScore, score);
        void key;
    }
    for (let t = 0; t < T; t += 1) {
        const bestFor = new Array<number>(S).fill(Number.NEGATIVE_INFINITY);
        for (const [key, score] of scores) {
            const path = key.split(",").map(Number);
            bestFor[path[t] ?? 0] = Math.max(bestFor[path[t] ?? 0] ?? 0, score);
        }
        const ordered = Array.from({ length: S }, (_, s) => ({ s, score: bestFor[s] ?? 0 })).sort(
            (a, b) => b.score - a.score || a.s - b.s,
        );
        states.push(ordered[0]?.s ?? 0);
        margins.push((ordered[0]?.score ?? 0) - (ordered[1]?.score ?? ordered[0]?.score ?? 0));
    }
    return { bestScore, states, margins };
}

describe("Soft-Output Viterbi (SOVA)", () => {
    it("matches exhaustive path enumeration", () => {
        const cases: Trellis[] = [
            mod.defaultInput as Trellis,
            {
                initial: [0, -1, 2],
                transition: [
                    [1, 0, 2],
                    [0, 1, 0],
                    [2, 0, 1],
                ],
                emission: [
                    [0, 1, 0],
                    [1, 0, 2],
                    [0, 2, 1],
                ],
            },
            {
                initial: [2, 2],
                transition: [
                    [0, 0],
                    [0, 0],
                ],
                emission: [
                    [1, 1],
                    [2, 2],
                    [3, 3],
                ],
            },
        ];
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1];
            const oracle = bruteForce(c);
            expect(last?.meta.bestScore).toBe(oracle.bestScore);
            expect(last?.meta.states).toEqual(oracle.states);
            expect(last?.meta.margins).toEqual(oracle.margins);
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

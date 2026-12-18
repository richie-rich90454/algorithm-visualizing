/**
 * regular-constraint-search.test.ts – Property tests for Regular Constraint Propagation.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { propagateRegular, type RegularProblem } from "./regular-constraint-search";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function accepts(problem: RegularProblem, word: string[]): boolean {
    const accept = new Set(problem.accept);
    let state = problem.start;
    for (const symbol of word) {
        const transition = problem.transitions.find(
            (candidate) => candidate.from === state && candidate.symbol === symbol,
        );
        if (!transition) return false;
        state = transition.to;
    }
    return accept.has(state);
}

/** Independent oracle: enumerate tuples, then keep exactly the supported values. */
function bruteForceGac(problem: RegularProblem): { consistent: boolean; domains: string[][] } {
    const tuples: string[][] = [];
    const word: string[] = [];
    const place = (index: number): void => {
        if (index === problem.domains.length) {
            if (accepts(problem, word)) tuples.push([...word]);
            return;
        }
        for (const symbol of problem.domains[index] as string[]) {
            word[index] = symbol;
            place(index + 1);
        }
    };
    place(0);
    const domains = problem.domains.map((domain, index) =>
        domain.filter((symbol) => tuples.some((tuple) => tuple[index] === symbol)),
    );
    return { consistent: tuples.length > 0, domains };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
    });
}

describe("Regular Constraint Propagation", () => {
    it("reaches the exact GAC domains on the default problem", () => {
        const problem = mod.defaultInput as RegularProblem;
        const result = propagateRegular(problem);
        const oracle = bruteForceGac(problem);
        expect(result.consistent).toBe(oracle.consistent);
        expect(result.domains).toEqual(oracle.domains);
        expect(result.domains).toEqual([["0"], ["1"], ["0"], ["0"]]);
    });

    it("matches brute force on seeded random automata", () => {
        const rng = mulberry32(777);
        for (let trial = 0; trial < 40; trial += 1) {
            const stateCount = 2 + Math.floor(rng() * 2);
            const transitions = [] as RegularProblem["transitions"];
            for (let from = 0; from < stateCount; from += 1) {
                for (const symbol of ["0", "1"]) {
                    if (rng() < 0.75)
                        transitions.push({ from, symbol, to: Math.floor(rng() * stateCount) });
                }
            }
            const accept = Array.from({ length: stateCount }, (_, state) => state).filter(
                () => rng() < 0.5,
            );
            if (accept.length === 0) accept.push(0);
            const length = 1 + Math.floor(rng() * 4);
            const domains = Array.from({ length }, () => ["0", "1"].filter(() => rng() < 0.7));
            const problem: RegularProblem = { transitions, start: 0, accept, domains };
            const result = propagateRegular(problem);
            const oracle = bruteForceGac(problem);
            expect(result.consistent, `trial ${trial} consistency`).toBe(oracle.consistent);
            if (oracle.consistent) {
                expect(result.domains, `trial ${trial} domains`).toEqual(oracle.domains);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber as number));
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});

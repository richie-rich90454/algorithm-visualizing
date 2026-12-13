/**
 * mars-regression.test.ts - Independent greedy forward selection, normal
 * equations, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mars-regression";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    maxTerms: number;
}

type Term = { knot: number | null; direction: 1 | -1 | 0 };

function value(term: Term, x: number): number {
    if (term.knot === null) return 1;
    return term.direction === 1 ? Math.max(0, x - term.knot) : Math.max(0, term.knot - x);
}

/** Plain normal-equation solve by explicit elimination. */
function solve(a: number[][], b: number[]): number[] {
    const n = b.length;
    const m = a.map((row, i) => [...row, b[i]!]);
    for (let i = 0; i < n; i += 1) {
        let pivot = i;
        for (let r = i + 1; r < n; r += 1) if (Math.abs(m[r]![i]!) > Math.abs(m[pivot]![i]!)) pivot = r;
        [m[i], m[pivot]] = [m[pivot]!, m[i]!];
        for (let r = 0; r < n; r += 1) {
            if (r === i) continue;
            const f = m[r]![i]! / m[i]![i]!;
            for (let c = i; c <= n; c += 1) m[r]![c] = m[r]![c]! - f * m[i]![c]!;
        }
    }
    return m.map((row, i) => row[n]! / row[i]!);
}

function fit(terms: Term[], x: number[], y: number[]): { coefficients: number[]; sse: number } {
    const design = x.map((xi) => terms.map((term) => value(term, xi)));
    const p = terms.length;
    const gram = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => design.reduce((s, row) => s + row[i]! * row[j]!, i === j ? 1e-9 : 0)),
    );
    const rhs = Array.from({ length: p }, (_, i) => design.reduce((s, row, r) => s + row[i]! * y[r]!, 0));
    const coefficients = solve(gram, rhs);
    const sse = design.reduce((s, row, r) => s + (row.reduce((q, v, i) => q + v * coefficients[i]!, 0) - y[r]!) ** 2, 0);
    return { coefficients, sse };
}

function reference(input: Input): { knots: number[]; sse: number } {
    const unique = [...new Set(input.x)].sort((a, b) => a - b);
    const knots: number[] = [];
    for (let i = 0; i + 1 < unique.length; i += 1) knots.push((unique[i]! + unique[i + 1]!) / 2);
    const terms: Term[] = [{ knot: null, direction: 0 }];
    let current = fit(terms, input.x, input.y);
    const chosen: number[] = [];
    for (let step = 0; step < input.maxTerms; step += 1) {
        let best = current.sse;
        let bestKnot = -1;
        let bestDirection: 1 | -1 = 1;
        for (const knot of knots) {
            for (const direction of [1, -1] as const) {
                const trial = fit([...terms, { knot, direction }], input.x, input.y);
                if (trial.sse < best - 1e-12) {
                    best = trial.sse;
                    bestKnot = knot;
                    bestDirection = direction;
                }
            }
        }
        if (bestKnot < 0) break;
        terms.push({ knot: bestKnot, direction: bestDirection });
        chosen.push(bestKnot);
        current = fit(terms, input.x, input.y);
    }
    return { knots: chosen, sse: current.sse };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("MARS Regression", () => {
    it("matches an independent greedy forward pass", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["knots"]).toEqual(expected.knots);
        expect(Number(meta?.["sse"])).toBeCloseTo(expected.sse, 8);
    });

    it("satisfies the least squares normal equations at the end", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta;
        const terms = meta?.["terms"] as string[];
        const x = meta?.["x"] as number[];
        const y = meta?.["y"] as number[];
        const coefficients = meta?.["coefficients"] as number[];
        const basis: Term[] = terms.map((name) => {
            if (name === "1") return { knot: null, direction: 0 };
            const knot = Number(name.slice(3, -1));
            return { knot, direction: name.startsWith("h+") ? 1 : -1 };
        });
        const design = x.map((xi) => basis.map((term) => value(term, xi)));
        for (let i = 0; i < basis.length; i += 1) {
            let left = 0;
            for (let j = 0; j < basis.length; j += 1) {
                const gram = design.reduce((s, row) => s + row[j]! * row[i]!, 0);
                left += gram * coefficients[j]!;
            }
            const right = design.reduce((s, row, r) => s + row[i]! * y[r]!, 0);
            expect(left).toBeCloseTo(right, 6);
        }
        const predictions = meta?.["predictions"] as number[];
        predictions.forEach((prediction, r) => {
            const expected = design[r]!.reduce((s, v, i) => s + v * coefficients[i]!, 0);
            expect(prediction).toBeCloseTo(expected, 10);
        });
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a[a.length - 1]?.meta["coefficients"]).toEqual(b[b.length - 1]?.meta["coefficients"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * sphere-decoding.test.ts - Brute-force maximum-likelihood oracle, QR
 * orthogonality, pruning, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sphere-decoding";
import type { VisualFrame } from "@/types";

interface Input {
    H: number[][];
    y: number[];
    constellation: number[];
    radius: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function distance(H: number[][], y: number[], s: number[]): number {
    return y.reduce((sum, value, i) => {
        const predicted = H[i]!.reduce((inner, entry, j) => inner + entry * (s[j] ?? 0), 0);
        return sum + (value - predicted) ** 2;
    }, 0);
}

/** Oracle: try every symbol vector. */
function bruteForce({ H, y, constellation }: Input): { best: number[]; bestDistance: number } {
    const n = H.length;
    let best: number[] = [];
    let bestDistance = Infinity;
    const current: number[] = [];
    const recurse = (level: number): void => {
        if (level === n) {
            const value = distance(H, y, current);
            if (value < bestDistance) {
                bestDistance = value;
                best = [...current];
            }
            return;
        }
        for (const symbol of constellation) {
            current.push(symbol);
            recurse(level + 1);
            current.pop();
        }
    };
    recurse(0);
    return { best, bestDistance };
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) expect(entity.type).toBe("node");
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
}

describe("Sphere Decoding", () => {
    const input = mod.defaultInput as Input;

    it("finds the same nearest point as brute force", () => {
        const frames = collect();
        const last = frames.at(-1)!;
        const expected = bruteForce(input);
        expect(expected.bestDistance).toBeLessThanOrEqual(input.radius ** 2);
        expect(last.meta["bestDistance"]).toBeCloseTo(expected.bestDistance, 6);
        expect(distance(input.H, input.y, last.meta["best"] as number[])).toBeCloseTo(expected.bestDistance, 6);
    });

    it("factors H into an orthogonal Q and an upper-triangular R", () => {
        const last = collect().at(-1)!;
        const Q = last.meta["Q"] as number[][];
        const R = last.meta["R"] as number[][];
        const n = input.H.length;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const product = Q.reduce((sum, row, k) => sum + row[i]! * row[j]!, 0);
                expect(product).toBeCloseTo(i === j ? 1 : 0, 5);
                const entry = Q[i]!.reduce((sum, value, k) => sum + value * R[k]![j]!, 0);
                expect(entry).toBeCloseTo(input.H[i]![j]!, 5);
                if (i > j) expect(R[i]![j]).toBeCloseTo(0, 9);
            }
        }
    });

    it("prunes branches and never exceeds the radius", () => {
        const last = collect().at(-1)!;
        expect(Number(last.meta["pruned"])).toBeGreaterThan(0);
        expect(Number(last.meta["visited"])).toBeGreaterThan(0);
        for (const frame of collect()) {
            const bestDistance = frame.meta["bestDistance"];
            if ( bestDistance !== null) expect(bestDistance as number).toBeLessThanOrEqual(input.radius ** 2 + 1e-9);
        }
    });

    it("returns no candidate when the radius is too small", () => {
        const last = collect({ ...input, radius: 0 }).at(-1)!;
        expect(last.meta["best"]).toBeNull();
        expect(last.meta["bestDistance"]).toBeNull();
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect());
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

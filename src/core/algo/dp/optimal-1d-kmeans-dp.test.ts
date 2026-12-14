/**
 * optimal-1d-kmeans-dp.test.ts - Exhaustive cut enumeration oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./optimal-1d-kmeans-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function sse(values: number[]): number {
    if (values.length === 0) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return values.reduce((a, b) => a + (b - mean) ** 2, 0);
}

function popcount(x: number): number {
    let count = 0;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
}

/** Try every placement of k-1 cuts between sorted points. */
function oracle(points: number[], k: number): number {
    const p = [...points].sort((a, b) => a - b);
    const n = p.length;
    const kk = Math.max(1, Math.min(k, n));
    let best = Infinity;
    for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask += 1) {
        if (popcount(mask) !== kk - 1) continue;
        let start = 0;
        let total = 0;
        for (let i = 0; i < n - 1; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                total += sse(p.slice(start, i + 1));
                start = i + 1;
            }
        }
        total += sse(p.slice(start));
        best = Math.min(best, total);
    }
    return best;
}

describe("Optimal 1D K-Means (DP)", () => {
    it("matches exhaustive cut enumeration", () => {
        const cases = [
            { points: [1, 2, 3, 10, 11, 12], k: 2 },
            { points: [1, 2, 3, 10, 11, 12], k: 3 },
            { points: [5, 1, 9, 4], k: 1 },
            { points: [5, 1, 9, 4], k: 2 },
            { points: [0, 8, 15, 16, 30], k: 3 },
        ];
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer as number).toBeCloseTo(oracle(c.points, c.k), 6);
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
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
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

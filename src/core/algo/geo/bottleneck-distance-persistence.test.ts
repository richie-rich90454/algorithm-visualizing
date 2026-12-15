/**
 * bottleneck-distance-persistence.test.ts - Brute-force bijection oracle,
 * symmetry, identity, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bottleneck-distance-persistence";

type Point = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: try every bijection for small diagrams. */
function bruteForce(a: Point[], b: Point[]): number {
    const used = new Array<boolean>(b.length).fill(false);
    let best = Number.POSITIVE_INFINITY;
    const permute = (i: number, worst: number): void => {
        if (worst >= best) return;
        if (i === a.length) {
            best = Math.min(best, worst);
            return;
        }
        for (let j = 0; j < b.length; j += 1) {
            if (used[j]) continue;
            used[j] = true;
            const d = Math.max(Math.abs((a[i] as Point)[0] - (b[j] as Point)[0]), Math.abs((a[i] as Point)[1] - (b[j] as Point)[1]));
            permute(i + 1, Math.max(worst, d));
            used[j] = false;
        }
    };
    permute(0, 0);
    return best;
}

const A: Point[] = [
    [0, 2],
    [1, 4],
    [2, 3],
    [3, 6],
];
const B: Point[] = [
    [0.4, 2.7],
    [1.9, 4.2],
    [2.2, 2.6],
    [3.8, 6.1],
];

describe("Bottleneck Distance", () => {
    it("matches the brute-force best bijection", () => {
        const frames = collect({ a: A, b: B });
        const answer = Number(frames[frames.length - 1]?.meta["answer"]);
        expect(answer).toBeCloseTo(bruteForce(A, B), 12);
    });

    it("is zero on identical diagrams and symmetric", () => {
        expect(Number(collect({ a: A, b: A }).at(-1)?.meta["answer"])).toBe(0);
        const forward = Number(collect({ a: A, b: B }).at(-1)?.meta["answer"]);
        const backward = Number(collect({ a: B, b: A }).at(-1)?.meta["answer"]);
        expect(forward).toBeCloseTo(backward, 12);
    });

    it("is never larger than the Hausdorff distance", () => {
        const directed = Math.max(...A.map((p) => Math.min(...B.map((q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))))));
        const answer = Number(collect({ a: A, b: B }).at(-1)?.meta["answer"]);
        expect(answer).toBeLessThanOrEqual(directed + 1e-12);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

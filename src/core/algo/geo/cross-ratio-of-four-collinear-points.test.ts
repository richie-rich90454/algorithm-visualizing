import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cross-ratio-of-four-collinear-points";

const points: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [3, 0],
    [6, 0],
];

function collect(): VisualFrame[] {
    return Array.from(mod.run({ points }));
}

/** Alternative algebraic form of the cross ratio. */
function alternative(xs: number[]): number {
    const [a = 0, b = 0, c = 0, d = 0] = xs;
    return ((c - a) / (d - a)) * ((d - b) / (c - b));
}

/** A projective (fractional linear) map of the line. */
function mobius(x: number): number {
    return (x + 3) / (2 * x + 5);
}

describe("CrossRatioOfFourCollinearPoints", () => {
    it("matches an algebraically different formula", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta["answer"] as number).toBeCloseTo(
            alternative(points.map((p) => p[0])),
            9,
        );
    });

    it("is invariant under a projective map", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const original = last?.meta["answer"] as number;
        const transformed = points.map((p) => mobius(p[0]));
        expect(alternative(transformed)).toBeCloseTo(original, 9);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});

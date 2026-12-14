import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./brahmagupta-cyclic-quadrilateral-area";

const sides = [3, 4, 5, 6];

function collect(): VisualFrame[] {
    return Array.from(mod.run({ sides }));
}

/**
 * Independent oracle: split the cyclic quadrilateral along a diagonal.
 * Opposite angles sum to 180 degrees, so the diagonal length cancels when
 * solved for the angle between the first two sides, and the area is the sum
 * of two triangle areas.
 */
function oracle(edges: number[]): number {
    const [a = 0, b = 0, c = 0, d = 0] = edges;
    const denominator = 2 * (a * b + c * d);
    const cosine = denominator === 0 ? 1 : (a * a + b * b - c * c - d * d) / denominator;
    const angle = Math.acos(Math.max(-1, Math.min(1, cosine)));
    return 0.5 * (a * b + c * d) * Math.sin(angle);
}

describe("BrahmaguptaCyclicQuadrilateralArea", () => {
    it("matches the diagonal-split oracle", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta["answer"] as number).toBeCloseTo(oracle(sides), 6);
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

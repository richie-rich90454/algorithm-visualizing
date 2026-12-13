import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./triangle-incenter";

type Pt = [number, number];

const triangle: [Pt, Pt, Pt] = [
    [0, 0],
    [6, 0],
    [2, 4],
];

function collect(): VisualFrame[] {
    return Array.from(mod.run({ triangle }));
}

/**
 * Independent oracle: the incenter is the point equidistant from all three
 * side lines. Write each signed line distance as a linear function and solve
 * the two equations that equate the distances.
 */
function oracle(vertices: [Pt, Pt, Pt]): Pt {
    const line = (p: Pt, q: Pt) => {
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const length = Math.hypot(dx, dy) || 1;
        return {
            a: -dy / length,
            b: dx / length,
            c: (dy * p[0] - dx * p[1]) / length,
        };
    };
    const l1 = line(vertices[0], vertices[1]);
    const l2 = line(vertices[1], vertices[2]);
    const l3 = line(vertices[2], vertices[0]);
    const a1 = l1.a - l2.a;
    const b1 = l1.b - l2.b;
    const c1 = l1.c - l2.c;
    const a2 = l2.a - l3.a;
    const b2 = l2.b - l3.b;
    const c2 = l2.c - l3.c;
    const det = a1 * b2 - a2 * b1;
    return [(b1 * c2 - b2 * c1) / det, (a2 * c1 - a1 * c2) / det];
}

describe("TriangleIncenter", () => {
    it("matches the equidistant-point solution", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const answer = last?.meta["answer"] as number[];
        const expected = oracle(triangle);
        answer.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 6));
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

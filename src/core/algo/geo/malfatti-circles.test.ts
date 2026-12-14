/**
 * malfatti-circles.test.ts - Side tangency, pairwise tangency, containment,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./malfatti-circles";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function lineDistance(p: Pt, a: Pt, b: Pt): number {
    const cross = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    return cross / Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function insideTriangle(p: Pt, triangle: [Pt, Pt, Pt]): boolean {
    const sign = (a: Pt, b: Pt, c: Pt): number =>
        (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
    const [a, b, c] = triangle;
    const d1 = sign(p, a, b);
    const d2 = sign(p, b, c);
    const d3 = sign(p, c, a);
    const hasNegative = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
    const hasPositive = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
    return !(hasNegative && hasPositive);
}

describe("Malfatti Circles", () => {
    it("produces three circles tangent to their sides and to each other", () => {
        const triangles: Array<[Pt, Pt, Pt]> = [
            [
                [0, 0],
                [6, 0],
                [2, 4],
            ],
            [
                [0, 0],
                [5, 0],
                [0, 4],
            ],
            [
                [0, 0],
                [4, 0],
                [2, 2 * Math.sqrt(3)],
            ],
        ];
        for (const triangle of triangles) {
            const frames = collect({ triangle });
            const final = frames.at(-1) as VisualFrame;
            expect(final.meta["solved"]).toBe(1);
            expect(Number(final.meta["finalResidual"])).toBeLessThan(1e-6);

            const read = (index: number): { center: Pt; radius: number } => {
                const entity = final.entities.find((entry) => entry.id === `circle-${index}`);
                return {
                    center: [Number(entity?.metadata["cx"]), Number(entity?.metadata["cy"])],
                    radius: Number(entity?.metadata["radius"]),
                };
            };
            const circles = [read(0), read(1), read(2)];
            for (const circle of circles) {
                expect(circle.radius).toBeGreaterThan(0);
                expect(insideTriangle(circle.center, triangle)).toBe(true);
            }

            const [a, b, c] = triangle;
            expect(lineDistance(circles[0]!.center, a, b)).toBeCloseTo(circles[0]!.radius, 5);
            expect(lineDistance(circles[0]!.center, a, c)).toBeCloseTo(circles[0]!.radius, 5);
            expect(lineDistance(circles[1]!.center, a, b)).toBeCloseTo(circles[1]!.radius, 5);
            expect(lineDistance(circles[1]!.center, b, c)).toBeCloseTo(circles[1]!.radius, 5);
            expect(lineDistance(circles[2]!.center, a, c)).toBeCloseTo(circles[2]!.radius, 5);
            expect(lineDistance(circles[2]!.center, b, c)).toBeCloseTo(circles[2]!.radius, 5);

            for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
                const distance = Math.hypot(
                    circles[i]!.center[0] - circles[j]!.center[0],
                    circles[i]!.center[1] - circles[j]!.center[1],
                );
                expect(distance).toBeCloseTo(circles[i]!.radius + circles[j]!.radius, 5);
            }
        }
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});

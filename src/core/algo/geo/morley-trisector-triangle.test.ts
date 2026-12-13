/**
 * morley-trisector-triangle.test.ts – Equilateral property, containment,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./morley-trisector-triangle";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function sign(a: Pt, b: Pt, c: Pt): number {
    return (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
}

function insideTriangle(p: Pt, a: Pt, b: Pt, c: Pt): boolean {
    const d1 = sign(p, a, b);
    const d2 = sign(p, b, c);
    const d3 = sign(p, c, a);
    const hasNegative = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
    const hasPositive = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
    return !(hasNegative && hasPositive);
}

function morleyPoints(frames: VisualFrame[]): Pt[] {
    const last = frames[frames.length - 1];
    const entities = last?.entities ?? [];
    return ["m-1", "m-2", "m-3"].map((id) => {
        const entity = entities.find((entry) => entry.id === id);
        return [Number(entity?.metadata["px"] ?? 0), Number(entity?.metadata["py"] ?? 0)] as Pt;
    });
}

describe("Morley's Trisector Triangle", () => {
    it("always produces an equilateral triangle", () => {
        const triangles: Pt[][] = [
            [
                [0, 0],
                [6, 0],
                [2, 5],
            ],
            [
                [0, 0],
                [4, 0],
                [0, 3],
            ],
            [
                [-1, -1],
                [5, 0],
                [1, 4],
            ],
            [
                [0, 0],
                [5, 0],
                [2.5, 4.33],
            ],
        ];
        for (const triangle of triangles) {
            const [p, q, r] = morleyPoints(collect({ triangle }));
            const sides = [
                Math.hypot(p![0] - q![0], p![1] - q![1]),
                Math.hypot(q![0] - r![0], q![1] - r![1]),
                Math.hypot(r![0] - p![0], r![1] - p![1]),
            ];
            const average = (sides[0]! + sides[1]! + sides[2]!) / 3;
            expect(average).toBeGreaterThan(0);
            for (const side of sides) {
                expect(Math.abs(side - average)).toBeLessThan(1e-4 * Math.max(1, average));
            }
        }
    });

    it("keeps all three Morley points inside the source triangle", () => {
        const triangle: Pt[] = [
            [0, 0],
            [6, 0],
            [2, 5],
        ];
        const points = morleyPoints(collect({ triangle }));
        for (const point of points) {
            expect(insideTriangle(point, triangle[0]!, triangle[1]!, triangle[2]!)).toBe(true);
        }
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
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
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

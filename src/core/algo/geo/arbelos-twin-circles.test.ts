/**
 * arbelos-twin-circles.test.ts – Tangency and congruence oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./arbelos-twin-circles";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Twin {
    cx: number;
    cy: number;
    radius: number;
}

function twins(frames: VisualFrame[]): { left: Twin; right: Twin } {
    const last = frames[frames.length - 1];
    const read = (id: string): Twin => {
        const entity = last?.entities.find((entry) => entry.id === id);
        return {
            cx: Number(entity?.metadata["cx"] ?? 0),
            cy: Number(entity?.metadata["cy"] ?? 0),
            radius: Number(entity?.metadata["radius"] ?? 0),
        };
    };
    return { left: read("twin-L"), right: read("twin-R") };
}

describe("Arbelos Twin Circles", () => {
    it("keeps both twins congruent and triply tangent", () => {
        const cases: Array<[number, number]> = [
            [2, 1],
            [1, 1],
            [3, 2],
            [0.5, 4],
        ];
        for (const [a, b] of cases) {
            const { left, right } = twins(collect({ leftRadius: a, rightRadius: b }));
            const expected = (a * b) / (a + b);
            expect(left.radius).toBeCloseTo(expected, 4);
            expect(right.radius).toBeCloseTo(expected, 4);

            const bigCenter = a + b;
            const line = 2 * a;
            expect(Math.abs(left.cx - line)).toBeCloseTo(left.radius, 4);
            expect(Math.hypot(left.cx - a, left.cy)).toBeCloseTo(a + left.radius, 4);
            expect(Math.hypot(left.cx - bigCenter, left.cy)).toBeCloseTo(a + b - left.radius, 4);

            expect(Math.abs(right.cx - line)).toBeCloseTo(right.radius, 4);
            expect(Math.hypot(right.cx - (2 * a + b), right.cy)).toBeCloseTo(b + right.radius, 4);
            expect(Math.hypot(right.cx - bigCenter, right.cy)).toBeCloseTo(a + b - right.radius, 4);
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

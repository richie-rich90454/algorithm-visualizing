/**
 * radical-center.test.ts - Equal-power oracle, degeneracy, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./radical-center";

type Circle = [number, number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function power(point: [number, number], circle: Circle): number {
    return (point[0] - circle[0]) ** 2 + (point[1] - circle[1]) ** 2 - circle[2] ** 2;
}

describe("Radical Center", () => {
    it("equalizes the power of several circle triples", () => {
        const cases: Circle[][] = [
            [
                [0, 0, 3],
                [4, 0, 2],
                [1, 3, 1.5],
            ],
            [
                [-2, 1, 1],
                [3, -2, 2.5],
                [0, 5, 0.5],
            ],
            [
                [1, 1, 4],
                [1, -3, 2],
                [-4, 0, 1],
            ],
        ];
        for (const circles of cases) {
            const final = collect({ circles }).at(-1);
            const point: [number, number] = [Number(final?.meta["px"]), Number(final?.meta["py"])];
            const powers = circles.map((circle) => power(point, circle));
            expect(powers[0]).toBeCloseTo(powers[1] as number, 9);
            expect(powers[0]).toBeCloseTo(powers[2] as number, 9);
            expect(powers[0]).toBeCloseTo(Number(final?.meta["power"]), 9);
        }
    });

    it("reports the degenerate collinear case without throwing", () => {
        const frames = collect({
            circles: [
                [0, 0, 1],
                [2, 0, 1],
                [4, 0, 2],
            ],
        });
        const final = frames.at(-1);
        expect(final?.meta["degenerate"]).toBe(true);
        expect(frames.length).toBeGreaterThan(0);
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
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});

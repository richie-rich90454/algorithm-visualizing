/**
 * corner-table.test.ts – Corner Table tests.
 *
 * The oracle rebuilds the directed half-edge map directly from the triangle
 * list, independently of the module's own bookkeeping, and derives every
 * opposite corner by reversing each edge.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./corner-table";

const input = mod.defaultInput as { triangles: number[][] };

function oracleOpposites(triangles: number[][]): number[] {
    const expected = new Array<number>(triangles.length * 3).fill(-1);
    const edgeToCorner = new Map<string, number>();
    triangles.forEach((tri, t) => {
        tri.forEach((a, k) => {
            const b = tri[(k + 1) % 3] ?? 0;
            edgeToCorner.set(`${a},${b}`, t * 3 + k);
        });
    });
    triangles.forEach((tri, t) => {
        tri.forEach((a, k) => {
            const c = t * 3 + k;
            const b = tri[(k + 1) % 3] ?? 0;
            const other = edgeToCorner.get(`${b},${a}`);
            if (other !== undefined) {
                expected[c] = other;
                expected[other] = c;
            }
        });
    });
    return expected;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Corner Table", () => {
    it("links every corner to the oracle opposite or to a boundary", () => {
        const expected = oracleOpposites(input.triangles);
        const frames = drain();
        const final = frames[frames.length - 1];
        expect(final).toBeDefined();
        expect(final?.meta.opposite).toEqual(expected);
    });

    it("reports the correct opposite while each corner is resolved", () => {
        const expected = oracleOpposites(input.triangles);
        const frames = drain();
        const resolved = frames.filter((frame) => frame.codeLineNumber === 3);
        expect(resolved.length).toBe(expected.length);
        for (const frame of resolved) {
            const corner = Number(frame.meta.corner);
            expect(Number(frame.meta.opposite)).toBe(expected[corner]);
        }
    });

    it("keeps the opposite relation symmetric", () => {
        const expected = oracleOpposites(input.triangles);
        expected.forEach((other, corner) => {
            if (other !== -1) {
                expect(expected[other]).toBe(corner);
            }
        });
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});

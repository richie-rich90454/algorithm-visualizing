/**
 * van-aubel-theorem.test.ts – Perpendicularity, equal length, square
 * geometry, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./van-aubel-theorem";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function centers(frames: VisualFrame[]): Pt[] {
    const last = frames[frames.length - 1];
    return [0, 1, 2, 3].map((index) => {
        const entity = last?.entities.find((entry) => entry.id === `o-${index}`);
        return [Number(entity?.metadata["px"] ?? 0), Number(entity?.metadata["py"] ?? 0)] as Pt;
    });
}

const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1];

describe("Van Aubel's Theorem", () => {
    it("makes the opposite-center segments perpendicular and equal", () => {
        const quadrilaterals: Pt[][] = [
            [
                [0, 0],
                [4, 0],
                [5, 3],
                [1, 4],
            ],
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ],
            [
                [0, 0],
                [3, 1],
                [4, 4],
                [-1, 2],
            ],
            [
                [0, 0],
                [1, 4],
                [5, 3],
                [4, 0],
            ],
        ];
        for (const quadrilateral of quadrilaterals) {
            const [o1, o2, o3, o4] = centers(collect({ quadrilateral }));
            const first = sub(o3!, o1!);
            const second = sub(o4!, o2!);
            expect(Math.hypot(first[0], first[1])).toBeCloseTo(Math.hypot(second[0], second[1]), 6);
            expect(Math.abs(dot(first, second))).toBeLessThan(1e-5);
        }
    });

    it("places every center outside its side and half a side from both endpoints", () => {
        const quadrilateral: Pt[] = [
            [0, 0],
            [4, 0],
            [5, 3],
            [1, 4],
        ];
        const result = centers(collect({ quadrilateral }));
        const centroid: Pt = [
            quadrilateral.reduce((sum, p) => sum + p[0], 0) / 4,
            quadrilateral.reduce((sum, p) => sum + p[1], 0) / 4,
        ];
        for (let index = 0; index < 4; index += 1) {
            const p = quadrilateral[index] as Pt;
            const q = quadrilateral[(index + 1) % 4] as Pt;
            const center = result[index] as Pt;
            const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const toLine = Math.abs(cross(sub(q, p), sub(center, p))) / (length || 1);
            expect(Math.hypot(center[0] - p[0], center[1] - p[1])).toBeCloseTo(
                length / Math.SQRT2,
                6,
            );
            expect(Math.hypot(center[0] - q[0], center[1] - q[1])).toBeCloseTo(
                length / Math.SQRT2,
                6,
            );
            expect(toLine).toBeCloseTo(length / 2, 6);
            const side = sub(q, p);
            expect(Math.sign(cross(side, sub(center, p)))).not.toBe(
                Math.sign(cross(side, sub(centroid, p))),
            );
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

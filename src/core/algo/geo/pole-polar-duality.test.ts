/**
 * pole-polar-duality.test.ts - Reciprocity, tangent case, degeneracy, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pole-polar-duality";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function entityPoint(frame: VisualFrame, id: string): Pt {
    const entity = frame.entities.find((entry) => entry.id === id);
    const value = entity?.value as number[] | undefined;
    return [Number(value?.[0]), Number(value?.[1])];
}

describe("Pole and Polar Duality", () => {
    it("keeps the polar, the foot, and the pole consistent", () => {
        const cases: Array<{ center: Pt; radius: number; point: Pt }> = [
            { center: [0, 0], radius: 3, point: [2, 1] },
            { center: [1, -2], radius: 2, point: [4, 1] },
            { center: [0, 0], radius: 1, point: [-0.4, 0.3] },
        ];
        for (const task of cases) {
            const final = collect(task).at(-1) as VisualFrame;
            const a = Number(final.meta["a"]);
            const b = Number(final.meta["b"]);
            const c = Number(final.meta["c"]);
            const [ox, oy] = task.center;
            const [px, py] = task.point;
            for (const id of ["l1", "l2"]) {
                const [x, y] = entityPoint(final, id);
                expect(a * x + b * y).toBeCloseTo(c, 9);
            }
            const [fx, fy] = entityPoint(final, "f");
            expect(a * fx + b * fy).toBeCloseTo(c, 9);
            const distance = Math.hypot(px - ox, py - oy);
            expect(Math.hypot(fx - ox, fy - oy) * distance).toBeCloseTo(task.radius ** 2, 9);
            expect(Math.abs(a * ox + b * oy - c) / Math.hypot(a, b)).toBeCloseTo(
                (task.radius ** 2) / distance,
                9,
            );
            expect(Number(final.meta["poleX"])).toBeCloseTo(px, 9);
            expect(Number(final.meta["poleY"])).toBeCloseTo(py, 9);

            const [p1x, p1y] = entityPoint(final, "p1");
            const [p2x, p2y] = entityPoint(final, "p2");
            expect((fx - ox) * (p1x - ox) + (fy - oy) * (p1y - oy)).toBeCloseTo(task.radius ** 2, 9);
            expect((fx - ox) * (p2x - ox) + (fy - oy) * (p2y - oy)).toBeCloseTo(task.radius ** 2, 9);
        }
    });

    it("recognizes the tangent case when the point is on the circle", () => {
        const final = collect({ center: [0, 0], radius: 2, point: [2, 0] }).at(-1);
        expect(final?.meta["onCircle"]).toBe(1);
        expect(Number(final?.meta["a"])).toBeCloseTo(2, 9);
        expect(Number(final?.meta["c"])).toBeCloseTo(4, 9);
    });

    it("reports the degenerate center case without throwing", () => {
        const frames = collect({ center: [1, 1], radius: 2, point: [1, 1] });
        expect(frames.at(-1)?.meta["degenerate"]).toBe(true);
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

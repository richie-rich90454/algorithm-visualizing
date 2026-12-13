/**
 * poncelet-porism.test.ts - Independent tangency and closure oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./poncelet-porism";

type Pt = [number, number];

function lineDistance(a: Pt, b: Pt, p: Pt): number {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    return Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / Math.hypot(dx, dy);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("PonceletPorism", () => {
    it("keeps vertices on the outer circle, sides tangent, and polygons closed", () => {
        const input = mod.defaultInput as { outerRadius: number; innerRadius: number; sides: number; starts: number };
        const outer = input.outerRadius;
        const inner = input.innerRadius;
        const center: Pt = [Math.sqrt(outer * (outer - 2 * inner)), 0];

        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const vertices = (last?.entities ?? []).filter((entity) => /^v-\d+-\d+$/.test(entity.id));
        expect(vertices.length).toBe(input.starts * (input.sides + 1));

        const byStart = new Map<number, Map<number, Pt>>();
        for (const entity of vertices) {
            const start = Number(entity.metadata["start"]);
            const index = Number(entity.metadata["index"]);
            const point: Pt = [Number(entity.metadata["px"]), Number(entity.metadata["py"])];
            const group = byStart.get(start) ?? new Map<number, Pt>();
            group.set(index, point);
            byStart.set(start, group);
        }

        for (const group of byStart.values()) {
            const ordered: Pt[] = [];
            for (let index = 0; index <= input.sides; index += 1) {
                const point = group.get(index);
                expect(point).toBeDefined();
                if (point) {
                    ordered.push(point);
                }
            }
            for (const point of ordered) {
                expect(Math.hypot(point[0], point[1])).toBeCloseTo(outer, 6);
            }
            for (let index = 0; index < input.sides; index += 1) {
                expect(lineDistance(ordered[index] as Pt, ordered[index + 1] as Pt, center)).toBeCloseTo(inner, 6);
            }
            const first = ordered[0] as Pt;
            const lastPoint = ordered[input.sides] as Pt;
            expect(Math.hypot(lastPoint[0] - first[0], lastPoint[1] - first[1])).toBeLessThan(1e-6);
        }

        // Euler's relation is satisfied by the default radii.
        const euler = Math.abs(center[0] * center[0] - outer * (outer - 2 * inner));
        expect(euler).toBeLessThan(1e-9);

        // Both the closing-side frame and the porism frame report a tiny gap.
        const closures = frames
            .filter((frame) => frame.codeLineNumber === 5 || frame.codeLineNumber === 6)
            .map((frame) => Number(frame.meta["closure"]));
        expect(closures.length).toBe(input.starts);
        closures.forEach((closure) => expect(closure).toBeLessThan(1e-6));
    });

    it("reports a nonzero gap when the polygon does not close", () => {
        const frames = [...mod.run({ outerRadius: 5, innerRadius: 2, sides: 4, starts: 1 })];
        const closing = frames.find((frame) => frame.codeLineNumber === 5);
        expect(Number(closing?.meta["closure"])).toBeGreaterThan(1e-3);
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("survives malformed input", () => {
        const frames = [...mod.run({ outerRadius: Number.NaN, innerRadius: -2, sides: 0, starts: 0 })];
        expect(frames.length).toBeGreaterThan(0);
    });
});

/**
 * kaleidoscope.test.ts - Independent dihedral-group oracle, radius
 * preservation, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kaleidoscope";

interface Input {
    order: number;
    points: number;
    seed: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function points(frame: VisualFrame): Array<[number, number]> {
    return frame.entities.map((entity) => entity.value as [number, number]);
}

function hasNear(list: Array<[number, number]>, [x, y]: [number, number], tolerance = 0.02): boolean {
    return list.some(([px, py]) => Math.hypot(px - x, py - y) <= tolerance);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Kaleidoscope Symmetry", () => {
    it("produces exactly 2n copies of the motif", () => {
        for (const input of [mod.defaultInput as Input, { order: 5, points: 7, seed: 3 }]) {
            const last = collect(input).at(-1)!;
            expect(last.entities.length).toBe(2 * input.order * input.points);
            expect(last.meta["pointCount"]).toBe(2 * input.order * input.points);
        }
    });

    it("is invariant under rotation by 2π/n and reflection", () => {
        const input = mod.defaultInput as Input;
        const last = collect(input).at(-1)!;
        const all = points(last);
        const step = (2 * Math.PI) / input.order;
        for (const [x, y] of all) {
            const rx = x * Math.cos(step) - y * Math.sin(step);
            const ry = x * Math.sin(step) + y * Math.cos(step);
            expect(hasNear(all, [rx, ry])).toBe(true);
            expect(hasNear(all, [x, -y])).toBe(true);
        }
    });

    it("keeps every point on a motif radius", () => {
        const input = mod.defaultInput as Input;
        const last = collect(input).at(-1)!;
        const radii = (last.meta["motif"] as Array<[number, number]>).map(([x, y]) => Math.hypot(x, y));
        for (const [x, y] of points(last)) {
            const radius = Math.hypot(x, y);
            expect(radii.some((candidate) => Math.abs(candidate - radius) < 0.02)).toBe(true);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect());
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

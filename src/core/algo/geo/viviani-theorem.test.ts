import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./viviani-theorem";

type Pt = [number, number];

const side = 4;
const height = (side * Math.sqrt(3)) / 2;
const A: Pt = [0, 0];
const B: Pt = [side, 0];
const C: Pt = [side / 2, height];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function lineDistance(p: Pt, a: Pt, b: Pt): number {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const norm = Math.hypot(dx, dy);
    if (norm === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    return Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / norm;
}

/** Independent oracle: reconstruct distances from the point coordinates. */
function oracle(p: Pt): number[] {
    return [lineDistance(p, B, C), lineDistance(p, C, A), lineDistance(p, A, B)];
}

describe("Viviani's Theorem", () => {
    it("keeps the distance sum equal to the altitude", () => {
        const frames = collect();
        const checked = frames.filter((frame) => frame.meta["sum"] !== undefined);
        expect(checked.length).toBeGreaterThanOrEqual(3);
        for (const frame of checked) {
            const p: Pt = [Number(frame.meta["px"] ?? 0), Number(frame.meta["py"] ?? 0)];
            const distances = oracle(p);
            expect(distances.reduce((total, value) => total + value, 0)).toBeCloseTo(height, 6);
            expect(Number(frame.meta["d1"])).toBeCloseTo(distances[0] ?? 0, 5);
            expect(Number(frame.meta["d2"])).toBeCloseTo(distances[1] ?? 0, 5);
            expect(Number(frame.meta["d3"])).toBeCloseTo(distances[2] ?? 0, 5);
            for (const distance of distances) expect(distance).toBeGreaterThanOrEqual(0);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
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
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

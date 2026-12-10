import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./hexbin-hexagonal-binning";

type Pt = [number, number];

function framesOf(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        covered.add(frame.codeLineNumber!);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
    });
    expect([...covered].sort((a, b) => a - b)).toEqual(module.pseudocode!.map((_, i) => i));
}

const SQRT3 = Math.sqrt(3);

function hexCenter(q: number, r: number, size: number): Pt {
    return [size * SQRT3 * (q + r / 2), size * (3 / 2) * r];
}

function nearestHexDistance(x: number, y: number, size: number): number {
    let best = Infinity;
    for (let q = -12; q <= 12; q += 1) {
        for (let r = -12; r <= 12; r += 1) {
            const [cx, cy] = hexCenter(q, r, size);
            best = Math.min(best, Math.hypot(cx - x, cy - y));
        }
    }
    return best;
}

describe("Hexagonal Binning", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("assigns each point to a nearest hexagon center", () => {
        const { points, size } = module.defaultInput as { points: Pt[]; size: number };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const assignments = last.meta.assignments as number[][];
        expect(assignments.length).toBe(points.length);
        points.forEach((p, i) => {
            const [q, r] = assignments[i]!;
            const [cx, cy] = hexCenter(q, r, size);
            const d = Math.hypot(cx - p[0], cy - p[1]);
            expect(d).toBeLessThanOrEqual(nearestHexDistance(p[0], p[1], size) + 1e-9);
        });
    });

    it("counts every point exactly once", () => {
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const bins = last.meta.bins as Array<{ q: number; r: number; count: number }>;
        const total = bins.reduce((sum, b) => sum + b.count, 0);
        expect(total).toBe((module.defaultInput as { points: Pt[] }).points.length);
        for (const bin of bins) expect(bin.count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});

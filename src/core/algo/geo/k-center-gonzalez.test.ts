/**
 * k-center-gonzalez.test.ts – exact k-center oracle on small sets, the
 * 2-approximation guarantee, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./k-center-gonzalez";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Exact optimum by enumerating every k-subset. */
function optimalRadius(points: Pt[], k: number): number {
    const n = points.length;
    let best = Number.POSITIVE_INFINITY;
    const chosen: number[] = [];
    const search = (start: number): void => {
        if (chosen.length === k) {
            let radius = 0;
            for (const point of points) {
                let nearest = Number.POSITIVE_INFINITY;
                for (const center of chosen) {
                    nearest = Math.min(nearest, dist(point, points[center] as Pt));
                }
                radius = Math.max(radius, nearest);
            }
            best = Math.min(best, radius);
            return;
        }
        for (let i = start; i < n; i += 1) {
            chosen.push(i);
            search(i + 1);
            chosen.pop();
        }
    };
    search(0);
    return best;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
}

describe("KCenterGonzalez", () => {
    it("is within a factor of two of the exact optimum", () => {
        const input = mod.defaultInput as { points: Pt[]; k: number };
        const frames = collect(input);
        checkFrames(frames, input.points.length);
        const last = frames[frames.length - 1];
        const centers = last?.meta["centers"] as number[];
        const radius = Number(last?.meta["radius"]);

        expect(centers).toHaveLength(input.k);
        expect(new Set(centers).size).toBe(input.k);
        for (const center of centers) {
            expect(center).toBeGreaterThanOrEqual(0);
            expect(center).toBeLessThan(input.points.length);
        }

        const recomputed = Math.max(
            ...input.points.map((point) =>
                Math.min(...centers.map((center) => dist(point, input.points[center] as Pt))),
            ),
        );
        expect(radius).toBeCloseTo(recomputed, 6);

        const optimal = optimalRadius(input.points, input.k);
        expect(radius).toBeGreaterThanOrEqual(optimal - 1e-9);
        expect(radius).toBeLessThanOrEqual(2 * optimal + 1e-9);
    });

    it("uses every point as a center when k equals n", () => {
        const points: Pt[] = [
            [0, 0],
            [2, 1],
            [4, 0],
        ];
        const frames = collect({ points, k: 3 });
        const last = frames[frames.length - 1];
        expect(last?.meta["radius"]).toBe(0);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

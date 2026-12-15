/**
 * bundle-adjustment.test.ts - Independent reprojection-cost oracle, recovery
 * of the generating configuration, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bundle-adjustment";

interface Camera {
    x: number;
    y: number;
    theta: number;
}

interface Point {
    x: number;
    y: number;
}

interface Observation {
    camera: number;
    point: number;
    z: [number, number];
}

interface Task {
    cameras: Camera[];
    points: Point[];
    observations: Observation[];
}

const TRUE_CAMERAS: Camera[] = [
    { x: 0, y: 0, theta: 0 },
    { x: 3, y: 0.5, theta: 0.3 },
];
const TRUE_POINTS: Point[] = [
    { x: 1, y: 1 },
    { x: 2, y: -1 },
    { x: 4, y: 2 },
];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function project(camera: Camera, point: Point): [number, number] {
    const dx = point.x - camera.x;
    const dy = point.y - camera.y;
    const cos = Math.cos(camera.theta);
    const sin = Math.sin(camera.theta);
    return [cos * dx + sin * dy, -sin * dx + cos * dy];
}

/** Independent cost: reproject with the reported estimates and sum squares. */
function costFrom(cameras: Camera[], points: Point[], observations: Observation[]): number {
    let total = 0;
    for (const observation of observations) {
        const predicted = project(cameras[observation.camera] as Camera, points[observation.point] as Point);
        total += (predicted[0] - observation.z[0]) ** 2 + (predicted[1] - observation.z[1]) ** 2;
    }
    return total;
}

function near(actual: { x: number; y: number }, expected: { x: number; y: number }, tolerance: number): boolean {
    return Math.hypot(actual.x - expected.x, actual.y - expected.y) <= tolerance;
}

function checkFrames(frames: VisualFrame[], observationCount: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(observationCount * 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(observationCount);
        expect(frame.meta["cols"]).toBe(2);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Bundle Adjustment", () => {
    const input = mod.defaultInput as Task;

    it("lowers the reprojection cost and reaches a near-zero error", () => {
        const frames = collect();
        checkFrames(frames, input.observations.length);
        const initial = costFrom(input.cameras, input.points, input.observations);
        const finalCost = Number(frames.at(-1)!.meta["finalCost"]);
        expect(finalCost).toBeLessThan(initial);
        expect(finalCost).toBeLessThan(1e-3);
    });

    it("matches an independent cost recomputed from the reported estimates", () => {
        const last = collect().at(-1)!;
        const cameras = last.meta["cameras"] as unknown as Camera[];
        const points = last.meta["points"] as unknown as Point[];
        const recomputed = costFrom(cameras, points, input.observations);
        expect(Math.abs(recomputed - Number(last.meta["finalCost"]))).toBeLessThan(1e-2);
    });

    it("recovers the configuration that generated the observations", () => {
        const last = collect().at(-1)!;
        const cameras = last.meta["cameras"] as unknown as Camera[];
        const points = last.meta["points"] as unknown as Point[];
        expect(Math.abs(cameras[1]!.theta - TRUE_CAMERAS[1]!.theta)).toBeLessThan(0.05);
        expect(near(cameras[1]!, TRUE_CAMERAS[1]!, 0.05)).toBe(true);
        points.forEach((point, index) => expect(near(point, TRUE_POINTS[index]!, 0.05)).toBe(true));
    });

    it("keeps the first camera fixed to remove the gauge freedom", () => {
        const last = collect().at(-1)!;
        const cameras = last.meta["cameras"] as unknown as Camera[];
        expect(cameras[0]).toEqual(input.cameras[0]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.observations.length);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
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

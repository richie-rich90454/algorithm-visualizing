/**
 * zero-moment-point.test.ts - Analytic acceleration oracle for a cubic CoM,
 * independent ZMP formula, ray-casting point-in-polygon, margin signs, frame
 * shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./zero-moment-point";
import type { VisualFrame } from "@/types";

type Point = [number, number];
type Sample = [number, number, number];

interface Input {
    com: Sample[];
    support: Point[];
    dt: number;
    g: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Analytic derivatives of the default cubic trajectory. */
function analytic(t: number): { ax: number; ay: number } {
    return { ax: 0.04 - 0.03 * t, ay: 0.03 };
}

/** Independent membership test by ray casting. */
function rayInside(polygon: Point[], point: Point): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const [xi, yi] = polygon[i]!;
        const [xj, yj] = polygon[j]!;
        if (
            yi > point[1] !== yj > point[1] &&
            point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
        ) {
            inside = !inside;
        }
    }
    return inside;
}

describe("Zero Moment Point", () => {
    it("matches the analytic acceleration of the cubic CoM", () => {
        const last = collect().at(-1)!;
        const accelerations = last.meta["accelerations"] as Array<[number, number]>;
        expect(accelerations).toHaveLength(input.com.length);
        accelerations.forEach((acceleration, index) => {
            const t = index * input.dt;
            const expected = analytic(t);
            expect(acceleration[0]).toBeCloseTo(expected.ax, 5);
            expect(acceleration[1]).toBeCloseTo(expected.ay, 5);
        });
    });

    it("matches the ZMP formula from the CoM and acceleration", () => {
        const last = collect().at(-1)!;
        const zmp = last.meta["zmp"] as Array<[number, number]>;
        input.com.forEach((sample, index) => {
            const t = index * input.dt;
            const { ax, ay } = analytic(t);
            expect(zmp[index]![0]).toBeCloseTo(sample[0] - (sample[2] / input.g) * ax, 5);
            expect(zmp[index]![1]).toBeCloseTo(sample[1] - (sample[2] / input.g) * ay, 5);
        });
    });

    it("agrees with ray casting on polygon membership", () => {
        const last = collect().at(-1)!;
        const inside = last.meta["inside"] as Array<boolean | null>;
        const zmp = last.meta["zmp"] as Array<[number, number]>;
        inside.forEach((flag, index) => {
            expect(flag).toBe(rayInside(input.support, zmp[index]!));
        });
        expect(inside.some((flag) => flag === false)).toBe(true);
        expect(inside.some((flag) => flag === true)).toBe(true);
    });

    it("signs the margin consistently with membership", () => {
        const last = collect().at(-1)!;
        const margins = last.meta["margins"] as Array<number | null>;
        const inside = last.meta["inside"] as Array<boolean | null>;
        margins.forEach((margin, index) => {
            if (margin === null) return;
            if (inside[index]) expect(margin).toBeGreaterThanOrEqual(0);
            else expect(margin).toBeLessThanOrEqual(0);
        });
        expect(last.meta["stable"]).toBe((last.meta["minMargin"] as number) >= 0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const expectedEntities = input.support.length + 2 * input.com.length;
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBe(expectedEntities);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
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

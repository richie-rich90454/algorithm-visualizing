/**
 * whitted-ray-tracing.test.ts - Independent quadratic intersection oracle over
 * the rays the module reports, the reflection law, background handling, frame
 * shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./whitted-ray-tracing";
import type { VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Scene {
    width: number;
    height: number;
    planeY: number;
    spheres: Array<{ center: Vec3; radius: number; albedo: number; id: string }>;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Independent intersection: standard quadratic coefficients for spheres. */
function oracleNearest(scene: Scene, origin: Vec3, direction: Vec3): { id: string; t: number } {
    let best = { id: "none", t: Infinity };
    for (const sphere of scene.spheres) {
        const oc: Vec3 = [
            origin[0] - sphere.center[0],
            origin[1] - sphere.center[1],
            origin[2] - sphere.center[2],
        ];
        const a = dot(direction, direction);
        const b = 2 * dot(oc, direction);
        const c = dot(oc, oc) - sphere.radius * sphere.radius;
        const discriminant = b * b - 4 * a * c;
        if (discriminant < 0) continue;
        const root = Math.sqrt(discriminant);
        for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
            if (t > 1e-6 && t < best.t) best = { id: sphere.id, t };
        }
    }
    if (Math.abs(direction[1]) > 1e-9) {
        const t = (scene.planeY - origin[1]) / direction[1];
        if (t > 1e-6 && t < best.t) best = { id: "plane", t };
    }
    return best;
}

function checkFrames(frames: VisualFrame[], scene: Scene): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(scene.width * scene.height);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Whitted Ray Tracing", () => {
    const scene = mod.defaultInput as unknown as Scene;

    it("matches an independent quadratic intersection oracle on every reported ray", () => {
        let checked = 0;
        for (const frame of collect()) {
            const hit = frame.meta["hit"];
            if (typeof hit !== "string" || !frame.meta["origin"]) continue;
            const origin = frame.meta["origin"] as Vec3;
            const direction = frame.meta["direction"] as Vec3;
            const expected = oracleNearest(scene, origin, direction);
            expect(hit).toBe(expected.id);
            if (expected.id === "none") expect(Number(frame.meta["t"])).toBe(-1);
            else expect(Number(frame.meta["t"])).toBeCloseTo(expected.t, 9);
            checked += 1;
        }
        expect(checked).toBe(scene.width * scene.height);
    });

    it("obeys the reflection law r = d - 2(d·n)n", () => {
        let checked = 0;
        for (const frame of collect()) {
            const reflected = frame.meta["reflectedDirection"] as Vec3 | undefined;
            if (!reflected) continue;
            const direction = frame.meta["direction"] as Vec3;
            const normal = frame.meta["normal"] as Vec3;
            const k = 2 * dot(direction, normal);
            for (let axis = 0; axis < 3; axis += 1) {
                expect(reflected[axis]).toBeCloseTo(
                    (direction[axis] as number) - k * (normal[axis] as number),
                    9,
                );
            }
            expect(Math.hypot(...reflected)).toBeCloseTo(1, 9);
            expect(dot(reflected, normal)).toBeCloseTo(-dot(direction, normal), 9);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("leaves at least one pixel as background and fills the rest in [0, 1]", () => {
        const final = collect().at(-1)!;
        const image = final.meta["image"] as number[][];
        expect(image).toHaveLength(scene.height);
        const flat = image.flat();
        expect(flat).toHaveLength(scene.width * scene.height);
        expect(flat.every((value) => value >= 0 && value <= 1)).toBe(true);
        expect(flat.some((value) => value === 0.05)).toBe(true);
        expect(flat.some((value) => value !== 0.05)).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        checkFrames(frames, scene);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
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

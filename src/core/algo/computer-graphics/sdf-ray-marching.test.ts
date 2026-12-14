/**
 * sdf-ray-marching.test.ts - Closed-form ray-circle intersection oracle, the
 * no-tunneling safety invariant, the miss case, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sdf-ray-marching";
import type { VisualFrame } from "@/types";

interface Circle {
    cx: number;
    cy: number;
    r: number;
}

interface Input {
    origin: [number, number];
    direction: [number, number];
    circles: Circle[];
}

const input = mod.defaultInput as Input;

function oracleSdf(x: number, y: number, circles: Circle[]): number {
    return circles.reduce((best, circle) => Math.min(best, Math.hypot(x - circle.cx, y - circle.cy) - circle.r), Infinity);
}

/** Exact first positive intersection of the ray with any circle. */
function analyticHit({ origin, direction, circles }: Input): number {
    let best = Infinity;
    for (const circle of circles) {
        const ox = origin[0] - circle.cx;
        const oy = origin[1] - circle.cy;
        const b = 2 * (ox * direction[0] + oy * direction[1]);
        const c = ox * ox + oy * oy - circle.r * circle.r;
        const disc = b * b - 4 * c;
        if (disc < 0) continue;
        const root = Math.sqrt(disc);
        for (const candidate of [(-b - root) / 2, (-b + root) / 2]) {
            if (candidate > 0 && candidate < best) best = candidate;
        }
    }
    return best;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

describe("SDF Ray Marching", () => {
    it("hits the surface at the analytic intersection", () => {
        const last = collect().at(-1)!;
        expect(last.meta["hit"]).toBe(true);
        expect(last.meta["hitT"] as number).toBeCloseTo(analyticHit(input), 2);
        const point = last.meta["point"] as [number, number];
        expect(Math.abs(oracleSdf(point[0], point[1], input.circles))).toBeLessThan(2e-3);
    });

    it("never tunnels past the surface: every sample keeps t + d <= hit", () => {
        const hit = analyticHit(input);
        for (const frame of collect()) {
            const t = frame.meta["t"] as number;
            const samples = frame.meta["samples"] as Array<[number, number]>;
            if (t >= hit) continue;
            for (const [sampleT, distance] of samples) {
                if (sampleT >= hit) continue;
                expect(sampleT + distance).toBeLessThanOrEqual(hit + 1e-6);
            }
        }
    });

    it("reports a miss when the ray points away from the scene", () => {
        const last = collect({ ...input, direction: [-1, 0], origin: [-4, 0.3] }).at(-1)!;
        expect(last.meta["hit"]).toBe(false);
        expect(last.meta["t"] as number).toBeGreaterThan(0);
    });

    it("evaluates exactly the signed distance at every recorded sample", () => {
        for (const frame of collect()) {
            const samples = frame.meta["samples"] as Array<[number, number]>;
            const direction = frame.meta["direction"] as [number, number];
            const origin = frame.meta["origin"] as [number, number];
            for (const [t, distance] of samples) {
                const x = origin[0] + t * direction[0];
                const y = origin[1] + t * direction[1];
                expect(distance).toBeCloseTo(oracleSdf(x, y, input.circles), 5);
            }
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(9 * 17);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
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

/**
 * clothoid-euler-spiral.test.ts – Independent RK4 integration of the defining
 * ODE, circle and line closed forms, curvature property, frame shape,
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./clothoid-euler-spiral";

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 5000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(5000);
    return frames;
}

function lastMeta(input: unknown) {
    const frames = framesFor(input);
    return frames[frames.length - 1]!.meta as { x: number; y: number; theta: number };
}

/**
 * Independent oracle: integrate dx/ds = cos θ, dy/ds = sin θ, dθ/ds = κ0 + c s
 * with classical RK4 on a fine grid.
 */
function rk4(k0: number, c: number, length: number): { x: number; y: number; theta: number } {
    const steps = 20000;
    const h = length / steps;
    let x = 0;
    let y = 0;
    let theta = 0;
    const deriv = (s: number, state: { x: number; y: number; theta: number }) => ({
        x: Math.cos(state.theta),
        y: Math.sin(state.theta),
        theta: k0 + c * s,
    });
    for (let i = 0; i < steps; i += 1) {
        const s = i * h;
        const state = { x, y, theta };
        const a = deriv(s, state);
        const b = deriv(s + h / 2, {
            x: x + (h / 2) * a.x,
            y: y + (h / 2) * a.y,
            theta: theta + (h / 2) * a.theta,
        });
        const d = deriv(s + h / 2, {
            x: x + (h / 2) * b.x,
            y: y + (h / 2) * b.y,
            theta: theta + (h / 2) * b.theta,
        });
        const e = deriv(s + h, {
            x: x + h * d.x,
            y: y + h * d.y,
            theta: theta + h * d.theta,
        });
        x += (h / 6) * (a.x + 2 * b.x + 2 * d.x + e.x);
        y += (h / 6) * (a.y + 2 * b.y + 2 * d.y + e.y);
        theta += (h / 6) * (a.theta + 2 * b.theta + 2 * d.theta + e.theta);
    }
    return { x, y, theta };
}

describe("Clothoid (Euler Spiral)", () => {
    it("matches an independent RK4 solution of the defining ODE", () => {
        for (const [k0, c, length] of [
            [0, 0.15, 8],
            [0.05, -0.1, 6],
            [-0.08, 0.2, 5],
        ] as Array<[number, number, number]>) {
            const meta = lastMeta({ curvature0: k0, curvatureRate: c, arcLength: length });
            const oracle = rk4(k0, c, length);
            expect(meta.x).toBeCloseTo(oracle.x, 4);
            expect(meta.y).toBeCloseTo(oracle.y, 4);
            expect(meta.theta).toBeCloseTo(oracle.theta, 6);
        }
    });

    it("matches the exact circle and line when curvature is constant or zero", () => {
        const k = 0.05;
        const length = 10;
        const circle = lastMeta({ curvature0: k, curvatureRate: 0, arcLength: length });
        expect(circle.x).toBeCloseTo(Math.sin(k * length) / k, 5);
        expect(circle.y).toBeCloseTo((1 - Math.cos(k * length)) / k, 5);

        const line = lastMeta({ curvature0: 0, curvatureRate: 0, arcLength: length });
        expect(line.x).toBeCloseTo(length, 6);
        expect(line.y).toBeCloseTo(0, 6);
    });

    it("has curvature equal to the slope of the heading samples", () => {
        const k0 = 0.02;
        const c = 0.12;
        const frames = framesFor({ curvature0: k0, curvatureRate: c, arcLength: 7 });
        const headings = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => ({ s: frame.meta.s as number, theta: frame.meta.theta as number }));
        for (let i = 1; i < headings.length; i += 1) {
            const a = headings[i - 1]!;
            const b = headings[i]!;
            const slope = (b.theta - a.theta) / (b.s - a.s);
            expect(slope).toBeCloseTo(k0 + c * ((a.s + b.s) / 2), 6);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(20);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(200);
    });
});

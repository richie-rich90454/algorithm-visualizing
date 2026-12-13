/**
 * marden-steiner-inellipse.test.ts - Independent checks of the derivative-root
 * foci, the midpoint-distance semi-axis, tangency, frame shape, termination,
 * and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./marden-steiner-inellipse";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function add(a: Pt, b: Pt): Pt {
    return [a[0] + b[0], a[1] + b[1]];
}

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function mul(a: Pt, b: Pt): Pt {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

function abs(a: Pt): number {
    return Math.hypot(a[0], a[1]);
}

function metaPoint(frame: { meta: Record<string, unknown> }, key: string): Pt {
    const value = frame.meta[key];
    if (!Array.isArray(value) || value.length !== 2) {
        throw new Error(`missing point meta ${key}`);
    }
    return [Number(value[0]), Number(value[1])];
}

function metaNumber(frame: { meta: Record<string, unknown> }, key: string): number {
    const value = frame.meta[key];
    if (typeof value !== "number") {
        throw new Error(`missing numeric meta ${key}`);
    }
    return value;
}

describe("MardenSteinerInellipse", () => {
    const triangle: Pt[] = [
        [0, 0],
        [8, 0],
        [2, 6],
    ];

    it("places the foci at roots of the derivative", () => {
        const frames = collect({ triangle });
        const focusFrame = frames.find((f) => f.meta["f1"] !== undefined);
        expect(focusFrame).toBeDefined();
        const f1 = metaPoint(focusFrame!, "f1");
        const f2 = metaPoint(focusFrame!, "f2");
        const [z0, z1, z2] = triangle as [Pt, Pt, Pt];
        // p'(z) from the factored form, independent of the coefficient formula.
        const deriv = (z: Pt): Pt =>
            add(add(mul(sub(z, z1), sub(z, z2)), mul(sub(z, z0), sub(z, z2))), mul(sub(z, z0), sub(z, z1)));
        expect(abs(deriv(f1))).toBeLessThan(1e-6);
        expect(abs(deriv(f2))).toBeLessThan(1e-6);
    });

    it("centers the ellipse at the centroid", () => {
        const frames = collect({ triangle });
        const centerFrame = frames.find((f) => f.meta["center"] !== undefined)!;
        const center = metaPoint(centerFrame, "center");
        const centroid = metaPoint(centerFrame, "centroid");
        expect(center[0]).toBeCloseTo(centroid[0], 9);
        expect(center[1]).toBeCloseTo(centroid[1], 9);
    });

    it("uses midpoints for the semi-major axis and matches the area ratio", () => {
        const frames = collect({ triangle });
        const focusFrame = frames.find((f) => f.meta["f1"] !== undefined)!;
        const f1 = metaPoint(focusFrame, "f1");
        const f2 = metaPoint(focusFrame, "f2");
        const ellipseFrame = frames.find((f) => f.meta["rotation"] !== undefined)!;
        const semiMajor = metaNumber(ellipseFrame, "semiMajor");
        const semiMinor = metaNumber(ellipseFrame, "semiMinor");
        const midpoints: Pt[] = [
            [(triangle[1]![0] + triangle[2]![0]) / 2, (triangle[1]![1] + triangle[2]![1]) / 2],
            [(triangle[2]![0] + triangle[0]![0]) / 2, (triangle[2]![1] + triangle[0]![1]) / 2],
            [(triangle[0]![0] + triangle[1]![0]) / 2, (triangle[0]![1] + triangle[1]![1]) / 2],
        ];
        for (const m of midpoints) {
            expect((abs(sub(m, f1)) + abs(sub(m, f2))) / 2).toBeCloseTo(semiMajor, 6);
        }
        const triangleArea =
            Math.abs((triangle[1]![0] - triangle[0]![0]) * (triangle[2]![1] - triangle[0]![1]) -
                (triangle[2]![0] - triangle[0]![0]) * (triangle[1]![1] - triangle[0]![1])) / 2;
        expect((Math.PI * semiMajor * semiMinor) / triangleArea).toBeCloseTo(Math.PI / (3 * Math.sqrt(3)), 6);
    });

    it("is tangent to each side at its midpoint", () => {
        const frames = collect({ triangle });
        const centerFrame = frames.find((f) => f.meta["center"] !== undefined)!;
        const center = metaPoint(centerFrame, "center");
        const ellipseFrame = frames.find((f) => f.meta["rotation"] !== undefined)!;
        const a = metaNumber(ellipseFrame, "semiMajor");
        const b = metaNumber(ellipseFrame, "semiMinor");
        const theta = metaNumber(ellipseFrame, "rotation");
        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        const toLocal = (p: Pt): Pt => [
            (p[0] - center[0]) * ct + (p[1] - center[1]) * st,
            -(p[0] - center[0]) * st + (p[1] - center[1]) * ct,
        ];
        for (let i = 0; i < 3; i += 1) {
            const p = triangle[i]!;
            const q = triangle[(i + 1) % 3]!;
            const m: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
            const [u0, v0] = toLocal(m);
            const [u1, v1] = toLocal(q);
            const du = u1 - u0;
            const dv = v1 - v0;
            const qa = (du / a) ** 2 + (dv / b) ** 2;
            const qb = 2 * ((u0 * du) / (a * a) + (v0 * dv) / (b * b));
            const qc = (u0 / a) ** 2 + (v0 / b) ** 2 - 1;
            const discriminant = qb * qb - 4 * qa * qc;
            expect(Math.abs(discriminant)).toBeLessThan(1e-6);
            expect(-qb / (2 * qa)).toBeCloseTo(0, 6);
        }
    });

    it("emits well-formed point frames with every code line used", () => {
        const frames = collect({ triangle });
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("handles a degenerate triangle without NaN coordinates", () => {
        const frames = collect({ triangle: [[0, 0], [2, 2], [4, 4]] });
        const last = frames[frames.length - 1]!;
        expect(last.meta["degenerate"]).toBe(true);
        for (const entity of last.entities) {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(collect({ triangle })).toEqual(collect({ triangle }));
    });
});

/**
 * perspective-correct-texture-mapping.test.ts - Perspective-Correct Texture Mapping.
 *
 * The oracle casts a camera ray through every pixel, intersects the textured
 * quad's plane in 3D, and solves for the exact (u, v). That is independent of
 * the module's barycentric interpolation.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./perspective-correct-texture-mapping";

const SCREEN = 12;
const TEXTURE = 4;

interface QuadInput {
    width: number;
    depth: number;
    focal: number;
}

type Vec3 = [number, number, number];

function det3(a: Vec3, b: Vec3, c: Vec3): number {
    return (
        a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])
    );
}

/** Exact ray-plane intersection; returns raw texture coordinates or null. */
function exactUV(input: QuadInput, px: number, py: number): [number, number] | null {
    const a: Vec3 = [-1, -1, 4];
    const e1: Vec3 = [input.width, 0, input.depth];
    const e2: Vec3 = [0, input.width, input.depth * 0.5];
    const dir: Vec3 = [(px - SCREEN / 2) / input.focal, (py - SCREEN / 2) / input.focal, 1];
    const rhs: Vec3 = [-a[0], -a[1], -a[2]];
    const c0: Vec3 = e1;
    const c1: Vec3 = e2;
    const c2: Vec3 = [-dir[0], -dir[1], -dir[2]];
    const det = det3(c0, c1, c2);
    if (Math.abs(det) < 1e-12) return null;
    const u = det3(rhs, c1, c2) / det;
    const v = det3(c0, rhs, c2) / det;
    return [u, v];
}

function texelOf(uv: [number, number]): number {
    const tu = Math.max(0, Math.min(TEXTURE - 1, Math.floor(uv[0] * TEXTURE)));
    const tv = Math.max(0, Math.min(TEXTURE - 1, Math.floor(uv[1] * TEXTURE)));
    return tv * TEXTURE + tu;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? pc.length).toBeLessThan(pc.length);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(fs.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const DEFAULT_INPUT = mod.defaultInput as QuadInput;

const CASES: QuadInput[] = [
    DEFAULT_INPUT,
    { width: 1.5, depth: 3, focal: 10 },
    { width: 2.5, depth: 0.5, focal: 15 },
];

describe("PerspectiveCorrectTextureMapping", () => {
    it("matches exact ray-plane texture coordinates", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            const final = fs[fs.length - 1]!;
            const texels = final.meta["texels"] as number[];
            const us = final.meta["perspectiveU"] as number[];
            const vs = final.meta["perspectiveV"] as number[];
            for (let py = 0; py < SCREEN; py += 1) {
                for (let px = 0; px < SCREEN; px += 1) {
                    const index = py * SCREEN + px;
                    const uv = exactUV(input, px, py);
                    if (!uv) continue;
                    const [u, v] = uv;
                    const inside = u >= 0 && u <= 1 && v >= 0 && v <= 1;
                    const nearBoundary = u < 1e-6 || u > 1 - 1e-6 || v < 1e-6 || v > 1 - 1e-6;
                    const clearlyOutside = u < -1e-6 || u > 1 + 1e-6 || v < -1e-6 || v > 1 + 1e-6;
                    if (inside && !nearBoundary) {
                        expect(us[index]).toBeCloseTo(u, 4);
                        expect(vs[index]).toBeCloseTo(v, 4);
                        const tu = us[index]! * TEXTURE;
                        const tv = vs[index]! * TEXTURE;
                        const nearTexelEdge =
                            Math.abs(tu - Math.round(tu)) < 1e-3 || Math.abs(tv - Math.round(tv)) < 1e-3;
                        if (!nearTexelEdge) {
                            expect(texels[index]).toBe(texelOf([us[index]!, vs[index]!]));
                        }
                    }
                    if (clearlyOutside) {
                        expect(texels[index]).toBe(-1);
                    }
                    if ((texels[index] ?? -1) >= 0) {
                        expect(us[index]).toBeCloseTo(u, 4);
                        expect(vs[index]).toBeCloseTo(v, 4);
                    }
                }
            }
        }
    });

    it("differs from the affine baseline where depth varies", () => {
        const fs = frames(DEFAULT_INPUT);
        let maxGap = 0;
        for (const frame of fs) {
            if (frame.meta["affine"] === undefined) continue;
            const affine = frame.meta["affine"] as number[];
            const pixel = frame.meta["pixel"] as number[];
            const exact = exactUV(DEFAULT_INPUT, pixel[0]!, pixel[1]!);
            if (!exact) continue;
            maxGap = Math.max(maxGap, Math.abs(affine[0]! - exact[0]) + Math.abs(affine[1]! - exact[1]));
        }
        expect(maxGap).toBeGreaterThan(1e-3);
    });

    it("is deterministic and terminates", () => {
        expect(frames(mod.defaultInput)).toEqual(frames(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

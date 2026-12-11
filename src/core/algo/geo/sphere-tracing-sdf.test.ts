/**
 * sphere-tracing-sdf.test.ts – Independent dense-sampling oracle, no-tunneling
 * property, hit accuracy, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./sphere-tracing-sdf";

type Vec = [number, number];

const RAYS = 5;
const MAX_T = 9;
const EPS = 0.02;
const ORIGIN: Vec = [0, -3.2];
const CIRCLE = { center: [-2, 0] as Vec, radius: 1.2 };
const BOX = { center: [1.5, 0.2] as Vec, half: [1.0, 0.8] as Vec };

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 20000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(20000);
    return frames;
}

/** Independent copy of the scene, written for the oracle only. */
function sdf(p: Vec): number {
    const dc = Math.hypot(p[0] - CIRCLE.center[0], p[1] - CIRCLE.center[1]) - CIRCLE.radius;
    const qx = Math.abs(p[0] - BOX.center[0]) - BOX.half[0];
    const qy = Math.abs(p[1] - BOX.center[1]) - BOX.half[1];
    const db = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
    return Math.min(dc, db);
}

function rayDirection(r: number): Vec {
    const x = -3.2 + (r * 6.4) / (RAYS - 1);
    const dx = x - ORIGIN[0];
    const dy = 2.4 - ORIGIN[1];
    const length = Math.hypot(dx, dy);
    return [dx / length, dy / length];
}

/** Brute-force first t where the ray is within ε of a surface, or −1. */
function denseTrace(r: number): number {
    const dir = rayDirection(r);
    const dt = 0.001;
    for (let t = 0; t <= MAX_T; t += dt) {
        const p: Vec = [ORIGIN[0] + t * dir[0], ORIGIN[1] + t * dir[1]];
        if (sdf(p) <= EPS) return t;
    }
    return -1;
}

function finalHits(input: unknown): number[] {
    const frames = framesFor(input);
    const last = frames[frames.length - 1]!;
    return last.meta.hits as number[];
}

describe("Sphere Tracing (SDF)", () => {
    it("classifies and locates every ray like dense sampling", () => {
        const hits = finalHits(mod.defaultInput);
        expect(hits.length).toBe(RAYS);
        for (let r = 0; r < RAYS; r += 1) {
            const oracle = denseTrace(r);
            if (oracle < 0) {
                expect(hits[r]).toBe(-1);
            } else {
                expect(hits[r]).toBeGreaterThanOrEqual(0);
                expect(Math.abs(hits[r]! - oracle)).toBeLessThan(0.1);
            }
        }
    });

    it("never tunnels through a surface and stops within ε of one", () => {
        const hits = finalHits(mod.defaultInput);
        for (let r = 0; r < RAYS; r += 1) {
            const t = hits[r]!;
            if (t < 0) continue;
            const dir = rayDirection(r);
            const end: Vec = [ORIGIN[0] + t * dir[0], ORIGIN[1] + t * dir[1]];
            expect(Math.abs(sdf(end))).toBeLessThanOrEqual(EPS + 1e-9);
            for (let u = 0; u < t - 1e-6; u += 0.002) {
                const p: Vec = [ORIGIN[0] + u * dir[0], ORIGIN[1] + u * dir[1]];
                expect(sdf(p)).toBeGreaterThanOrEqual(-1e-9);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(30);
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
        expect(first.length).toBeLessThan(1000);
    });
});

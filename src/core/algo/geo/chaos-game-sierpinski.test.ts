/**
 * chaos-game-sierpinski.test.ts – Independent LCG/midpoint oracle, containment,
 * frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./chaos-game-sierpinski";

type Pt = [number, number];

const VERTICES: Pt[] = [
    [0, 0],
    [8, 0],
    [4, 4 * Math.sqrt(3)],
];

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

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Independent replay of the chaos game. */
function reference(iterations: number, seed: number): Pt[] {
    const rand = lcg(seed);
    let current: Pt = [...VERTICES[0]!] as Pt;
    const points: Pt[] = [];
    for (let i = 0; i < iterations; i += 1) {
        const chosen = Math.min(2, Math.floor(rand() * 3));
        const target = VERTICES[chosen]!;
        current = [(current[0] + target[0]) / 2, (current[1] + target[1]) / 2];
        points.push(current);
    }
    return points;
}

function barycentric(p: Pt): [number, number, number] {
    const [a, b, c] = VERTICES as [Pt, Pt, Pt];
    const v0: Pt = [c[0] - a[0], c[1] - a[1]];
    const v1: Pt = [b[0] - a[0], b[1] - a[1]];
    const v2: Pt = [p[0] - a[0], p[1] - a[1]];
    const d00 = v0[0] * v0[0] + v0[1] * v0[1];
    const d01 = v0[0] * v1[0] + v0[1] * v1[1];
    const d11 = v1[0] * v1[0] + v1[1] * v1[1];
    const d20 = v2[0] * v0[0] + v2[1] * v0[1];
    const d21 = v2[0] * v1[0] + v2[1] * v1[1];
    const denom = d00 * d11 - d01 * d01;
    const v = (d11 * d20 - d01 * d21) / denom;
    const w = (d00 * d21 - d01 * d20) / denom;
    return [1 - v - w, v, w];
}

describe("Chaos Game (Sierpinski)", () => {
    it("matches an independent seeded replay", () => {
        for (const [iterations, seed] of [
            [10, 1],
            [60, 12345],
            [25, 777],
        ] as Array<[number, number]>) {
            const frames = framesFor({ iterations, seed });
            const final = frames[frames.length - 1]!;
            const flat = final.meta.points as number[];
            const actual: Pt[] = [];
            for (let i = 0; i < flat.length; i += 2) actual.push([flat[i]!, flat[i + 1]!]);
            expect(actual).toEqual(reference(iterations, seed));
        }
    });

    it("keeps every point inside the triangle", () => {
        const frames = framesFor(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        const flat = final.meta.points as number[];
        for (let i = 0; i < flat.length; i += 2) {
            const [u, v, w] = barycentric([flat[i]!, flat[i + 1]!]);
            expect(u).toBeGreaterThanOrEqual(-1e-9);
            expect(v).toBeGreaterThanOrEqual(-1e-9);
            expect(w).toBeGreaterThanOrEqual(-1e-9);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(400);
    });
});

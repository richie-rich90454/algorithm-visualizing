/**
 * circle-packing-in-circle.test.ts – Independent seeded packer, containment,
 * disjointness, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./circle-packing-in-circle";

interface Circle {
    x: number;
    y: number;
    r: number;
}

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

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Independent reimplementation of the greedy packer. */
function reference(radius: number, minRadius: number, target: number, seed: number): Circle[] {
    const rand = lcg(seed);
    const placed: Circle[] = [];
    for (let attempts = 0; placed.length < target && attempts < 20000; attempts += 1) {
        let x = 0;
        let y = 0;
        for (let guard = 0; guard < 1000; guard += 1) {
            x = (rand() * 2 - 1) * radius;
            y = (rand() * 2 - 1) * radius;
            if (x * x + y * y <= radius * radius) break;
        }
        let fit = radius - Math.hypot(x, y);
        for (const c of placed) {
            fit = Math.min(fit, Math.hypot(x - c.x, y - c.y) - c.r);
        }
        if (fit >= minRadius) placed.push({ x, y, r: fit });
    }
    return placed;
}

describe("Circle Packing in a Circle", () => {
    it("matches an independent seeded packer", () => {
        for (const input of [
            { radius: 10, minRadius: 0.4, target: 24, seed: 12345 },
            { radius: 6, minRadius: 0.5, target: 12, seed: 7 },
        ]) {
            const frames = framesFor(input);
            const final = frames[frames.length - 1]!;
            const flat = (final.meta.circles as number[][]).flat();
            const expected = reference(input.radius, input.minRadius, input.target, input.seed);
            expect(flat.length).toBe(expected.length * 3);
            expected.forEach((c, index) => {
                expect(flat[index * 3]).toBeCloseTo(c.x, 9);
                expect(flat[index * 3 + 1]).toBeCloseTo(c.y, 9);
                expect(flat[index * 3 + 2]).toBeCloseTo(c.r, 9);
            });
        }
    });

    it("keeps circles inside the container and pairwise disjoint", () => {
        const radius = 10;
        const frames = framesFor({ radius, minRadius: 0.4, target: 24, seed: 12345 });
        const final = frames[frames.length - 1]!;
        const circles = final.meta.circles as number[][];
        expect(circles.length).toBe(24);
        for (const [x, y, r] of circles as Array<[number, number, number]>) {
            expect(Math.hypot(x, y) + r).toBeLessThanOrEqual(radius + 1e-9);
            expect(r).toBeGreaterThanOrEqual(0.4 - 1e-9);
        }
        for (let i = 0; i < circles.length; i += 1) {
            for (let j = i + 1; j < circles.length; j += 1) {
                const a = circles[i] as [number, number, number];
                const b = circles[j] as [number, number, number];
                expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(a[2] + b[2] - 1e-9);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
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
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
    });
});

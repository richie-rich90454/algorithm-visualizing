/**
 * ray-aabb-slab-intersection.test.ts – Dense sampling oracle, miss cases,
 * frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ray-aabb-slab-intersection";

type Pt = [number, number];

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

/** Independent oracle: sample the ray and look for the first point in the box. */
function sampleEntry(origin: Pt, direction: Pt, box: { min: Pt; max: Pt }): number | null {
    const loX = Math.min(box.min[0], box.max[0]);
    const hiX = Math.max(box.min[0], box.max[0]);
    const loY = Math.min(box.min[1], box.max[1]);
    const hiY = Math.max(box.min[1], box.max[1]);
    for (let t = 0; t <= 20; t += 0.001) {
        const x = origin[0] + direction[0] * t;
        const y = origin[1] + direction[1] * t;
        if (x >= loX - 1e-9 && x <= hiX + 1e-9 && y >= loY - 1e-9 && y <= hiY + 1e-9) {
            return t;
        }
    }
    return null;
}

const CASES: Array<{ origin: Pt; direction: Pt; box: { min: Pt; max: Pt } }> = [
    { origin: [0, 0], direction: [1, 0.6], box: { min: [1, 1], max: [4, 3] } },
    { origin: [0, 5], direction: [1, 0], box: { min: [1, 1], max: [4, 3] } },
    { origin: [2, 2], direction: [1, 0], box: { min: [1, 1], max: [4, 3] } },
    { origin: [5, 5], direction: [1, 1], box: { min: [1, 1], max: [4, 3] } },
    { origin: [-2, 1], direction: [1, 0], box: { min: [1, 1], max: [4, 3] } },
    { origin: [2, 0], direction: [0, 1], box: { min: [1, 1], max: [4, 3] } },
];

describe("Ray–AABB Intersection (Slabs)", () => {
    it("agrees with a dense sampling oracle", () => {
        for (const input of CASES) {
            const frames = framesFor(input);
            const final = frames[frames.length - 1]!;
            const expected = sampleEntry(input.origin, input.direction, input.box);
            const hit = final.meta.hit as boolean;
            expect(hit).toBe(expected !== null);
            if (expected !== null) {
                expect(final.meta.tMin as number).toBeCloseTo(expected, 2);
                expect(final.meta.tMin as number).toBeLessThanOrEqual(final.meta.tMax as number);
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
        expect(first.length).toBeLessThan(50);
    });
});

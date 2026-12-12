/**
 * sqrt3-subdivision.test.ts – Euler invariant, affine equivariance, boundary
 * preservation, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./sqrt3-subdivision";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalFrame(input: unknown) {
    const frames = collect(input);
    return frames[frames.length - 1]!;
}

function positionOf(frame: ReturnType<typeof finalFrame>, id: string): [number, number] {
    const entity = frame.entities.find((candidate) => candidate.id === id);
    const value = entity?.value;
    if (Array.isArray(value) && value.length === 2) {
        return [Number(value[0]), Number(value[1])];
    }
    return [Number.NaN, Number.NaN];
}

const BASE_VERTICES: Array<[number, number]> = [
    [1, 1],
    [0, 0],
    [3, 0],
    [3, 2],
    [0, 2],
];
const BASE_FACES = [
    [0, 1, 2],
    [0, 2, 3],
    [0, 3, 4],
    [0, 4, 1],
];

describe("Sqrt3Subdivision", () => {
    it("satisfies the Euler characteristic of a disk", () => {
        const last = finalFrame(mod.defaultInput);
        const vertices = Number(last.meta["vertices"]);
        const faces = Number(last.meta["faces"]);
        const edges = Number(last.meta["edges"]);
        expect(vertices).toBe(BASE_VERTICES.length + BASE_FACES.length);
        expect(faces).toBe(BASE_FACES.length * 3);
        expect(vertices - edges + faces).toBe(1);
    });

    it("triples the face count after the split and keeps it after flips", () => {
        const frames = collect(mod.defaultInput);
        const split = frames.find((frame) => frame.codeLineNumber === 2)!;
        expect(Number(split.meta["faces"])).toBe(BASE_FACES.length * 3);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["faces"])).toBe(BASE_FACES.length * 3);
    });

    it("is equivariant under translation", () => {
        const shift: [number, number] = [5, 7];
        const translated = {
            vertices: BASE_VERTICES.map(([x, y]): [number, number] => [x + shift[0], y + shift[1]]),
            faces: BASE_FACES,
        };
        const original = finalFrame(mod.defaultInput);
        const moved = finalFrame(translated);
        for (let index = 0; index < Number(original.meta["vertices"]); index += 1) {
            const [ox, oy] = positionOf(original, `v-${index}`);
            const [mx, my] = positionOf(moved, `v-${index}`);
            expect(mx).toBeCloseTo(ox + shift[0], 9);
            expect(my).toBeCloseTo(oy + shift[1], 9);
        }
    });

    it("keeps boundary vertices fixed", () => {
        const frames = collect(mod.defaultInput);
        const first = frames[0]!;
        const last = frames[frames.length - 1]!;
        for (const index of [1, 2, 3, 4]) {
            expect(positionOf(last, `v-${index}`)).toEqual(positionOf(first, `v-${index}`));
        }
    });

    it("emits well-formed graph frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(typeof entity.metadata["index"]).toBe("number");
            }
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with mesh statistics", () => {
        const last = finalFrame(mod.defaultInput);
        expect(last.meta["vertices"]).toBeTypeOf("number");
        expect(last.meta["faces"]).toBeTypeOf("number");
        expect(last.meta["edges"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

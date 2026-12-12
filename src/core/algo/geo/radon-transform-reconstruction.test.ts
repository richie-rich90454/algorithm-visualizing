/**
 * radon-transform-reconstruction.test.ts – Geometric projection properties,
 * reconstruction contrast, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./radon-transform-reconstruction";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Recover each raw projection row from the frame that stored its last detector. */
function rawProjections(frames: ReturnType<typeof collect>, size: number): number[][] {
    const detectorCount = 2 * size + 1;
    const rows: number[][] = [];
    for (const frame of frames) {
        if (frame.codeLineNumber !== 4) {
            continue;
        }
        const match = /sinogram\[(\d+)\]\[(\d+)\]/.exec(frame.description);
        if (!match) {
            continue;
        }
        const angle = Number(match[1]);
        const detector = Number(match[2]);
        if (detector !== detectorCount - 1) {
            continue;
        }
        rows[angle] = frame.entities
            .filter((entity) => entity.metadata["row"] === angle)
            .sort((a, b) => Number(a.metadata["col"]) - Number(b.metadata["col"]))
            .map((entity) => Number(entity.value));
    }
    return rows;
}

describe("RadonTransformReconstruction", () => {
    it("places a blob's projection centroid at its projected position", () => {
        const size = 9;
        const angles = 8;
        const blob = [{ x: 2, y: -1, radius: 1, value: 1 }];
        const frames = collect({ size, angles, phantom: blob });
        const rows = rawProjections(frames, size);
        const maxS = size;
        for (let angle = 0; angle < angles; angle += 1) {
            const row = rows[angle] ?? [];
            let mass = 0;
            let moment = 0;
            row.forEach((value, detector) => {
                mass += value;
                moment += value * (detector - maxS);
            });
            const centroid = mass === 0 ? 0 : moment / mass;
            const theta = (angle * Math.PI) / angles;
            expect(centroid).toBeCloseTo(2 * Math.cos(theta) - 1 * Math.sin(theta), 1);
        }
    });

    it("gives a centered disk a symmetric projection at every angle", () => {
        const size = 9;
        const frames = collect({
            size,
            angles: 6,
            phantom: [{ x: 0, y: 0, radius: 2.5, value: 1 }],
        });
        const rows = rawProjections(frames, size);
        const maxS = size;
        for (const row of rows) {
            for (let s = 1; s <= maxS; s += 1) {
                expect(row[maxS + s] ?? 0).toBeCloseTo(row[maxS - s] ?? 0, 3);
            }
        }
    });

    it("reconstructs more mass inside the phantom than far outside it", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const center = 4;
        let inside = 0;
        let insideCount = 0;
        let outside = 0;
        let outsideCount = 0;
        for (const entity of last.entities) {
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            const radius = Math.hypot(col - center, row - center);
            const value = Number(entity.value);
            if (radius <= 2.6) {
                inside += value;
                insideCount += 1;
            } else if (radius >= 4) {
                outside += value;
                outsideCount += 1;
            }
        }
        const insideMean = inside / Math.max(1, insideCount);
        const outsideMean = outside / Math.max(1, outsideCount);
        expect(insideMean).toBeGreaterThan(outsideMean);
        expect(insideMean).toBeGreaterThan(0);
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with an image statistic", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

/** inverted-file-index-search.test.ts - Brute-force nearest-neighbor oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./inverted-file-index-search";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function bruteForceNearest(points: number[], query: number): number {
    let best = Infinity;
    for (const point of points) {
        best = Math.min(best, Math.abs(point - query));
    }
    return best;
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("InvertedFileIndexSearch", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames[frames.length - 1]!.meta.found).toBeGreaterThanOrEqual(0);
    });

    it("returns the exact nearest neighbor when every list is probed", () => {
        const random = seeded(808);
        for (let trial = 0; trial < 40; trial += 1) {
            const points = Array.from(
                { length: 1 + Math.floor(random() * 12) },
                () => Math.floor(random() * 40) - 20,
            );
            const query = Math.floor(random() * 40) - 20;
            const lists = 1 + Math.floor(random() * 4);
            const frames = collect({ points, query, lists, probes: lists });
            const last = frames[frames.length - 1]!;
            expect(last.meta.distance as number).toBeCloseTo(bruteForceNearest(points, query), 9);
        }
    });

    it("never beats brute force when probing a single list", () => {
        const random = seeded(909);
        for (let trial = 0; trial < 40; trial += 1) {
            const points = Array.from(
                { length: 2 + Math.floor(random() * 12) },
                () => Math.floor(random() * 40) - 20,
            );
            const query = Math.floor(random() * 40) - 20;
            const frames = collect({ points, query, lists: 3, probes: 1 });
            const last = frames[frames.length - 1]!;
            if ((last.meta.found as number) >= 0) {
                expect(last.meta.distance as number).toBeGreaterThanOrEqual(
                    bruteForceNearest(points, query) - 1e-9,
                );
            }
        }
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.centroids)).toEqual(
            second.map((frame) => frame.meta.centroids),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
    });

    it("handles an empty point set", () => {
        const frames = collect({ points: [], query: 3 });
        expect(frames[frames.length - 1]!.meta.found).toBe(-1);
        expect(frames[frames.length - 1]!.entities).toHaveLength(0);
    });

    it("marks exactly the points whose assignment changed in each Lloyd iteration", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            if (typeof frame.meta.changed !== "number") continue;
            const swapped = frame.entities.filter((entity) => entity.state === "swapped").length;
            expect(swapped).toBe(frame.meta.changed);
        }
    });
});

/**
 * page-cache-readahead.test.ts - Independent simulation, window bounds,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./page-cache-readahead";
import type { VisualFrame } from "@/types";

interface Reference {
    hits: number;
    misses: number;
    window: number;
}

/** Reference policy coded directly from the prose specification. */
function reference(accesses: number[], capacity: number, maxWindow: number): Reference {
    const cache: number[] = [];
    const touch = (page: number): void => {
        const index = cache.indexOf(page);
        if (index >= 0) {
            cache.splice(index, 1);
        }
        cache.push(page);
        if (cache.length > capacity) {
            cache.shift();
        }
    };
    let window = 2;
    let last = -1;
    let hits = 0;
    let misses = 0;
    for (const page of accesses) {
        const hit = cache.includes(page);
        if (hit) {
            hits += 1;
            touch(page);
        } else {
            misses += 1;
            touch(page);
        }
        window =
            page === last + 1
                ? Math.min(maxWindow, window * 2)
                : Math.max(2, Math.floor(window / 2));
        last = page;
        if (!hit) {
            for (let offset = 1; offset <= window; offset += 1) {
                touch(page + offset);
            }
        }
    }
    return { hits, misses, window };
}

function checkFrames(frames: VisualFrame[], count: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(count);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(1);
        expect(frame.meta["cols"]).toBe(count);
        const window = Number(frame.meta["window"]);
        expect(window).toBeGreaterThanOrEqual(2);
        expect(window).toBeLessThanOrEqual(8);
    });
}

describe("Adaptive page cache readahead", () => {
    it("matches an independent simulation on several workloads", () => {
        const workloads: Array<{ accesses: number[]; cacheSize: number; maxWindow: number }> = [
            {
                accesses: [1, 2, 3, 4, 5, 6, 30, 31, 32, 33, 34, 50, 51],
                cacheSize: 8,
                maxWindow: 8,
            },
            { accesses: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], cacheSize: 4, maxWindow: 6 },
            { accesses: [10, 20, 10, 30, 10, 40, 10, 50], cacheSize: 6, maxWindow: 8 },
            { accesses: [5, 6, 7, 8, 9, 10, 11, 12], cacheSize: 2, maxWindow: 4 },
        ];
        for (const workload of workloads) {
            const frames = [...mod.run(workload)];
            checkFrames(frames, workload.accesses.length);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(workload.accesses, workload.cacheSize, workload.maxWindow);
            expect(final?.["hits"]).toBe(expected.hits);
            expect(final?.["misses"]).toBe(expected.misses);
            expect(final?.["window"]).toBe(expected.window);
            expect(Number(final?.["hits"]) + Number(final?.["misses"])).toBe(
                workload.accesses.length,
            );
        }
        const defaultFrames = [...mod.run(mod.defaultInput)];
        expect(new Set(defaultFrames.map((frame) => frame.codeLineNumber)).size).toBe(
            mod.pseudocode?.length,
        );
    });

    it("prefetches more usefully on a sequential stream than on a random one", () => {
        const sequential = [
            ...mod.run({
                accesses: Array.from({ length: 40 }, (_, i) => i),
                cacheSize: 8,
                maxWindow: 8,
            }),
        ];
        const random = [
            ...mod.run({
                accesses: Array.from({ length: 40 }, (_, i) => (i * 17) % 97),
                cacheSize: 8,
                maxWindow: 8,
            }),
        ];
        const seqFinal = sequential[sequential.length - 1]?.meta;
        const randFinal = random[random.length - 1]?.meta;
        expect(Number(seqFinal?.["hits"])).toBeGreaterThan(Number(randFinal?.["hits"]));
        expect(Number(seqFinal?.["useful"])).toBeLessThanOrEqual(Number(seqFinal?.["prefetched"]));
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

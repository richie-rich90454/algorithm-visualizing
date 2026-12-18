/** shuffle-sharding.test.ts - Independent assignment replay, brute-force overlap, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./shuffle-sharding";
import type { VisualFrame } from "@/types";

function replay(seed: number, workers: number, size: number, tenants: number): number[][] {
    let state = seed;
    const next = () => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return state / 0x7fffffff;
    };
    const result: number[][] = [];
    for (let t = 0; t < tenants; t += 1) {
        const set = new Set<number>();
        while (set.size < Math.min(size, workers)) set.add(Math.floor(next() * workers) % workers);
        result.push([...set].sort((a, b) => a - b));
    }
    return result;
}

/** Exact overlap probability by enumerating every pair of subsets. */
function bruteOverlap(workers: number, size: number): number {
    const subsets: number[][] = [];
    const build = (start: number, current: number[]) => {
        if (current.length === size) {
            subsets.push([...current]);
            return;
        }
        for (let w = start; w < workers; w += 1) build(w + 1, [...current, w]);
    };
    build(0, []);
    let hits = 0;
    for (const a of subsets) {
        for (const b of subsets) {
            if (a.some((w) => b.includes(w))) hits += 1;
        }
    }
    return hits / (subsets.length * subsets.length);
}

function checkFrames(frames: VisualFrame[], tenants: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(tenants);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("ShuffleSharding", () => {
    it("matches an independent replay of the assignments", () => {
        const input = { workers: 8, shardSize: 2, tenants: 4, seed: 12345 };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.tenants);
        const expected = replay(input.seed, input.workers, input.shardSize, input.tenants);
        const finalBars = frames[frames.length - 1]?.entities.map(
            (entity) => entity.metadata["shard"],
        );
        expect(finalBars).toEqual(expected.map((shard) => shard.join(",")));
        for (const shard of expected) {
            expect(new Set(shard).size).toBe(input.shardSize);
            expect(shard.every((w) => w >= 0 && w < input.workers)).toBe(true);
        }
    });

    it("marks exactly the tenants that share the failed worker", () => {
        const frames = [
            ...mod.run({ workers: 8, shardSize: 2, tenants: 4, seed: 12345, failedWorker: 3 }),
        ];
        checkFrames(frames, 4);
        const meta = frames[frames.length - 1]?.meta;
        const affected = String(meta?.["affectedCount"]);
        const shards = frames[frames.length - 1]?.entities.map((entity) =>
            String(entity.metadata["shard"]).split(",").map(Number),
        );
        const expected = shards?.filter((shard) => shard.includes(3)).length ?? 0;
        expect(Number(affected)).toBe(expected);
    });

    it("reports the exact pairwise overlap probability", () => {
        const frames = [...mod.run({ workers: 8, shardSize: 2, tenants: 4, seed: 7 })];
        const reported = Number(frames[0]?.meta["overlapProbability"]);
        expect(reported).toBeCloseTo(bruteOverlap(8, 2), 12);
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

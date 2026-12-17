/**
 * adaptive-query-execution.test.ts - Independent strategy oracle, partition
 * invariants, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./adaptive-query-execution";
import type { VisualFrame } from "@/types";

interface AqeInput {
    partitions: number[];
    broadcastThreshold: number;
    targetRows: number;
    estimatedRows: number;
}

function checkFrames(frames: VisualFrame[], partitions: number[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const total = partitions.reduce((sum, size) => sum + size, 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.meta["rows"]).toBe(total);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const current = frame.meta["partitions"] as number[];
        expect(current.reduce((sum, size) => sum + size, 0)).toBe(total);
        expect(current.every((size) => size >= 0)).toBe(true);
        const ids = frame.entities.map((entity) => entity.id);
        expect(ids).toContain("scan");
        expect(ids).toContain("join");
        expect(ids).toContain("agg");
        expect(frame.entities.every((entity) => entity.metadata["parentId"] !== undefined)).toBe(
            true,
        );
    });
}

/** Independent oracle for the join decision. */
function expectedStrategy(total: number, threshold: number): string {
    return total <= threshold ? "Broadcast" : "SortMerge";
}

/** Independent coalescing written as a reduce over the partition list. */
function referenceCoalesce(partitions: number[], target: number): number[] {
    return partitions.reduce<number[]>((acc, size) => {
        if (acc.length === 0) return [size];
        const last = acc[acc.length - 1] ?? 0;
        if (last + size <= target) {
            acc[acc.length - 1] = last + size;
        } else {
            acc.push(size);
        }
        return acc;
    }, []);
}

describe("AdaptiveQueryExecution", () => {
    it("switches to sort-merge when the measured rows exceed the threshold", () => {
        const input = mod.defaultInput as AqeInput;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.partitions);
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        const total = input.partitions.reduce((sum, size) => sum + size, 0);
        expect(meta["strategy"]).toBe(expectedStrategy(total, input.broadcastThreshold));
        expect(meta["strategy"]).toBe("SortMerge");
        expect(meta["partitions"]).toEqual([5, 4, 4, 4, 1]);
    });

    it("keeps the broadcast join when the measured rows fit", () => {
        const input: AqeInput = {
            partitions: [2, 1, 1],
            broadcastThreshold: 10,
            targetRows: 4,
            estimatedRows: 2,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.partitions);
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        expect(meta["strategy"]).toBe(expectedStrategy(4, 10));
        expect(meta["strategy"]).toBe("Broadcast");
    });

    it("coalesces to the reference partition count and bounds every split piece", () => {
        const input = mod.defaultInput as AqeInput;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        const finalPartitions = meta["partitions"] as number[];
        const coalesced = referenceCoalesce(input.partitions, input.targetRows);
        expect(coalesced.reduce((sum, size) => sum + size, 0)).toBe(
            input.partitions.reduce((sum, size) => sum + size, 0),
        );
        expect(finalPartitions.length).toBeGreaterThanOrEqual(coalesced.length);
        expect(Math.max(...finalPartitions)).toBeLessThanOrEqual(
            Math.max(1.5 * input.targetRows, ...input.partitions),
        );
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});

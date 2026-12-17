/**
 * late-materialization.test.ts - Naive filter/project oracle, fetch-count
 * checks, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./late-materialization";
import type { VisualFrame } from "@/types";

interface TableInput {
    data?: number[][];
    predicateColumn?: number;
    selectColumns?: number[];
    threshold?: number;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
    });
}

/** Naive row-at-a-time filter and projection. */
function naive(
    data: number[][],
    predicateColumn: number,
    selectColumns: number[],
    threshold: number,
) {
    const survivors: number[] = [];
    const result: number[][] = [];
    data.forEach((row, index) => {
        if ((row[predicateColumn] ?? 0) >= threshold) {
            survivors.push(index);
            result.push(selectColumns.map((col) => row[col] ?? 0));
        }
    });
    return { survivors, result };
}

function runCase(input: TableInput): Record<string, unknown> {
    const frames = [...mod.run(input)];
    const data = input.data ?? [];
    checkFrames(frames, data.length, data[0]?.length ?? 0);
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("Late Materialization", () => {
    it("returns the same tuples as a naive filter and projection", () => {
        const input = mod.defaultInput as TableInput;
        const data = input.data as number[][];
        const predicateColumn = input.predicateColumn as number;
        const selectColumns = input.selectColumns as number[];
        const threshold = input.threshold as number;
        const meta = runCase(input);
        const expected = naive(data, predicateColumn, selectColumns, threshold);
        expect(meta["survivors"]).toEqual(expected.survivors);
        expect(meta["result"]).toEqual(expected.result);
        expect(meta["earlyFetches"]).toBe(24);
        expect(meta["lateFetches"]).toBe(18);
        expect(meta["lateFetches"] as number).toBeLessThan(meta["earlyFetches"] as number);
    });

    it("matches the early plan's result on every frame that has one", () => {
        const input = mod.defaultInput as TableInput;
        const data = input.data as number[][];
        const expected = naive(
            data,
            input.predicateColumn as number,
            input.selectColumns as number[],
            input.threshold as number,
        ).result;
        const frames = [...mod.run(input)];
        const withResult = frames.filter(
            (frame) =>
                frame.meta["phase"] !== "late" && (frame.meta["result"] as number[][]).length > 0,
        );
        expect(withResult.length).toBeGreaterThan(0);
        for (const frame of withResult) {
            expect(frame.meta["result"]).toEqual(expected);
        }
    });

    it("handles empty and full survivor sets", () => {
        const input = mod.defaultInput as TableInput;
        const none = runCase({ ...input, threshold: 1000 });
        expect(none["survivors"]).toEqual([]);
        expect(none["result"]).toEqual([]);
        expect(none["lateFetches"]).toBe(6);
        const all = runCase({ ...input, threshold: -1 });
        expect((all["survivors"] as number[]).length).toBe(6);
        expect((all["result"] as number[][]).length).toBe(6);
        expect(all["lateFetches"]).toBe(all["earlyFetches"]);
    });

    it("does not double count a selected predicate column", () => {
        const input: TableInput = {
            data: [
                [10, 1, 2],
                [20, 3, 4],
                [5, 5, 6],
            ],
            predicateColumn: 0,
            selectColumns: [0, 2],
            threshold: 9,
        };
        const meta = runCase(input);
        expect(meta["result"]).toEqual([
            [10, 2],
            [20, 4],
        ]);
        // Three predicate reads plus column 2 for the two survivors.
        expect(meta["lateFetches"]).toBe(5);
        expect(meta["earlyFetches"]).toBe(9);
    });

    it("is deterministic across runs", () => {
        const first = runCase(mod.defaultInput as TableInput);
        const second = runCase(mod.defaultInput as TableInput);
        expect(first["result"]).toEqual(second["result"]);
        expect(first["lateFetches"]).toBe(second["lateFetches"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});

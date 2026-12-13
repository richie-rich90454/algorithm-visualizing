/**
 * set-similarity-join.test.ts - Brute-force Jaccard oracle, prefix-filter
 * exactness on several inputs, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./set-similarity-join";
import type { VisualFrame } from "@/types";

/** Brute-force all-pairs Jaccard join. */
function reference(records: string[][], threshold: number): string[] {
    const pairs: string[] = [];
    for (let i = 0; i < records.length; i += 1) {
        for (let j = i + 1; j < records.length; j += 1) {
            const left = new Set(records[i]);
            const right = new Set(records[j]);
            const shared = [...left].filter((token) => right.has(token)).length;
            const union = left.size + right.size - shared;
            const similarity = union === 0 ? 1 : shared / union;
            if (similarity >= threshold) pairs.push(`${i}-${j}`);
        }
    }
    return pairs;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
    });
}

describe("SetSimilarityJoin", () => {
    it("matches a brute-force Jaccard join on the default input", () => {
        const input = mod.defaultInput as { records: string[][]; threshold: number };
        const frames = [...mod.run(input)];
        const cols = Math.max(...input.records.map((record) => new Set(record).size));
        checkFrames(frames, input.records.length, cols);
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        expect([...(final["pairs"] as string[])].sort()).toEqual(
            reference(input.records, input.threshold).sort(),
        );
    });

    it("stays exact for several thresholds and record collections", () => {
        const collections: Array<{ records: string[][]; threshold: number }> = [
            {
                records: [
                    ["red", "green", "blue", "cyan"],
                    ["red", "green", "blue", "magenta"],
                    ["green", "blue", "cyan", "black"],
                    ["red", "yellow", "black"],
                    ["cyan", "magenta", "black", "white"],
                ],
                threshold: 0.3,
            },
            {
                records: [
                    ["1", "2", "3", "4", "5"],
                    ["1", "2", "3", "4", "6"],
                    ["2", "3", "4", "5", "6"],
                    ["1", "3", "5", "7"],
                ],
                threshold: 0.6,
            },
            {
                records: [
                    ["x", "y"],
                    ["x", "y"],
                    ["y", "z"],
                    ["x", "z"],
                ],
                threshold: 0.5,
            },
            {
                records: [
                    ["solo"],
                    ["solo"],
                    ["other"],
                ],
                threshold: 1,
            },
        ];
        for (const testCase of collections) {
            const frames = [...mod.run(testCase)];
            const cols = Math.max(1, ...testCase.records.map((record) => new Set(record).size));
            checkFrames(frames, testCase.records.length, cols);
            const final = (frames[frames.length - 1] as VisualFrame).meta;
            expect([...(final["pairs"] as string[])].sort()).toEqual(
                reference(testCase.records, testCase.threshold).sort(),
            );
        }
    });

    it("only keeps pairs whose verified similarity reaches the threshold", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.meta["phase"] !== "verify") continue;
            const similarity = Number(frame.meta["similarity"]);
            const threshold = Number(frame.meta["threshold"]);
            expect(frame.meta["accepted"]).toBe(similarity >= threshold);
            expect(Number(frame.meta["intersection"])).toBeLessThanOrEqual(Number(frame.meta["union"]));
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

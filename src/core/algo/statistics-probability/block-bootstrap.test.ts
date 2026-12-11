/**
 * block-bootstrap.test.ts - Structural oracle for block resampling and frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./block-bootstrap";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[];
    blockLength: number;
    resamples: number;
    seed: number;
    alpha: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

/** Verify that every resample is a concatenation of contiguous blocks. */
function checkStructure(input: Input, frames: VisualFrame[]): void {
    const finalMeta = frames[frames.length - 1]?.meta;
    const means = finalMeta?.["means"] as number[];
    const starts = finalMeta?.["starts"] as number[];
    const indices = finalMeta?.["indices"] as number[];
    const n = input.data.length;
    const b = Math.min(n, Math.max(1, input.blockLength));
    const blocks = Math.ceil(n / b);

    expect(means.length).toBe(input.resamples);
    expect(starts.length).toBe(input.resamples * blocks);
    expect(indices.length).toBe(input.resamples * n);

    for (let r = 0; r < input.resamples; r += 1) {
        let cursor = r * n;
        for (let q = 0; q < blocks; q += 1) {
            const start = starts[r * blocks + q] ?? 0;
            expect(start).toBeGreaterThanOrEqual(0);
            expect(start).toBeLessThanOrEqual(n - b);
            for (let offset = 0; offset < b && cursor < (r + 1) * n; offset += 1) {
                expect(indices[cursor]).toBe(Math.min(n - 1, start + offset));
                cursor += 1;
            }
        }
        expect(cursor).toBe((r + 1) * n);
        const values = indices.slice(r * n, (r + 1) * n).map((index) => input.data[index] ?? 0);
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
        expect(means[r]).toBeCloseTo(mean, 10);
    }

    const sorted = [...means].sort((a, b2) => a - b2);
    const lower = sorted[Math.min(sorted.length - 1, Math.floor((input.alpha / 2) * sorted.length))] ?? 0;
    const upper = sorted[
        Math.max(0, Math.min(sorted.length - 1, Math.ceil((1 - input.alpha / 2) * sorted.length) - 1))
    ] ?? 0;
    expect(Number(finalMeta?.["ciLower"])).toBeCloseTo(lower, 10);
    expect(Number(finalMeta?.["ciUpper"])).toBeCloseTo(upper, 10);
}

describe("Moving Block Bootstrap", () => {
    it("builds each resample from contiguous blocks", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        checkStructure(input, frames);
    });

    it("handles a truncated final block", () => {
        const input: Input = {
            data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
            blockLength: 4,
            resamples: 6,
            seed: 11,
            alpha: 0.05,
        };
        const frames = [...mod.run(input)];
        checkStructure(input, frames);
    });

    it("is reproducible from the seed", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const other = [...mod.run({ ...input, seed: input.seed + 1 })];
        expect((other[other.length - 1]?.meta["means"] as number[])).not.toEqual(
            first[first.length - 1]?.meta["means"],
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

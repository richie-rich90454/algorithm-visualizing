/**
 * integral-image.test.ts – Brute-force prefix and rectangle sums, frame shape,
 * line coverage, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./integral-image";
import type { VisualFrame } from "@/types";

type Image = number[][];
type Query = { r1: number; c1: number; r2: number; c2: number };

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent prefix sums, computed with two nested loops per cell. */
function oracleTable(image: Image): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            let sum = 0;
            for (let i = 0; i <= r; i += 1) {
                for (let j = 0; j <= c; j += 1) {
                    sum += image[i]?.[j] ?? 0;
                }
            }
            return sum;
        }),
    );
}

/** Independent rectangle sum, straight from the pixels. */
function oracleRectangle(image: Image, query: Query): number {
    let sum = 0;
    for (let r = query.r1; r <= query.r2; r += 1) {
        for (let c = query.c1; c <= query.c2; c += 1) {
            sum += image[r]?.[c] ?? 0;
        }
    }
    return sum;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
}

describe("IntegralImage", () => {
    it("builds the same table as nested prefix sums", () => {
        const image = (mod.defaultInput as { image: Image }).image;
        const frames = collect(mod.defaultInput);
        checkFrames(frames, image.length, image[0]?.length ?? 0);
        const expected = oracleTable(image);
        const last = frames[frames.length - 1]!;
        for (const entity of last.entities) {
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            expect(Number(entity.metadata["table"])).toBe(expected[row]?.[col] ?? 0);
        }
    });

    it("answers a rectangle query with four lookups", () => {
        const { image, query } = mod.defaultInput as { image: Image; query: Query };
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["sum"])).toBe(oracleRectangle(image, query));

        const other = { r1: 0, c1: 2, r2: 4, c2: 3 };
        const otherFrames = collect({ image, query: other });
        const otherLast = otherFrames[otherFrames.length - 1]!;
        expect(Number(otherLast.meta["sum"])).toBe(oracleRectangle(image, other));
    });

    it("treats out-of-range corners as zero", () => {
        const image: Image = [
            [2, 3],
            [4, 5],
        ];
        const query = { r1: 0, c1: 0, r2: 1, c2: 1 };
        const frames = collect({ image, query });
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["sum"])).toBe(14);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

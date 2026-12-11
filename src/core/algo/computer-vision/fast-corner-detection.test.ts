/**
 * fast-corner-detection.test.ts – Independent circular-arc oracle, offset
 * invariance, frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./fast-corner-detection";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent FAST-9 decision. The ring is traversed counterclockwise (the
 * reverse of the module's order), which cannot change a circular run length.
 */
function oracleCorner(image: Image, r: number, c: number, threshold: number): boolean {
    const ring: Array<[number, number]> = [
        [-3, -1],
        [-2, -2],
        [-1, -3],
        [0, -3],
        [1, -3],
        [2, -2],
        [3, -1],
        [3, 0],
        [3, 1],
        [2, 2],
        [1, 3],
        [0, 3],
        [-1, 3],
        [-2, 2],
        [-3, 1],
        [-3, 0],
    ];
    const center = image[r]?.[c] ?? 0;
    const text = ring
        .map(([dr, dc]) => {
            const value = image[r + dr]?.[c + dc] ?? 0;
            return value >= center + threshold ? "b" : value <= center - threshold ? "d" : "s";
        })
        .join("");
    const runs = (text + text).match(/b+|d+/g) ?? [];
    const longest = Math.min(16, Math.max(0, ...runs.map((run) => run.length)));
    return longest >= 9;
}

function oracleCorners(image: Image, threshold: number): string[] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const corners: string[] = [];
    for (let r = 3; r + 3 < rows; r += 1) {
        for (let c = 3; c + 3 < cols; c += 1) {
            if (oracleCorner(image, r, c, threshold)) {
                corners.push(`cell-${r}-${c}`);
            }
        }
    }
    return corners.sort();
}

describe("FastCornerDetection", () => {
    const image = (mod.defaultInput as { image: Image }).image;
    const threshold = 5;

    it("matches an independent circular-arc decision", () => {
        const last = collect(mod.defaultInput).at(-1)!;
        const found = last.entities
            .filter((entity) => entity.state === "sorted")
            .map((entity) => entity.id)
            .sort();
        expect(found).toEqual(oracleCorners(image, threshold));
        expect(found.length).toBeGreaterThan(0);
    });

    it("is invariant to a constant brightness offset", () => {
        const shifted = image.map((row) => row.map((value) => value + 12));
        const base = collect(mod.defaultInput).at(-1)!;
        const moved = collect({ image: shifted, threshold }).at(-1)!;
        const ids = (frame: VisualFrame): string[] =>
            frame.entities
                .filter((entity) => entity.state === "sorted")
                .map((entity) => entity.id)
                .sort();
        expect(ids(moved)).toEqual(ids(base));
    });

    it("never examines pixels without a full circle", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            for (const entity of frame.entities) {
                if (entity.state === "sorted") {
                    const row = Number(entity.metadata["row"]);
                    const col = Number(entity.metadata["col"]);
                    expect(row).toBeGreaterThanOrEqual(3);
                    expect(col).toBeGreaterThanOrEqual(3);
                    expect(row).toBeLessThan(image.length - 3);
                    expect(col).toBeLessThan((image[0]?.length ?? 0) - 3);
                }
            }
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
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

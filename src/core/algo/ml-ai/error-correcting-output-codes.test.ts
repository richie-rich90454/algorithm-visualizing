/**
 * error-correcting-output-codes.test.ts - Independent nearest-centroid and
 * Hamming oracle, frame shape, coverage, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./error-correcting-output-codes";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function mean(points: Point[]): Point | null {
    if (points.length === 0) {
        return null;
    }
    const sx = points.reduce((sum, p) => sum + p[0], 0);
    const sy = points.reduce((sum, p) => sum + p[1], 0);
    return [sx / points.length, sy / points.length];
}

function sq(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

/** Independent prediction: nearest group centroid per column. */
function oracleWord(point: Point, classMeans: Point[], codeMatrix: number[][]): number[] {
    const columns = codeMatrix.reduce((max, row) => Math.max(max, row.length), 0);
    const word: number[] = [];
    for (let c = 0; c < columns; c += 1) {
        const plus: Point[] = [];
        const minus: Point[] = [];
        codeMatrix.forEach((row, r) => {
            const center = classMeans[r] ?? [0, 0];
            if ((row[c] ?? 0) > 0) plus.push(center);
            else minus.push(center);
        });
        const p = mean(plus);
        const m = mean(minus);
        if (!p) {
            word.push(-1);
        } else if (!m) {
            word.push(1);
        } else {
            word.push(sq(point, p) <= sq(point, m) ? 1 : -1);
        }
    }
    return word;
}

function oracleHamming(a: number[], b: number[]): number {
    let count = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) count += 1;
    }
    return count;
}

function oracleDecode(word: number[], codeMatrix: number[][]): number {
    const distances = codeMatrix.map((row) => oracleHamming(word, row));
    let best = 0;
    for (let r = 1; r < distances.length; r += 1) {
        if ((distances[r] ?? Infinity) < (distances[best] ?? Infinity)) best = r;
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = new Set<number>();
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Error-Correcting Output Codes", () => {
    it("matches an independent nearest-centroid and Hamming oracle", () => {
        const input = mod.defaultInput as { classMeans: Point[]; codeMatrix: number[][]; testPoints: Point[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const predictions = frames.filter((frame) => frame.meta["phase"] === "predict");
        const distances = frames.filter((frame) => frame.meta["phase"] === "distance");
        expect(predictions).toHaveLength(input.testPoints.length);
        predictions.forEach((frame, index) => {
            const point = input.testPoints[index] ?? [0, 0];
            expect(frame.meta["received"]).toEqual(oracleWord(point, input.classMeans, input.codeMatrix));
        });
        distances.forEach((frame, index) => {
            const word = predictions[index]?.meta["received"] as number[];
            const expected = input.codeMatrix.map((row) => oracleHamming(word, row));
            expect(frame.meta["distances"]).toEqual(expected);
            expect(frame.meta["best"]).toBe(oracleDecode(word, input.codeMatrix));
        });
    });

    it("decodes each class mean to its own class with this code", () => {
        const input = mod.defaultInput as { classMeans: Point[] };
        const frames = [...mod.run({ ...input, testPoints: input.classMeans })];
        const decoded = frames.filter((frame) => frame.meta["phase"] === "decode").map((frame) => frame.meta["decoded"]);
        expect(decoded).toEqual([0, 1, 2, 3]);
    });

    it("requires distinct codewords and terminates cleanly", () => {
        const input = mod.defaultInput as { codeMatrix: number[][] };
        const rows = input.codeMatrix.map((row) => row.join(","));
        expect(new Set(rows).size).toBe(rows.length);
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

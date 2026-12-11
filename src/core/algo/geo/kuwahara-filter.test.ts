/**
 * kuwahara-filter.test.ts – independent reference implementation, constant
 * image, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./kuwahara-filter";
import type { VisualFrame } from "@/types";

function reference(image: number[][], radius: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const out = image.map((row) => row.slice());
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const ranges = [
                [r - radius, r, c - radius, c],
                [r - radius, r, c, c + radius],
                [r, r + radius, c - radius, c],
                [r, r + radius, c, c + radius],
            ];
            let best = Infinity;
            let bestMean = 0;
            for (const [r0, r1, c0, c1] of ranges) {
                const values: number[] = [];
                for (let rr = Math.max(0, r0); rr <= Math.min(rows - 1, r1); rr += 1) {
                    for (let cc = Math.max(0, c0); cc <= Math.min(cols - 1, c1); cc += 1) {
                        values.push(image[rr]?.[cc] ?? 0);
                    }
                }
                const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
                const variance =
                    values.reduce((a, b) => a + (b - mean) * (b - mean), 0) /
                    Math.max(1, values.length);
                if (variance < best) {
                    best = variance;
                    bestMean = mean;
                }
            }
            out[r]![c] = bestMean;
        }
    }
    return out;
}

function finalValues(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const out = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (const entity of last?.entities ?? []) {
        const r = Number(entity.metadata["row"]);
        const c = Number(entity.metadata["col"]);
        out[r]![c] = Number(entity.metadata["value"]);
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
        mod.pseudocode?.length ?? 0,
    );
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("KuwaharaFilter", () => {
    it("matches an independent reference implementation", () => {
        const input = mod.defaultInput as { image: number[][]; radius: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(input.image, input.radius);
        const actual = finalValues(frames);
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(expected[r]?.[c] as number, 6);
            }
        }
    });

    it("reproduces a constant image exactly", () => {
        const image = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 91));
        const frames = [...mod.run({ image, radius: 2 })];
        for (const row of finalValues(frames)) {
            for (const value of row) expect(value).toBeCloseTo(91, 9);
        }
    });

    it("stays inside the input range", () => {
        const input = mod.defaultInput as { image: number[][] };
        const flat = input.image.flat();
        const low = Math.min(...flat);
        const high = Math.max(...flat);
        for (const row of finalValues([...mod.run(mod.defaultInput)])) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(low - 1e-9);
                expect(value).toBeLessThanOrEqual(high + 1e-9);
            }
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalValues(first)).toEqual(finalValues(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

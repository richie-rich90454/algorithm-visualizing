/**
 * non-local-means-denoising.test.ts – independent reference implementation,
 * constant image, range bounds, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./non-local-means-denoising";
import type { VisualFrame } from "@/types";

function reference(
    image: number[][],
    patchRadius: number,
    searchRadius: number,
    h: number,
): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number =>
        image[Math.min(rows - 1, Math.max(0, r))]?.[Math.min(cols - 1, Math.max(0, c))] ?? 0;
    const hSquared = h * h;
    return image.map((row, r) =>
        row.map((_, c) => {
            let weightSum = 0;
            let valueSum = 0;
            for (let qr = Math.max(0, r - searchRadius); qr <= Math.min(rows - 1, r + searchRadius); qr += 1) {
                for (let qc = Math.max(0, c - searchRadius); qc <= Math.min(cols - 1, c + searchRadius); qc += 1) {
                    let distance = 0;
                    let count = 0;
                    for (let dr = -patchRadius; dr <= patchRadius; dr += 1) {
                        for (let dc = -patchRadius; dc <= patchRadius; dc += 1) {
                            const difference = at(r + dr, c + dc) - at(qr + dr, qc + dc);
                            distance += difference * difference;
                            count += 1;
                        }
                    }
                    distance /= Math.max(1, count);
                    const weight = Math.exp(-distance / hSquared);
                    weightSum += weight;
                    valueSum += weight * at(qr, qc);
                }
            }
            return weightSum > 0 ? valueSum / weightSum : at(r, c);
        }),
    );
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

describe("NonLocalMeansDenoising", () => {
    it("matches an independent reference implementation", () => {
        const input = mod.defaultInput as {
            image: number[][];
            patchRadius: number;
            searchRadius: number;
            h: number;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(input.image, input.patchRadius, input.searchRadius, input.h);
        const actual = finalValues(frames);
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(expected[r]?.[c] as number, 5);
            }
        }
    });

    it("reproduces a constant image exactly", () => {
        const image = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 73));
        const frames = [...mod.run({ image, patchRadius: 1, searchRadius: 2, h: 12 })];
        for (const row of finalValues(frames)) {
            for (const value of row) expect(value).toBeCloseTo(73, 6);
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

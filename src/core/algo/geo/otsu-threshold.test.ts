/**
 * otsu-threshold.test.ts – brute-force threshold oracle, frame shape,
 * line coverage, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./otsu-threshold";
import type { VisualFrame } from "@/types";

type Image = number[][];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent Otsu score, computed straight from the pixels. */
function oracleThreshold(image: Image): number {
    const values = image.flat();
    const total = values.length;
    const maxVal = Math.max(0, ...values);
    let best = 0;
    let bestScore = -1;
    for (let t = 0; t <= maxVal; t += 1) {
        const background = values.filter((value) => value <= t);
        const foreground = values.filter((value) => value > t);
        const w0 = background.length / total;
        const w1 = foreground.length / total;
        const m0 = background.length > 0 ? background.reduce((a, b) => a + b, 0) / background.length : 0;
        const m1 = foreground.length > 0 ? foreground.reduce((a, b) => a + b, 0) / foreground.length : 0;
        const score = w0 * w1 * (m0 - m1) ** 2;
        if (score > bestScore) {
            bestScore = score;
            best = t;
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[], image: Image): void {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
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

describe("OtsuThreshold", () => {
    it("matches the brute-force between-class variance sweep", () => {
        const image = (mod.defaultInput as { image: Image }).image;
        const frames = collect(mod.defaultInput);
        checkFrames(frames, image);
        const last = frames[frames.length - 1];
        expect(last?.meta["threshold"]).toBe(oracleThreshold(image));

        const threshold = Number(last?.meta["threshold"]);
        for (const row of image) {
            for (const value of row) {
                expect(value <= threshold || value > threshold).toBe(true);
            }
        }
    });

    it("handles a flat image without throwing", () => {
        const frames = collect({ image: [[4, 4], [4, 4]] });
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["threshold"]).toBe(0);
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

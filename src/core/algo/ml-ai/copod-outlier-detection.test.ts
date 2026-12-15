/** copod-outlier-detection.test.ts - Independent copula oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./copod-outlier-detection";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
}

/** Independent COPOD implementation using direct counting and Fisher skewness. */
function oracle(input: Input): { score: number[]; ranked: number[] } {
    const n = input.data.length;
    const d = input.data[0]?.length ?? 0;
    const columns = Array.from({ length: d }, (_unused, col) => input.data.map((row) => row[col] ?? 0));
    const skew = columns.map((column) => {
        const mean = column.reduce((sum, v) => sum + v, 0) / n;
        const m2 = column.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n;
        const m3 = column.reduce((sum, v) => sum + (v - mean) ** 3, 0) / n;
        return m2 === 0 ? 0 : m3 / m2 ** 1.5;
    });
    const cdf = input.data.map((row) =>
        row.map((value, col) => (columns[col]!.filter((entry) => entry <= value).length - 0.5) / n),
    );
    const score = input.data.map((_row, i) => {
        let left = 0;
        let right = 0;
        let guided = 0;
        for (let j = 0; j < d; j += 1) {
            const u = cdf[i]![j]!;
            left -= Math.log(u);
            right -= Math.log(1 - u);
            guided -= Math.log(skew[j]! > 0 ? 1 - u : u);
        }
        return Math.max(left, right, guided);
    });
    return {
        score,
        ranked: score.map((value, index) => ({ value, index }))
            .sort((a, b) => b.value - a.value || a.index - b.index)
            .map((entry) => entry.index),
    };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.every((e) => typeof e.metadata["row"] === "number" && typeof e.metadata["col"] === "number")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("CopodOutlierDetection", () => {
    it("matches an independent copula oracle", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { data: [[0, 0], [0, 1], [1, 0], [1, 1], [10, 10]] },
            { data: [[5, 5, 5], [5, 4, 6], [4, 5, 5], [20, 5, 5]] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.data.length, input.data[0]!.length);
            const expected = oracle(input);
            const finalMeta = frames[frames.length - 1]!.meta;
            const scores = finalMeta["scores"] as number[];
            expect(scores.length).toBe(expected.score.length);
            expected.score.forEach((value, index) => expect(scores[index]!).toBeCloseTo(value, 5));
            expect(finalMeta["ranked"]).toEqual(expected.ranked);
        }
    });

    it("always scores as the maximum of the three aggregations", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (typeof frame.meta["left"] === "number" && typeof frame.meta["score"] === "number") {
                const value = Math.max(
                    frame.meta["left"] as number,
                    frame.meta["right"] as number,
                    frame.meta["skewScore"] as number,
                );
                expect(frame.meta["score"] as number).toBeCloseTo(value, 9);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["scores"] ?? frame.meta["point"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["scores"] ?? frame.meta["point"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

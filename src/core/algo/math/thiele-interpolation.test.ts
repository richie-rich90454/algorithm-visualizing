/**
 * thiele-interpolation.test.ts - Node interpolation oracle, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./thiele-interpolation";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent evaluation of the continued fraction b0 + (x-x0)/(b1 + ...). */
function continuedFraction(xs: number[], b: number[], x: number): number {
    let value = b[b.length - 1] ?? 0;
    for (let k = b.length - 2; k >= 0; k -= 1) value = (b[k] ?? 0) + (x - (xs[k] ?? 0)) / value;
    return value;
}

describe("ThieleInterpolation", () => {
    it("reproduces every input point", () => {
        const samples = [
            { xs: [0, 1, 4, 9], ys: [0, 1, 2, 3], target: 2 },
            { xs: [-2, 0, 3, 5, 7], ys: [4, 1, 9, 25, 49], target: 1 },
            { xs: [1, 2, 4], ys: [2, 0.5, 0.25], target: 3 },
        ];
        for (const sample of samples) {
            const frames = collect(mod.run(sample));
            const meta = frames.at(-1)?.meta ?? {};
            const b = meta["b"] as number[];
            sample.xs.forEach((x, i) => {
                expect(continuedFraction(sample.xs, b, x)).toBeCloseTo(sample.ys[i] ?? 0, 6);
            });
        }
    });

    it("interpolates a two-point line exactly at the target", () => {
        const frames = collect(mod.run({ xs: [0, 1], ys: [1, 2], target: 2 }));
        expect(Number(frames.at(-1)?.meta["value"])).toBeCloseTo(3, 8);
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

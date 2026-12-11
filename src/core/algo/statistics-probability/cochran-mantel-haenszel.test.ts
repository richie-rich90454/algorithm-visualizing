/** cochran-mantel-haenszel.test.ts - Independent statistic, null property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./cochran-mantel-haenszel";
import type { VisualFrame } from "@/types";

function reference(strata: number[][]): { oddsRatio: number; chiSquare: number } {
    let aExpSum = 0;
    let varSum = 0;
    let orNum = 0;
    let orDen = 0;
    for (const [a, b, c, d] of strata) {
        const n = a! + b! + c! + d!;
        aExpSum += a! - ((a! + b!) * (a! + c!)) / n;
        varSum += ((a! + b!) * (a! + c!) * (b! + d!) * (c! + d!)) / (n * n * (n - 1));
        orNum += (a! * d!) / n;
        orDen += (b! * c!) / n;
    }
    return {
        oddsRatio: orDen !== 0 ? orNum / orDen : 0,
        chiSquare: varSum > 0 ? Math.max(0, Math.abs(aExpSum) - 0.5) ** 2 / varSum : 0,
    };
}

function checkFrames(frames: VisualFrame[], strata: number): void {
    expect(frames.length).toBe(strata * 5 + 3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(strata * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Cochran-Mantel-Haenszel Test", () => {
    it("matches an independent pooled computation", () => {
        const cases = [
            [
                [10, 20, 30, 40],
                [5, 15, 10, 30],
                [8, 12, 4, 16],
            ],
            [
                [12, 8, 6, 14],
                [3, 9, 7, 11],
            ],
            [[18, 7, 9, 16]],
        ];
        for (const strata of cases) {
            const frames = [...mod.run({ strata })];
            checkFrames(frames, strata.length);
            const meta = frames[frames.length - 1]!.meta;
            const expected = reference(strata);
            expect(Number(meta["oddsRatio"])).toBeCloseTo(expected.oddsRatio, 10);
            expect(Number(meta["chiSquare"])).toBeCloseTo(expected.chiSquare, 10);
        }
    });

    it("reports no association when every stratum has equal cross products", () => {
        const strata = [
            [4, 8, 6, 12],
            [5, 10, 3, 6],
        ];
        const frames = [...mod.run({ strata })];
        const meta = frames[frames.length - 1]!.meta;
        expect(Number(meta["oddsRatio"])).toBeCloseTo(1, 12);
        expect(Number(meta["chiSquare"])).toBeCloseTo(0, 12);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(18);
        expect(generator.next().done).toBe(true);
    });
});

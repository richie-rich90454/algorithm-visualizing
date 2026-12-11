/**
 * stereo-matching-dp.test.ts - Exhaustive disparity enumeration cross-check,
 * frame shape, full pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./stereo-matching-dp";

interface Model {
    left: number[];
    right: number[];
    maxDisparity: number;
    smoothness: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every legal disparity assignment. */
function brute(model: Model): number {
    const { left, right, maxDisparity, smoothness } = model;
    const n = left.length;
    if (n === 0) {
        return 0;
    }
    const assignment = new Array<number>(n).fill(0);
    let best = Infinity;
    const rec = (x: number): void => {
        if (x === n) {
            let cost = 0;
            for (let i = 0; i < n; i += 1) {
                const d = assignment[i] ?? 0;
                const y = i - d;
                if (y < 0 || y >= right.length) {
                    return;
                }
                cost += Math.abs((left[i] ?? 0) - (right[y] ?? 0));
                if (i > 0) {
                    cost += smoothness * Math.abs(d - (assignment[i - 1] ?? 0));
                }
            }
            best = Math.min(best, cost);
            return;
        }
        for (let d = 0; d <= maxDisparity; d += 1) {
            if (x - d < 0 || x - d >= right.length) {
                continue;
            }
            assignment[x] = d;
            rec(x + 1);
        }
    };
    rec(0);
    return Number.isFinite(best) ? best : -1;
}

function answer(model: Model): number {
    const frames = collect(model);
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("StereoMatchingDp", () => {
    const cases: Model[] = [
        mod.defaultInput as Model,
        { left: [10, 20, 30], right: [10, 20, 30], maxDisparity: 2, smoothness: 5 },
        { left: [10, 20, 30], right: [0, 10, 20, 30], maxDisparity: 2, smoothness: 1 },
        { left: [10, 20, 30], right: [10, 20], maxDisparity: 2, smoothness: 0 },
        { left: [], right: [1, 2], maxDisparity: 2, smoothness: 1 },
        { left: [10], right: [], maxDisparity: 2, smoothness: 1 },
        { left: [5, 5, 5, 5], right: [5, 5, 5, 5], maxDisparity: 3, smoothness: 10 },
        { left: [5, 9, 5, 9], right: [5, 9, 5, 9], maxDisparity: 1, smoothness: 100 },
    ];

    it("matches exhaustive disparity enumeration", () => {
        for (const model of cases) {
            expect(answer(model)).toBe(brute(model));
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});

/**
 * deegan-packel-index.test.ts - Independent enumeration, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./deegan-packel-index";
import type { VisualFrame } from "@/types";

interface Input {
    weights: number[];
    quota: number;
}

/** Independent recursive enumeration of minimal winning coalitions. */
function reference(input: Input): { count: number; indices: number[] } {
    const n = input.weights.length;
    const coalitions: number[][] = [];
    const visit = (start: number, chosen: number[]): void => {
        if (chosen.length > 0) {
            const total = chosen.reduce((sum, i) => sum + (input.weights[i] ?? 0), 0);
            if (total >= input.quota) {
                const minimal = chosen.every(
                    (i) => total - (input.weights[i] ?? 0) < input.quota,
                );
                if (minimal) {
                    coalitions.push([...chosen]);
                }
            }
        }
        for (let i = start; i < n; i += 1) {
            chosen.push(i);
            visit(i + 1, chosen);
            chosen.pop();
        }
    };
    visit(0, []);
    const raw = new Array<number>(n).fill(0);
    for (const coalition of coalitions) {
        for (const i of coalition) {
            raw[i] = (raw[i] ?? 0) + 1 / coalition.length;
        }
    }
    return {
        count: coalitions.length,
        indices: coalitions.length === 0 ? raw : raw.map((value) => value / coalitions.length),
    };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(3 * n);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(n);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function checkLineCoverage(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Deegan-Packel index", () => {
    it("matches an independent enumeration on several weighted games", () => {
        const cases: Input[] = [
            { weights: [2, 1, 1, 1], quota: 3 },
            { weights: [3, 2, 1, 1], quota: 4 },
            { weights: [1, 1, 1], quota: 2 },
            { weights: [5, 3, 2], quota: 6 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.weights.length);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(input);
            expect(Number(final?.["mwcCount"])).toBe(expected.count);
            const indices = final?.["indices"] as number[];
            indices.forEach((value, i) => {
                expect(value).toBeCloseTo(expected.indices[i] ?? 0, 10);
            });
            const sum = indices.reduce((total, value) => total + value, 0);
            expect(sum).toBeCloseTo(1, 10);
        }
    });

    it("reports zero indices when the quota cannot be reached", () => {
        const frames = [...mod.run({ weights: [1, 1, 1], quota: 4 })];
        checkFrames(frames, 3);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["mwcCount"])).toBe(0);
        expect(final?.["indices"]).toEqual([0, 0, 0]);
    });

    it("references every pseudocode line on the default input", () => {
        checkLineCoverage([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

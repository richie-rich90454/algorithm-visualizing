/**
 * count-paths-with-k-turns.test.ts - Brute-force path enumeration, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./count-paths-with-k-turns";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every monotone path and count its turns. */
function brute(rows: number, cols: number, turns: number): number {
    let count = 0;
    const walk = (r: number, c: number, dir: "R" | "D" | null, t: number): void => {
        if (r === rows - 1 && c === cols - 1) {
            if (t === turns) count += 1;
            return;
        }
        if (r + 1 < rows) walk(r + 1, c, "D", dir === "R" ? t + 1 : t);
        if (c + 1 < cols) walk(r, c + 1, "R", dir === "D" ? t + 1 : t);
    };
    walk(0, 0, null, 0);
    return count;
}

function finalAnswer(rows: number, cols: number, turns: number): number {
    const frames = collect({ rows, cols, turns });
    return Number(frames[frames.length - 1]?.meta["answer"]);
}

describe("CountPathsWithKTurns", () => {
    it("matches brute-force path enumeration", () => {
        const cases: Array<[number, number, number]> = [
            [3, 3, 0],
            [3, 3, 1],
            [3, 3, 2],
            [3, 3, 3],
            [2, 3, 1],
            [4, 4, 2],
            [1, 3, 0],
            [1, 3, 1],
            [3, 1, 0],
            [1, 1, 0],
            [1, 1, 1],
            [2, 2, 0],
            [2, 2, 1],
        ];
        for (const [rows, cols, turns] of cases) {
            expect(finalAnswer(rows, cols, turns)).toBe(brute(rows, cols, turns));
        }
    });

    it("emits well-formed grid frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic across repeated runs", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});

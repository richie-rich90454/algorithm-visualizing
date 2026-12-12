/**
 * shadow-mapping.test.ts – Direct per-occluder projection oracle, frame shape,
 * line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./shadow-mapping";

interface Occluder {
    row: number;
    col: number;
    height: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Brute force: mark every texel an occluder ray actually hits. */
function oracle(
    occluders: Occluder[],
    rows: number,
    cols: number,
    [sx, sy]: [number, number],
): number[][] {
    const shadow = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (const o of occluders) {
        if (!(1 - o.height < 1)) continue;
        const row = Math.round(o.row + sy * o.height);
        const col = Math.round(o.col + sx * o.height);
        if (row >= 0 && row < rows && col >= 0 && col < cols) shadow[row]![col] = 1;
    }
    return shadow;
}

describe("ShadowMapping", () => {
    it("matches the direct projection oracle", () => {
        const cases: Array<{ occluders: Occluder[]; width: number; height: number; shift: [number, number] }> = [
            {
                occluders: [
                    { row: 1, col: 5, height: 0.8 },
                    { row: 2, col: 2, height: 0.5 },
                    { row: 4, col: 6, height: 1 },
                    { row: 3, col: 3, height: 0.3 },
                ],
                width: 8,
                height: 6,
                shift: [0.4, 0.4],
            },
            {
                occluders: [
                    { row: 0, col: 0, height: 1 },
                    { row: 5, col: 5, height: 0.9 },
                    { row: 5, col: 5, height: 0.2 },
                ],
                width: 6,
                height: 6,
                shift: [0.9, 0.9],
            },
            {
                occluders: [{ row: 2, col: 2, height: 0.1 }],
                width: 5,
                height: 5,
                shift: [2, 2],
            },
        ];
        for (const { occluders, width, height, shift } of cases) {
            const frames = collect({ occluders, width, height, lightShift: shift });
            const last = frames[frames.length - 1]!;
            expect(last.meta["shadow"]).toEqual(oracle(occluders, height, width, shift));
        }
    });

    it("counts exactly the shadowed texels", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const shadow = last.meta["shadow"] as number[][];
        const count = shadow.reduce((sum, line) => sum + line.reduce((a, b) => a + b, 0), 0);
        expect(last.meta["shadowed"]).toBe(count);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(8 * 6);
            expect(frame.edges).toHaveLength(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(["O", "S", "L"]).toContain(entity.label);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});

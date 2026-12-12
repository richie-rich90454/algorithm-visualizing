import { describe, expect, it } from "vitest";
import mod from "./frangi-vesselness-filter";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalMap(input: unknown): number[][] {
    const frames = collect(input);
    const final = frames[frames.length - 1];
    const map: number[][] = [];
    for (const entity of final?.entities ?? []) {
        const row = Number(entity.metadata.row);
        const col = Number(entity.metadata.col);
        map[row] ??= [];
        map[row][col] = Number(entity.value);
    }
    return map;
}

describe("FrangiVesselnessFilter", () => {
    it("scores a bright ridge above a flat background", () => {
        const flat = Array.from({ length: 8 }, () => new Array<number>(8).fill(100));
        const flatMap = finalMap({ image: flat, sigmas: [1] });
        expect(flatMap.flat().every((value) => value === 0)).toBe(true);

        const ridge = Array.from({ length: 8 }, (_, row) =>
            Array.from({ length: 8 }, (_, col) => (Math.abs(row - 4) <= 1 ? 220 : 20 + ((row + col) % 5))),
        );
        const ridgeMap = finalMap({ image: ridge, sigmas: [1, 1.6] });
        expect(ridgeMap.flat().every((value) => value >= 0 && value <= 1)).toBe(true);
        expect(ridgeMap[4]?.[4] ?? 0).toBeGreaterThan(0.1);
        expect(ridgeMap[0]?.[0] ?? 0).toBeLessThan(ridgeMap[4]?.[4] ?? 0);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(100);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line), `missing frame for pseudocode line ${line}`).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => [frame.stepNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.description]),
        );
    });
});

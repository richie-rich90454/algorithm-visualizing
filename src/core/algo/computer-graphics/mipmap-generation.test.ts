/**
 * mipmap-generation.test.ts – Independent box-filter oracle, pyramid tree
 * structure, frame shape, line coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./mipmap-generation";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent box filter: average each 2×2 block of the level below. */
function oracle(texture: number[][]): number[][][] {
    const levels: number[][][] = [texture.map((line) => line.map(Number))];
    for (;;) {
        const current = levels[levels.length - 1]!;
        const height = current.length;
        const width = current[0]?.length ?? 0;
        if (height <= 1 && width <= 1) break;
        const nh = Math.max(1, Math.floor(height / 2));
        const nw = Math.max(1, Math.floor(width / 2));
        const next: number[][] = [];
        for (let row = 0; row < nh; row += 1) {
            const line: number[] = [];
            for (let col = 0; col < nw; col += 1) {
                let sum = 0;
                let count = 0;
                const r0 = Math.floor((row * height) / nh);
                const r1 = Math.floor(((row + 1) * height) / nh);
                const c0 = Math.floor((col * width) / nw);
                const c1 = Math.floor(((col + 1) * width) / nw);
                for (let r = r0; r < r1; r += 1) {
                    for (let c = c0; c < c1; c += 1) {
                        sum += current[r]![c]!;
                        count += 1;
                    }
                }
                line.push(sum / count);
            }
            next.push(line);
        }
        levels.push(next);
    }
    return levels;
}

describe("MipmapGeneration", () => {
    it("matches the box-filter oracle for power-of-two and odd textures", () => {
        const textures: number[][][] = [
            [
                [0, 2, 4, 6],
                [2, 4, 6, 8],
                [4, 6, 8, 10],
                [6, 8, 10, 12],
            ],
            [
                [1, 2, 3, 4, 5, 6, 7, 8],
                [8, 7, 6, 5, 4, 3, 2, 1],
                [1, 3, 5, 7, 9, 11, 13, 15],
                [2, 4, 6, 8, 10, 12, 14, 16],
                [5, 5, 5, 5, 5, 5, 5, 5],
                [9, 8, 7, 6, 5, 4, 3, 2],
                [0, 1, 0, 1, 0, 1, 0, 1],
                [1, 0, 1, 0, 1, 0, 1, 0],
            ],
            [
                [1, 2, 3],
                [4, 5, 6],
                [7, 8, 9],
            ],
        ];
        for (const texture of textures) {
            const frames = collect({ texture });
            const last = frames[frames.length - 1]!;
            const pyramid = last.meta["pyramid"] as number[][][];
            const expected = oracle(texture);
            expect(pyramid).toHaveLength(expected.length);
            expected.forEach((level, index) => {
                const actual = pyramid[index]!;
                expect(actual).toHaveLength(level.length);
                level.forEach((line, row) => {
                    line.forEach((value, col) => {
                        expect(actual[row]![col]).toBeCloseTo(value, 5);
                    });
                });
            });
        }
    });

    it("forms a well-formed tree: unique ids, one root, valid parents", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const ids = new Set(last.entities.map((entity) => entity.id));
        expect(ids.size).toBe(last.entities.length);
        const roots = last.entities.filter((entity) => entity.metadata["parentId"] === "root");
        expect(roots).toHaveLength(1);
        for (const entity of last.entities) {
            if (entity.metadata["parentId"] === "root") continue;
            expect(ids.has(entity.metadata["parentId"] as string)).toBe(true);
        }
        for (const edge of last.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(["level", "row", "col", "parentId"]).toEqual(
                    expect.arrayContaining(Object.keys(entity.metadata)),
                );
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

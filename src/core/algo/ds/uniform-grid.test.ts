/**
 * uniform-grid.test.ts – Oracle check, frame shape, termination, determinism.
 *
 * The oracle ignores the grid entirely and compares every point against the
 * query with the plain squared-distance formula, so an indexing bug cannot
 * hide behind the bucket bookkeeping.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./uniform-grid";

interface GridQuery {
    x: number;
    y: number;
    r: number;
}

const points: number[][] = [
    [0, 0],
    [0.5, 0.5],
    [2, 2],
    [4, 1],
    [7, 7],
    [7.5, 7.5],
    [1, 6],
    [9, 3],
];

const queries: GridQuery[] = [
    { x: 1, y: 1, r: 2 },
    { x: 7, y: 7, r: 1 },
    { x: 5, y: 4, r: 0.5 },
];

const cellSize = 2;

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function bruteForce(query: GridQuery): number[] {
    return points
        .map((point, index) => ({ point, index }))
        .filter(({ point }) => {
            const dx = point[0] - query.x;
            const dy = point[1] - query.y;
            return dx * dx + dy * dy <= query.r * query.r;
        })
        .map(({ index }) => index)
        .sort((a, b) => a - b);
}

describe("Uniform Grid", () => {
    it("reports exactly the brute-force matches for every query", () => {
        const frames = drain({ points, queries, cellSize });
        const answers = frames.filter((frame) => frame.meta.matches !== undefined);
        expect(answers.length).toBe(queries.length);
        queries.forEach((query, index) => {
            expect(answers[index].meta.query).toBe(`${query.x},${query.y},${query.r}`);
            expect(answers[index].meta.matches).toBe(bruteForce(query).join(","));
        });
    });

    it("scans only cells that can hold a point within the radius", () => {
        const frames = drain({ points, queries, cellSize });
        const answers = frames.filter((frame) => frame.meta.matches !== undefined);
        queries.forEach((query, index) => {
            const minCX = Math.floor((query.x - query.r) / cellSize);
            const maxCX = Math.floor((query.x + query.r) / cellSize);
            const minCY = Math.floor((query.y - query.r) / cellSize);
            const maxCY = Math.floor((query.y + query.r) / cellSize);
            const expectedProbes = (maxCX - minCX + 1) * (maxCY - minCY + 1);
            expect(answers[index].meta.probe).toBe(expectedProbes);
            const possible = points.filter(([x, y]) => {
                const cx = Math.floor(x / cellSize);
                const cy = Math.floor(y / cellSize);
                return cx >= minCX && cx <= maxCX && cy >= minCY && cy <= maxCY;
            }).length;
            expect(answers[index].meta.scanned).toBe(possible);
        });
    });

    it("places each point in exactly one bucket", () => {
        const frames = drain({ points, queries, cellSize });
        const inserted = frames.filter((frame) => frame.meta.point !== undefined);
        expect(inserted.length).toBe(points.length);
        const lastInsert = inserted[inserted.length - 1];
        const total = lastInsert.entities.reduce((sum, entity) => sum + (entity.metadata.count as number), 0);
        expect(total).toBe(points.length);
        const keys = lastInsert.entities.map((entity) => `${entity.metadata.col},${entity.metadata.row}`);
        expect(new Set(keys).size).toBe(keys.length);
    });

    it("emits well-formed frames", () => {
        const frames = drain(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic", () => {
        expect(drain(mod.defaultInput)).toEqual(drain(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

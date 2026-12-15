/**
 * sphere-of-influence-graph.test.ts - Independent radius-and-overlap oracle,
 * plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sphere-of-influence-graph";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle(points: Point[]): string[] {
    const radii = points.map((point, index) =>
        Math.min(...points.filter((_, other) => other !== index).map((other) => Math.hypot(point[0] - other[0], point[1] - other[1]))),
    );
    const edges: string[] = [];
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const d = Math.hypot(points[i]![0] - points[j]![0], points[i]![1] - points[j]![1]);
            if (d < (radii[i] as number) + (radii[j] as number)) edges.push(`${i}-${j}`);
        }
    }
    return edges.sort();
}

describe("Sphere of Influence Graph", () => {
    it("matches an independent overlap oracle", () => {
        const cases: Point[][] = [
            [
                [0, 0],
                [2, 0],
                [10, 0],
                [12, 0],
                [5, 5],
            ],
            [
                [0, 0],
                [1, 0],
                [0, 1],
                [1, 1],
            ],
            [
                [0, 0],
                [3, 4],
                [6, 0],
            ],
        ];
        for (const points of cases) {
            const last = frames({ points }).at(-1);
            expect([...((last?.meta.edges as string[]) ?? [])].sort()).toEqual(oracle(points));
        }
    });

    it("emits well-formed frames whose edges reference present nodes", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

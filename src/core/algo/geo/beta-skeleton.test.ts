/**
 * beta-skeleton.test.ts - The beta = 1 case is checked against an independent
 * Gabriel oracle and beta = 2 against an independent relative-neighborhood
 * oracle, plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./beta-skeleton";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function finalEdges(input: unknown): Set<string> {
    const last = frames(input).at(-1);
    return new Set((last?.meta.edges as string[]) ?? []);
}

function gabrielOracle(points: Point[]): Set<string> {
    const kept = new Set<string>();
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const [ax, ay] = points[i] as Point;
            const [bx, by] = points[j] as Point;
            const mx = (ax + bx) / 2;
            const my = (ay + by) / 2;
            const r2 = ((ax - bx) ** 2 + (ay - by) ** 2) / 4;
            let blocked = false;
            for (let k = 0; k < points.length; k += 1) {
                if (k === i || k === j) continue;
                const [x, y] = points[k] as Point;
                if ((x - mx) ** 2 + (y - my) ** 2 < r2 - 1e-9) blocked = true;
            }
            if (!blocked) kept.add(`${i}-${j}`);
        }
    }
    return kept;
}

function rngOracle(points: Point[]): Set<string> {
    const kept = new Set<string>();
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const [ax, ay] = points[i] as Point;
            const [bx, by] = points[j] as Point;
            const d2 = (ax - bx) ** 2 + (ay - by) ** 2;
            let blocked = false;
            for (let k = 0; k < points.length; k += 1) {
                if (k === i || k === j) continue;
                const [x, y] = points[k] as Point;
                if ((x - ax) ** 2 + (y - ay) ** 2 < d2 - 1e-9 && (x - bx) ** 2 + (y - by) ** 2 < d2 - 1e-9) {
                    blocked = true;
                }
            }
            if (!blocked) kept.add(`${i}-${j}`);
        }
    }
    return kept;
}

describe("Beta Skeleton", () => {
    it("agrees with Gabriel at beta = 1 and RNG at beta = 2", () => {
        const points = (mod.defaultInput as { points: Point[] }).points;
        const gabriel = [...finalEdges({ points, beta: 1 })].sort();
        const expectedGabriel = [...gabrielOracle(points)].sort();
        expect(gabriel).toEqual(expectedGabriel);
        const rng = [...finalEdges({ points, beta: 2 })].sort();
        const expectedRng = [...rngOracle(points)].sort();
        expect(rng).toEqual(expectedRng);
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

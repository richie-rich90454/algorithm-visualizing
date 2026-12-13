/**
 * archetypal-analysis.test.ts - Independent residual oracle, simplex invariants, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./archetypal-analysis";
import type { VisualFrame } from "@/types";

interface Input {
    points: Array<[number, number]>;
    archetypes: number;
    iterations: number;
}

function reconstruct(points: Input["points"], archetypes: number[][], weights: number[][]): number {
    let total = 0;
    points.forEach((point, i) => {
        let x = 0;
        let y = 0;
        (weights[i] ?? []).forEach((w, j) => {
            x += w * (archetypes[j]?.[0] ?? 0);
            y += w * (archetypes[j]?.[1] ?? 0);
        });
        total += (point[0] - x) ** 2 + (point[1] - y) ** 2;
    });
    return total;
}

function checkSimplex(rows: number[][], label: string): void {
    for (const row of rows) {
        expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
        for (const weight of row) {
            expect(weight).toBeGreaterThanOrEqual(-1e-12);
        }
        expect(label.length).toBeGreaterThan(0);
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Archetypal Analysis", () => {
    it("recomputes the final residual from the stored weights", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const archetypes = final?.["archetypes"] as number[][];
        const assignments = final?.["assignments"] as number[][];
        checkSimplex(assignments, "assignments");
        expect(Number(final?.["rss"])).toBeCloseTo(reconstruct(input.points, archetypes, assignments), 8);
        const initial = Number(frames[0]?.meta["rss"]);
        expect(Number(final?.["rss"])).toBeLessThanOrEqual(initial + 1e-9);
    });

    it("keeps every archetype inside the convex hull of the data", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const moves = frames.filter((frame) => Array.isArray(frame.meta["archetypeWeights"]));
        expect(moves.length).toBeGreaterThan(0);
        for (const frame of moves) {
            const rows = frame.meta["archetypeWeights"] as number[][];
            checkSimplex(rows, "archetype weights");
            const archetypes = frame.meta["archetypes"] as number[][];
            rows.forEach((row, j) => {
                const x = row.reduce((acc, w, i) => acc + w * (input.points[i]?.[0] ?? 0), 0);
                const y = row.reduce((acc, w, i) => acc + w * (input.points[i]?.[1] ?? 0), 0);
                expect(archetypes[j]?.[0]).toBeCloseTo(x, 10);
                expect(archetypes[j]?.[1]).toBeCloseTo(y, 10);
            });
        }
    });

    it("references every pseudocode line and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const used = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

/**
 * stewart-theorem.test.ts - Independent coordinate oracle over several
 * cevian positions plus frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stewart-theorem";

type Point = [number, number];

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

describe("Stewart Theorem", () => {
    it("holds the identity for several cevian positions", () => {
        const input = mod.defaultInput as { triangle: Point[] };
        const [a, b, c] = input.triangle as [Point, Point, Point];
        for (const t of [0.1, 0.25, 0.5, 0.8]) {
            const d: Point = [b[0] + t * (c[0] - b[0]), b[1] + t * (c[1] - b[1])];
            const sideA = distance(b, c);
            const sideB = distance(c, a);
            const sideC = distance(a, b);
            const m = distance(b, d);
            const n = distance(d, c);
            const cevian = distance(a, d);
            expect(m + n).toBeCloseTo(sideA, 9);
            expect(sideB ** 2 * m + sideC ** 2 * n).toBeCloseTo(
                sideA * (cevian ** 2 + m * n),
                9,
            );
            const last = frames({ triangle: input.triangle, t }).at(-1);
            expect(last?.meta.equal).toBe(true);
            expect(last?.meta.left as number).toBeCloseTo(
                sideB ** 2 * m + sideC ** 2 * n,
                6,
            );
            expect(last?.meta.right as number).toBeCloseTo(
                sideA * (cevian ** 2 + m * n),
                6,
            );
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

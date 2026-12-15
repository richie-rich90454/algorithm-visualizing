/**
 * de-gua-theorem.test.ts - Heron's-formula oracle, exact unit case, frame
 * shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./de-gua-theorem";

type Vec3 = [number, number, number];
const dist = (u: Vec3, v: Vec3): number =>
    Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle for the slanted face: Heron from the three side lengths. */
function heron(a: number, b: number, c: number): number {
    const A: Vec3 = [a, 0, 0];
    const B: Vec3 = [0, b, 0];
    const C: Vec3 = [0, 0, c];
    const x = dist(A, B);
    const y = dist(B, C);
    const z = dist(C, A);
    const s = (x + y + z) / 2;
    return Math.sqrt(Math.max(0, s * (s - x) * (s - y) * (s - z)));
}

describe("de Gua's Theorem", () => {
    it("matches Heron's formula for the slanted face", () => {
        const cases: Array<[number, number, number]> = [
            [3, 4, 5],
            [1, 1, 1],
            [2, 7, 4],
            [5, 5, 2],
            [0.5, 1.5, 3],
        ];
        for (const [a, b, c] of cases) {
            const last = collect({ a, b, c }).at(-1);
            expect(last?.meta["answer"] as number).toBeCloseTo(heron(a, b, c), 10);
            expect(last?.meta["identity"] as number).toBeCloseTo(heron(a, b, c) ** 2, 10);
        }
    });

    it("gives 3/4 on both sides for the unit tetrahedron", () => {
        const frames = collect({ a: 1, b: 1, c: 1 });
        const comparison = frames.find((frame) => frame.codeLineNumber === 6);
        expect(comparison?.meta["lhs"] as number).toBeCloseTo(0.75, 12);
        expect(comparison?.meta["rhs"] as number).toBeCloseTo(0.75, 12);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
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
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

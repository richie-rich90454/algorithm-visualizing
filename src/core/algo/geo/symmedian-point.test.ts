/**
 * symmedian-point.test.ts - Independent line-intersection oracle, ratio
 * checks, a squared-distance minimization check, frame shape, pseudocode
 * coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./symmedian-point";

type Point2 = [number, number];

const add = (u: Point2, v: Point2): Point2 => [u[0] + v[0], u[1] + v[1]];
const sub = (u: Point2, v: Point2): Point2 => [u[0] - v[0], u[1] - v[1]];
const scale = (u: Point2, s: number): Point2 => [u[0] * s, u[1] * s];
const dot = (u: Point2, v: Point2): number => u[0] * v[0] + u[1] * v[1];
const norm = (u: Point2): number => Math.sqrt(dot(u, u));

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function intersect(p1: Point2, p2: Point2, p3: Point2, p4: Point2): Point2 | null {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const denom = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(denom) < 1e-12) return null;
    const t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / denom;
    return add(p1, scale(d1, t));
}

function distanceToLine(point: Point2, from: Point2, to: Point2): number {
    const direction = sub(to, from);
    const length = norm(direction);
    return Math.abs(direction[0] * (point[1] - from[1]) - direction[1] * (point[0] - from[0])) / length;
}

describe("Symmedian Point", () => {
    const triangle: [Point2, Point2, Point2] = [
        [120, 340],
        [560, 340],
        [320, 90],
    ];

    it("matches the intersection of two symmedian lines", () => {
        const [A, B, C] = triangle;
        const a = norm(sub(B, C));
        const b = norm(sub(C, A));
        const c = norm(sub(A, B));
        const D = scale(add(scale(B, b * b), scale(C, c * c)), 1 / (b * b + c * c));
        const E = scale(add(scale(C, c * c), scale(A, a * a)), 1 / (a * a + c * c));
        const expected = intersect(A, D, B, E);
        const answer = collect().at(-1)?.meta["answer"] as Point2;
        expect(expected).not.toBeNull();
        expect(answer[0]).toBeCloseTo(expected?.[0] ?? 0, 9);
        expect(answer[1]).toBeCloseTo(expected?.[1] ?? 0, 9);
    });

    it("places each foot with the symmedian ratio", () => {
        const [A, B, C] = triangle;
        const a = norm(sub(B, C));
        const b = norm(sub(C, A));
        const c = norm(sub(A, B));
        const frames = collect();
        const byLine = (line: number): VisualFrame | undefined =>
            frames.find((frame) => frame.codeLineNumber === line);
        const D = byLine(4)?.meta["D"] as Point2;
        const E = byLine(5)?.meta["E"] as Point2;
        const F = byLine(6)?.meta["F"] as Point2;
        expect(norm(sub(D, B)) / norm(sub(D, C))).toBeCloseTo((c * c) / (b * b), 9);
        expect(norm(sub(E, C)) / norm(sub(E, A))).toBeCloseTo((a * a) / (c * c), 9);
        expect(norm(sub(F, A)) / norm(sub(F, B))).toBeCloseTo((b * b) / (a * a), 9);
    });

    it("K minimizes the squared distance sum over the triangle", () => {
        const [A, B, C] = triangle;
        const answer = collect().at(-1)?.meta["answer"] as Point2;
        const value = (p: Point2): number => {
            const d1 = distanceToLine(p, A, B);
            const d2 = distanceToLine(p, B, C);
            const d3 = distanceToLine(p, C, A);
            return d1 * d1 + d2 * d2 + d3 * d3;
        };
        const best = value(answer);
        const steps = 16;
        for (let i = 0; i <= steps; i += 1) {
            for (let j = 0; j <= steps - i; j += 1) {
                const u = i / steps;
                const v = j / steps;
                const w = 1 - u - v;
                const point = add(add(scale(A, u), scale(B, v)), scale(C, w));
                expect(value(point)).toBeGreaterThanOrEqual(best - 1e-9);
            }
        }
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

/**
 * solid-angle-triangle.test.ts - Spherical-excess oracle, exact octant check,
 * frame shape, pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./solid-angle-triangle";

type Vec3 = [number, number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

const dot = (u: Vec3, v: Vec3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const cross = (u: Vec3, v: Vec3): Vec3 => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
];
const norm = (u: Vec3): number => Math.sqrt(dot(u, u));

/** Angle at u between the great-circle arcs toward v and w. */
function sphericalAngle(u: Vec3, v: Vec3, w: Vec3): number {
    const n1 = cross(u, v);
    const n2 = cross(u, w);
    const cosine = dot(n1, n2) / (norm(n1) * norm(n2));
    return Math.acos(Math.max(-1, Math.min(1, cosine)));
}

/** Independent oracle: Girard's theorem, area = angle sum - pi. */
function sphericalExcess(a: Vec3, b: Vec3, c: Vec3): number {
    return sphericalAngle(a, b, c) + sphericalAngle(b, a, c) + sphericalAngle(c, a, b) - Math.PI;
}

function sub(u: Vec3, v: Vec3): Vec3 {
    return [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
}

describe("Solid Angle of a Triangle", () => {
    it("matches the spherical-excess oracle", () => {
        const cases: Array<{ triangle: Vec3[]; observer: Vec3 }> = [
            { triangle: [[2, 0, 0], [0, 2, 0], [0, 0, 2]], observer: [0, 0, 0] },
            { triangle: [[2, 0, 0], [0, 2, 0], [0, 0, 2]], observer: [1, 1, 1] },
            { triangle: [[6, 0, 0], [0, 6, 0], [0, 0, 6]], observer: [0, 0, 0] },
            { triangle: [[2, 0, 0], [0, 2, 0], [0, 0, 2]], observer: [-2, -2, -2] },
            { triangle: [[1, 2, 0.5], [3, -1, 2], [-1, 2, 3]], observer: [0.5, 0.5, 0.5] },
            { triangle: [[2, 0, 0], [0, 2, 0], [0, 0, 2]], observer: [0.3, 0.3, 0.3] },
        ];
        for (const { triangle, observer } of cases) {
            const answer = collect({ triangle, observer }).at(-1)?.meta["answer"] as number;
            const [A, B, C] = triangle as [Vec3, Vec3, Vec3];
            const expected = sphericalExcess(sub(A, observer), sub(B, observer), sub(C, observer));
            expect(answer).toBeCloseTo(expected, 9);
        }
    });

    it("gives exactly pi/2 for the octant triangle at the origin", () => {
        const answer = collect().at(-1)?.meta["answer"] as number;
        expect(answer).toBeCloseTo(Math.PI / 2, 12);
    });

    it("is invariant under scaling the triangle from the observer", () => {
        const small = collect({
            triangle: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
            observer: [0.5, -0.5, 0.25],
        }).at(-1)?.meta["answer"] as number;
        const large = collect({
            triangle: [[2, 1, -0.5], [-1, 4, -0.5], [-1, 1, 2.5]],
            observer: [0.5, -0.5, 0.25],
        }).at(-1)?.meta["answer"] as number;
        expect(large).toBeCloseTo(small, 9);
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

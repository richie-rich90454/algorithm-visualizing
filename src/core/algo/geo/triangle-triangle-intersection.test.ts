/** triangle-triangle-intersection.test.ts - Independent SAT oracle on exact integer geometry. */

import { describe, expect, it } from "vitest";
import mod from "./triangle-triangle-intersection";

type Pt = [number, number];
type Tri = [Pt, Pt, Pt];

/** Separating-axis test for two convex polygons, using exact integer arithmetic. */
function satIntersect(a: Tri, b: Tri): boolean {
    for (const poly of [a, b]) {
        for (let i = 0; i < 3; i += 1) {
            const p = poly[i] as Pt;
            const q = poly[(i + 1) % 3] as Pt;
            const axis: Pt = [-(q[1] - p[1]), q[0] - p[0]];
            if (axis[0] === 0 && axis[1] === 0) continue;
            const project = (tri: Tri) => {
                const values = tri.map((v) => v[0] * axis[0] + v[1] * axis[1]);
                return [Math.min(...values), Math.max(...values)] as const;
            };
            const [aMin, aMax] = project(a);
            const [bMin, bMax] = project(b);
            if (aMax < bMin || bMax < aMin) return false;
        }
    }
    return true;
}

function lcg(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function resultFor(a: Tri, b: Tri): boolean {
    let last: boolean | undefined;
    for (const frame of mod.run({ a, b })) last = frame.meta.intersects as boolean;
    return last ?? false;
}

describe("Triangle–Triangle Intersection", () => {
    it("agrees with the separating-axis theorem on 500 random integer triangles", () => {
        const rand = lcg(2026);
        const point = (): Pt => [Math.floor(rand() * 9) - 4, Math.floor(rand() * 9) - 4];
        for (let trial = 0; trial < 500; trial += 1) {
            const a: Tri = [point(), point(), point()];
            const b: Tri = [point(), point(), point()];
            expect(resultFor(a, b)).toBe(satIntersect(a, b));
        }
    });

    it("handles containment, touching, and disjoint cases", () => {
        const big: Tri = [
            [-5, -5],
            [5, -5],
            [0, 5],
        ];
        expect(resultFor(big, [[0, -1], [1, -1], [0, 1]])).toBe(true);
        expect(resultFor([[0, 0], [2, 0], [1, 2]], [[1, 0], [3, 0], [2, 2]])).toBe(true);
        expect(resultFor([[0, 0], [1, 0], [0, 1]], [[3, 3], [4, 3], [3, 4]])).toBe(false);
        // Shared vertex only.
        expect(resultFor([[0, 0], [1, 0], [0, 1]], [[0, 0], [-1, 0], [0, -1]])).toBe(true);
    });

    it("is deterministic for the same input", () => {
        const descriptions = (): string[] => {
            const out: string[] = [];
            for (const frame of mod.run(mod.defaultInput)) out.push(frame.description);
            return out;
        };
        expect(descriptions()).toEqual(descriptions());
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(3);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});

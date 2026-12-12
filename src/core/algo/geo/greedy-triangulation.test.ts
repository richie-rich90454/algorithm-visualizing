import { describe, expect, it } from "vitest";
import type { VisualEdge, VisualFrame } from "@/types";
import mod from "./greedy-triangulation";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

type Point = [number, number];

function orient(a: Point, b: Point, c: Point): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
    return orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
}

function endpoints(edge: VisualEdge): [number, number] {
    return [Number(edge.sourceId.slice(2)), Number(edge.targetId.slice(2))];
}

describe("GreedyTriangulation", () => {
    it("yields well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        }
    });

    it("references every pseudocode line", () => {
        const seen = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("produces a non-crossing maximal planar graph", () => {
        const points = (mod.defaultInput as { points: Point[] }).points;
        const final = collect(mod.defaultInput).at(-1);
        const edges = final?.edges ?? [];
        expect(edges.length).toBeGreaterThan(0);
        expect(edges.length).toBeLessThanOrEqual(3 * points.length - 6);

        for (let a = 0; a < edges.length; a += 1) {
            for (let b = a + 1; b < edges.length; b += 1) {
                const [i, j] = endpoints(edges[a] as VisualEdge);
                const [k, l] = endpoints(edges[b] as VisualEdge);
                expect(
                    crosses(
                        points[i] as Point,
                        points[j] as Point,
                        points[k] as Point,
                        points[l] as Point,
                    ),
                ).toBe(false);
            }
        }

        const present = new Set(edges.map((edge) => edge.id));
        for (let i = 0; i < points.length; i += 1) {
            for (let j = i + 1; j < points.length; j += 1) {
                if (present.has(`e-${i}-${j}`)) continue;
                const blocked = edges.some((edge) => {
                    const [k, l] = endpoints(edge);
                    return crosses(
                        points[i] as Point,
                        points[j] as Point,
                        points[k] as Point,
                        points[l] as Point,
                    );
                });
                expect(blocked).toBe(true);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(5000);
    });
});

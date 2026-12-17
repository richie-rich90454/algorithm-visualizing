import { describe, expect, it } from "vitest";
import mod from "./dynamic-backtracking-search";

function bruteForce(
    vertices: number,
    edges: Array<[number, number]>,
    colors: number,
): number[] | null {
    const total = colors ** vertices;
    for (let code = 0; code < total; code += 1) {
        const assignment: number[] = [];
        let rest = code;
        for (let i = 0; i < vertices; i += 1) {
            assignment.push(rest % colors);
            rest = Math.floor(rest / colors);
        }
        if (edges.every(([u, v]) => assignment[u] !== assignment[v])) return assignment;
    }
    return null;
}

function runAll(input: unknown) {
    const all = [...mod.run(input)];
    return { all, final: all[all.length - 1]! };
}

function isValid(assignment: number[], edges: Array<[number, number]>, colors: number): boolean {
    if (assignment.some((color) => color < 0 || color >= colors)) return false;
    return edges.every(([u, v]) => assignment[u] !== assignment[v]);
}

describe("Dynamic Backtracking (CSP)", () => {
    it("solves the default graph with a valid coloring", () => {
        const input = mod.defaultInput as {
            edges: Array<[number, number]>;
            colors: number;
            vertices: number;
        };
        const { final } = runAll(input);
        expect(final.meta["solved"]).toBe(true);
        const assignment = final.meta["finalAssignment"] as number[];
        expect(isValid(assignment, input.edges, input.colors)).toBe(true);
    });

    it("proves an unsatisfiable instance unsatisfiable", () => {
        const edges: Array<[number, number]> = [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
            [0, 2],
            [1, 3],
        ];
        const { final } = runAll({ edges, colors: 3, vertices: 4 });
        expect(final.meta["solved"]).toBe(false);
        expect(final.meta["exhausted"]).toBe(true);
        expect(bruteForce(4, edges, 3)).toBeNull();
    });

    it("agrees with brute force on seeded random graphs", () => {
        let seed = 23;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 30; trial += 1) {
            const vertices = 3 + (rand() % 3);
            const colors = 2 + (rand() % 2);
            const edges: Array<[number, number]> = [];
            for (let u = 0; u < vertices; u += 1) {
                for (let v = u + 1; v < vertices; v += 1) {
                    if (rand() % 3 === 0) edges.push([u, v]);
                }
            }
            const { final } = runAll({ edges, colors, vertices });
            const oracle = bruteForce(vertices, edges, colors);
            expect(final.meta["solved"]).toBe(oracle !== null);
            if (oracle !== null) {
                expect(isValid(final.meta["finalAssignment"] as number[], edges, colors)).toBe(
                    true,
                );
            } else {
                expect(final.meta["exhausted"]).toBe(true);
            }
        }
    });

    it("emits well-formed array frames with in-range code lines", () => {
        const { all } = runAll(mod.defaultInput);
        expect(all.length).toBeGreaterThan(3);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            expect(Array.isArray(frame.edges)).toBe(true);
            for (const entity of frame.entities) expect(entity.type).toBe("bar");
        });
        const lines = new Set(all.map((frame) => frame.codeLineNumber));
        mod.pseudocode!.forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("is deterministic and terminates", () => {
        const a = runAll(mod.defaultInput).all.map((frame) => frame.meta);
        const b = runAll(mod.defaultInput).all.map((frame) => frame.meta);
        expect(a).toEqual(b);
        expect(a.length).toBeLessThan(2000);
    });
});

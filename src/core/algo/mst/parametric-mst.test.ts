import { describe, expect, it } from "vitest";
import mod from "./parametric-mst";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;
type Edge = [string, string, number, number];

interface Piece {
    lo: number | null;
    hi: number | null;
    slope: number;
    intercept: number;
}

/** Independent oracle: enumerate every spanning tree at a fixed λ. */
function bruteMst(vertices: string[], edges: Edge[], lambda: number): number {
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    let best = Infinity;
    const chosen: number[] = [];
    const choose = (start: number): void => {
        if (chosen.length === n - 1) {
            const parent = Array.from({ length: n }, (_, i) => i);
            const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
            let weight = 0;
            let ok = true;
            for (const e of chosen) {
                const [a, b, slope, intercept] = edges[e] as Edge;
                const ia = index.get(a) as number;
                const ib = index.get(b) as number;
                if (find(ia) === find(ib)) {
                    ok = false;
                    break;
                }
                parent[find(ia)] = find(ib);
                weight += slope * lambda + intercept;
            }
            if (ok) best = Math.min(best, weight);
            return;
        }
        for (let e = start; e < edges.length; e += 1) {
            chosen.push(e);
            choose(e + 1);
            chosen.pop();
        }
    };
    choose(0);
    return best;
}

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("graph");
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Parametric MST", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("envelope matches exhaustive MST enumeration at many λ", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: Edge[] };
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1] as Frame;
        const pieces = JSON.parse(String(last.meta.envelope)) as Piece[];
        const lambdas = [-7.3, -3.1, -1.5, 0.2, 1.1, 2.7, 4.4, 8.9];
        for (const lambda of lambdas) {
            const piece = pieces.find(
                (p) => (p.lo === null || lambda > p.lo) && (p.hi === null || lambda < p.hi),
            );
            expect(piece).toBeDefined();
            const estimate = (piece?.slope ?? 0) * lambda + (piece?.intercept ?? 0);
            const expected = bruteMst(input.vertices, input.edges, lambda);
            expect(estimate).toBeCloseTo(expected, 6);
        }
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});

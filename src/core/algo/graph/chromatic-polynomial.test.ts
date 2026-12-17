import { describe, expect, it } from "vitest";
import mod from "./chromatic-polynomial";

interface Frame {
    meta: Record<string, unknown>;
    entities: unknown[];
    edges: unknown[];
    layout: string;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function coefficients(input: unknown): number[] {
    const raw = String(finalMeta(input, "coefficients"));
    return raw.length === 0 ? [] : raw.split(",").map(Number);
}

function evaluate(poly: number[], k: number): number {
    let value = 0;
    for (let i = poly.length - 1; i >= 0; i--) value = value * k + poly[i];
    return value;
}

/** Count proper k-colorings by exhaustive backtracking. */
function bruteForceColorings(graph: Record<string, string[]>, k: number): number {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const index = new Map(vertices.map((v, i) => [v, i]));
    const edges: Array<[number, number]> = [];
    const seen = new Set<string>();
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            if (a === b) continue;
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([a, b]);
        }
    }
    const color = new Array<number>(vertices.length).fill(-1);
    let count = 0;
    const place = (i: number): void => {
        if (i === vertices.length) {
            count++;
            return;
        }
        for (let c = 0; c < k; c++) {
            let ok = true;
            for (const [a, b] of edges) {
                if ((a === i && color[b] === c) || (b === i && color[a] === c)) {
                    ok = false;
                    break;
                }
            }
            if (!ok) continue;
            color[i] = c;
            place(i + 1);
            color[i] = -1;
        }
    };
    place(0);
    return count;
}

describe("Chromatic Polynomial", () => {
    const graphs: Array<Record<string, string[]>> = [
        (mod.defaultInput as { graph: Record<string, string[]> }).graph,
        { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
        { A: ["B"], B: ["A", "C"], C: ["B"] },
        { A: [], B: [], C: [] },
    ];

    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("matches brute-force coloring counts at small k", () => {
        for (const graph of graphs) {
            const poly = coefficients({ graph });
            for (let k = 1; k <= 4; k++) {
                expect(evaluate(poly, k)).toBe(bruteForceColorings(graph, k));
            }
        }
    });

    it("knows the triangle polynomial exactly", () => {
        const poly = coefficients({ graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] } });
        expect(poly).toEqual([0, 2, -3, 1]); // k^3 - 3k^2 + 2k
    });

    it("reports the correct chromatic number", () => {
        expect(finalMeta(mod.defaultInput, "chromaticNumber")).toBe(3); // C5
        expect(finalMeta({ graph: { A: ["B"], B: ["A", "C"], C: ["B"] } }, "chromaticNumber")).toBe(
            2,
        );
        expect(finalMeta({ graph: { A: [], B: [] } }, "chromaticNumber")).toBe(1);
    });

    it("is deterministic", () => {
        expect(coefficients(mod.defaultInput)).toEqual(coefficients(mod.defaultInput));
        expect(finalMeta(mod.defaultInput, "polynomial")).toBe(
            finalMeta(mod.defaultInput, "polynomial"),
        );
    });
});

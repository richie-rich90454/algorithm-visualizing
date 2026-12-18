/**
 * ramsey-r33.ts - The Ramsey Number R(3,3) by Exhaustive Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * R(3,3) is the smallest n such that every red/blue coloring of the edges of
 * K_n contains a monochromatic triangle. The module searches K_2, K_3, ...
 * in order. For each n it colors edges one at a time, trying red then blue,
 * and backtracks as soon as a triangle of one color appears. If a complete
 * coloring survives, K_n is not the answer and the search moves up. The first
 * n with no surviving coloring is R(3,3).
 *
 * The answer is 6: K_5 can be colored as a red 5-cycle with a blue 5-cycle
 * complement, while any coloring of K_6 forces a monochromatic triangle. The
 * classic proof observes that five edges leave any vertex, so at least three
 * share a color; among those three neighbors either an edge of that color
 * closes a triangle or all three edges are the other color and form one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(n choose 2)) worst case per n, pruned by triangle checks
 *   Space: O(n^2) for the color masks and recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The endpoints of the edge being colored are YELLOW (comparing).
 *   - A monochromatic triangle turns RED (error).
 *   - A surviving K_5 coloring turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - R(3,3) = 6, so K_5 is the largest complete graph with a triangle-free
 *     2-coloring.
 *   - Every coloring of K_6 has a monochromatic triangle, in either color.
 *   - The search only needs n up to 6; larger inputs are clamped.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxN?: number } | null) ?? {};
    const rawMax = typeof task.maxN === "number" ? Math.floor(task.maxN) : 6;
    const maxN = Math.max(2, Math.min(6, rawMax));

    let step = 0;
    let ramseyNumber = 0;

    for (let n = 2; n <= maxN; n += 1) {
        const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
        const nodes: VisualEntity[] = makeGraphNodes(labels);
        const pairs: Array<[number, number]> = [];
        for (let u = 0; u < n; u += 1) for (let v = u + 1; v < n; v += 1) pairs.push([u, v]);
        const m = pairs.length;
        const edges: VisualEdge[] = pairs.map(([u, v]) => ({
            id: `edge-${labels[u]}-${labels[v]}`,
            sourceId: `node-${labels[u]}`,
            targetId: `node-${labels[v]}`,
            label: "",
            state: "idle",
            directed: false,
        }));
        const redMask: number[] = new Array<number>(n).fill(0);
        const blueMask: number[] = new Array<number>(n).fill(0);
        const color: number[] = new Array<number>(m).fill(0); // 0 uncolored, 1 red, 2 blue
        let attempts = 0;
        let backtracks = 0;

        const snap = (
            description: string,
            line: number,
            options: { edge?: number; triangle?: number[] } = {},
        ): VisualFrame => {
            const states: EntityState[] = labels.map(() => "idle");
            for (let e = 0; e < m; e += 1) {
                if (color[e] === 0) continue;
                const [u, v] = pairs[e] as [number, number];
                if (states[u] === "idle") states[u] = "visited";
                if (states[v] === "idle") states[v] = "visited";
            }
            if (options.edge !== undefined) {
                const [u, v] = pairs[options.edge] as [number, number];
                states[u] = "comparing";
                states[v] = "comparing";
            }
            for (const w of options.triangle ?? []) states[w] = "error";
            return {
                stepNumber: step++,
                entities: nodes.map((node, i) => ({ ...node, state: states[i] ?? "idle" })),
                edges: edges.map((edge, e) => ({
                    ...edge,
                    label: color[e] === 1 ? "R" : color[e] === 2 ? "B" : "",
                    state: color[e] === 0 ? "idle" : options.edge === e ? "comparing" : "active",
                })),
                description,
                codeLineNumber: line,
                layout: "graph",
                meta: {
                    n,
                    colored: color.filter((value) => value !== 0).length,
                    edges: m,
                    attempts,
                    backtracks,
                    ramseyNumber,
                },
            };
        };

        yield snap(
            `Build the complete graph K_${n} with ${m} edges and look for a triangle-free 2-coloring.`,
            0,
        );

        const triangleWitness = (u: number, v: number, c: number): number => {
            const masks = c === 1 ? redMask : blueMask;
            const common = (masks[u] as number) & (masks[v] as number);
            if (common === 0) return -1;
            for (let w = 0; w < n; w += 1) if ((common >> w) & 1) return w;
            return -1;
        };

        function* search(edge: number): Generator<VisualFrame, boolean, unknown> {
            if (edge === m) {
                yield snap(
                    `All ${m} edges are colored with no monochromatic triangle: K_${n} survives.`,
                    5,
                );
                return true;
            }
            const [u, v] = pairs[edge] as [number, number];
            yield snap(`Take edge ${labels[u]}-${labels[v]}.`, 1, { edge });
            // Red/blue are symmetric, so the first edge only needs one color.
            for (const c of edge === 0 ? [1] : [1, 2]) {
                attempts += 1;
                color[edge] = c;
                if (c === 1) {
                    redMask[u] = (redMask[u] as number) | (1 << v);
                    redMask[v] = (redMask[v] as number) | (1 << u);
                } else {
                    blueMask[u] = (blueMask[u] as number) | (1 << v);
                    blueMask[v] = (blueMask[v] as number) | (1 << u);
                }
                yield snap(`Try ${c === 1 ? "red" : "blue"} on ${labels[u]}-${labels[v]}.`, 2, {
                    edge,
                });
                const witness = triangleWitness(u, v, c);
                if (witness === -1) {
                    yield snap(`No monochromatic triangle through ${labels[u]}-${labels[v]}.`, 4, {
                        edge,
                    });
                    if (yield* search(edge + 1)) return true;
                } else {
                    yield snap(
                        `Triangle ${labels[u]}-${labels[v]}-${labels[witness]} is monochromatic; undo and switch color.`,
                        3,
                        { edge, triangle: [u, v, witness] },
                    );
                }
                if (c === 1) {
                    redMask[u] = (redMask[u] as number) & ~(1 << v);
                    redMask[v] = (redMask[v] as number) & ~(1 << u);
                } else {
                    blueMask[u] = (blueMask[u] as number) & ~(1 << v);
                    blueMask[v] = (blueMask[v] as number) & ~(1 << u);
                }
                color[edge] = 0;
                backtracks += 1;
            }
            return false;
        }

        const survived = yield* search(0);
        if (!survived) {
            ramseyNumber = n;
            yield snap(`K_${n} has no triangle-free 2-coloring, so R(3,3) = ${n}.`, 6);
            break;
        }
        yield snap(`K_${n} survives, so R(3,3) is larger than ${n}.`, 5);
        if (n === maxN) {
            yield snap(
                `No uncolorable complete graph was found up to K_${maxN}; R(3,3) is larger.`,
                6,
            );
        }
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Color every edge of a complete graph red or blue. Sooner or later some triangle has all three edges the same color. The Ramsey number R(3,3) is the exact threshold where avoiding that becomes impossible. A machine can settle it by trying every coloring, but the human proof is short: at a vertex, three of the five incident edges share a color, and the triangle among their other endpoints is forced.",
        invariants: [
            "Every colored edge has exactly one color.",
            "The search never keeps a partial coloring that already contains a monochromatic triangle.",
            "A surviving coloring is a complete red/blue coloring with no monochromatic triangle.",
        ],
        correctness:
            "The backtracking search enumerates every 2-coloring of K_n, pruning only colorings that already contain a monochromatic triangle, which no extension can repair. It therefore returns true exactly when some triangle-free coloring exists. The first n where it returns false is the Ramsey number. For R(3,3) the search finds a survivor at n = 5 and none at n = 6, matching the classical proof: fix a vertex of K_6, at least three of its five edges share a color, and among those three neighbors either one same-colored edge closes a triangle or all three opposite edges form one.",
        complexityRationale:
            "There are 2^(n choose 2) colorings, and the search may visit a constant number of frames per partial coloring, so the worst case is exponential in n^2. The color masks cost O(n^2) space and each triangle check scans at most n vertices. Inputs are clamped to n <= 6 so the search stays small.",
        uses: [
            "Teaching extremal combinatorics and the pigeonhole principle",
            "Witnessing that K_5 admits a symmetric red/blue coloring",
            "A template for backtracking searches with local consistency checks",
        ],
        references: [
            "Greenwood and Gleason, Combinatorial Relations and Chromatic Graphs, 1955",
            "Graham, Rothschild, and Spencer, Ramsey Theory, 1990",
            "Radziszowski, Small Ramsey Numbers, Electronic Journal of Combinatorics survey",
        ],
        workedExample:
            "K_5 has a coloring with a red 5-cycle and a blue 5-cycle: every triangle in a 5-cycle has two adjacent edges of the cycle and one chord, so colors cannot all match. For K_6, pick vertex A. Of its five edges, at least three are red, say to B, C, D. If any edge among B, C, D is red, that edge plus A forms a red triangle. If none is red, then B, C, D form a blue triangle. Either way a monochromatic triangle exists.",
    },
    id: "ramsey-r33",
    name: "Ramsey Number R(3,3)",
    category: "graph",
    complexity: { time: "O(2^(n choose 2))", space: "O(n^2)" },
    defaultInput: { maxN: 6 },
    visualType: "graph",
    run,
    pseudocode: [
        "build the complete graph K_n",
        "take the next uncolored edge",
        "try coloring it red, then blue",
        "if a monochromatic triangle appears, undo and switch the color",
        "otherwise recurse on the next edge",
        "if every edge is colored, keep the coloring",
        "stop at the first n with no coloring: R(3,3) = n",
    ],
};

export default module;

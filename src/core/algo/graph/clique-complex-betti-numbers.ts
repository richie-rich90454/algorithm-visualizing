/**
 * clique-complex-betti-numbers.ts – Homology of the Clique Complex
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The clique complex of a graph has one simplex per clique: vertices are
 * 0-simplices, edges are 1-simplices, triangles are 2-simplices, and so on.
 * Its Betti numbers count independent holes in each dimension: β0 is the
 * number of connected pieces, β1 the number of independent loops that are not
 * filled by triangles, β2 the number of enclosed cavities, and so on.
 *
 * The algorithm lists every clique, builds the boundary matrix for each
 * dimension over GF(2), and computes its rank by Gaussian elimination on
 * bitsets. The rank-nullity theorem then gives
 * βk = (simplices of dimension k − rank ∂k) − rank ∂(k+1).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n^2) to list cliques plus O(S^3 / 64) reduction
 *   Space: O(S^2) for the boundary matrices, S = number of simplices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices appearing in the current dimension's simplices are YELLOW.
 *   - Edges inside a triangle are BLUE (active).
 *   - The final frame turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - β0 equals the number of connected components.
 *   - β1 equals m − n + β0 when the graph has no triangles, and can only
 *     shrink when triangles fill loops.
 *   - The alternating sum of Betti numbers equals the Euler characteristic,
 *     itself the alternating sum of simplex counts.
 *   - The octahedron K(2,2,2) has clique complex homeomorphic to a sphere, so
 *     its Betti numbers are 1, 0, 1.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const MAX_VERTICES = 16;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? {
        A: ["C", "D", "E", "F"],
        B: ["C", "D", "E", "F"],
        C: ["A", "B", "E", "F"],
        D: ["A", "B", "E", "F"],
        E: ["A", "B", "C", "D"],
        F: ["A", "B", "C", "D"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const neighbors: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [from, tos] of Object.entries(adjacency)) {
        const i = index.get(from);
        if (i === undefined) continue;
        for (const to of tos) {
            const j = index.get(to);
            if (j === undefined || i === j) continue;
            neighbors[i]?.add(j);
            neighbors[j]?.add(i);
        }
    }

    const nodes = makeGraphNodes(vertices);
    let step = 0;
    const baseEdges: VisualEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        for (const j of [...(neighbors[i] ?? [])].sort((a, b) => a - b)) {
            if (j <= i) continue;
            baseEdges.push({
                id: `edge-${vertices[i]}-${vertices[j]}`,
                sourceId: `node-${vertices[i]}`,
                targetId: `node-${vertices[j]}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const render = (
        description: string,
        line: number,
        stateOf: (label: string) => EntityState,
        edgeState: (edge: VisualEdge) => EntityState,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node, state: stateOf(node.label) })),
        edges: baseEdges.map((edge) => ({ ...edge, state: edgeState(edge) })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield render(
        "Start: vertices as bits, ready to enumerate cliques.",
        0,
        () => "unvisited",
        () => "idle",
        { vertices: n },
    );

    if (n > MAX_VERTICES) {
        yield render(
            `Input has ${n} vertices; the exact clique enumeration is capped at ${MAX_VERTICES}, so the Betti numbers are undecided.`,
            0,
            () => "unvisited",
            () => "idle",
            { betti: "undecided", capped: true, vertices: n },
        );
        return;
    }

    const popcount = (mask: number): number => {
        let count = 0;
        for (let m = mask; m > 0; m &= m - 1) count += 1;
        return count;
    };
    const isClique = (mask: number): boolean => {
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            for (let j = i + 1; j < n; j += 1) {
                if ((mask & (1 << j)) !== 0 && !neighbors[i]?.has(j)) return false;
            }
        }
        return true;
    };

    const byDimension: number[][] = Array.from({ length: n }, () => []);
    for (let mask = 1; mask < 2 ** n; mask += 1) {
        if (isClique(mask)) byDimension[popcount(mask) - 1]?.push(mask);
    }
    const maxDimension = byDimension.reduce((last, list, k) => (list.length > 0 ? k : last), 0);
    const simplexCounts = byDimension.map((list) => list.length);
    const triangleVertices = new Set<number>();
    for (const triangle of byDimension[2] ?? []) {
        for (let v = 0; v < n; v += 1) if ((triangle & (1 << v)) !== 0) triangleVertices.add(v);
    }

    yield render(
        `Cliques grouped by dimension: [${simplexCounts.slice(0, maxDimension + 1).join(", ")}].`,
        1,
        (label) => {
            const v = index.get(label) ?? 0;
            return triangleVertices.has(v) ? "visited" : "unvisited";
        },
        (edge) => {
            const a = index.get(edge.sourceId.slice(5)) ?? 0;
            const b = index.get(edge.targetId.slice(5)) ?? 0;
            return byDimension[2]?.some((t) => (t & (1 << a)) !== 0 && (t & (1 << b)) !== 0)
                ? "active"
                : "idle";
        },
        { simplices: simplexCounts.slice(0, maxDimension + 1).join(",") },
    );

    // Rank of the boundary map from dimension k to k-1 over GF(2).
    const boundaryRank = (k: number): number => {
        const columns = byDimension[k] ?? [];
        if (k === 0 || columns.length === 0) return 0;
        const rows = byDimension[k - 1] ?? [];
        const rowIndex = new Map(rows.map((mask, i) => [mask, i]));
        const basis: number[] = Array.from({ length: rows.length }, () => 0);
        let rank = 0;
        for (const simplex of columns) {
            let column = 0;
            for (let bit = 0; bit < n; bit += 1) {
                if ((simplex & (1 << bit)) !== 0) {
                    const face = simplex ^ (1 << bit);
                    const row = rowIndex.get(face);
                    if (row !== undefined) column |= 1 << row;
                }
            }
            while (column !== 0) {
                const pivot = 31 - Math.clz32(column);
                if ((basis[pivot] ?? 0) === 0) {
                    basis[pivot] = column;
                    rank += 1;
                    break;
                }
                column ^= basis[pivot] as number;
            }
        }
        return rank;
    };

    const ranks = Array.from({ length: maxDimension + 2 }, (_, k) => 0);
    for (let k = 0; k <= maxDimension; k += 1) ranks[k] = boundaryRank(k);
    const betti: number[] = [];
    for (let k = 0; k <= maxDimension; k += 1) {
        const columns = byDimension[k] ?? [];
        yield render(
            `Dimension ${k}: ${columns.length} simplex(es), boundary matrix ${columns.length} by ${byDimension[k - 1]?.length ?? 0}.`,
            2,
            (label) => {
                const v = index.get(label) ?? 0;
                return columns.some((s) => (s & (1 << v)) !== 0) ? "comparing" : "unvisited";
            },
            () => "idle",
            { dimension: k, simplices: columns.length },
        );
        yield render(
            `Rank of ∂${k} over GF(2) is ${ranks[k]}.`,
            3,
            (label) => {
                const v = index.get(label) ?? 0;
                return columns.some((s) => (s & (1 << v)) !== 0) ? "visited" : "unvisited";
            },
            () => "idle",
            { dimension: k, rank: ranks[k] ?? 0 },
        );
        const beta = columns.length - (ranks[k] ?? 0) - (ranks[k + 1] ?? 0);
        betti.push(beta);
        yield render(
            `β${k} = (${columns.length} − ${ranks[k] ?? 0}) − ${ranks[k + 1] ?? 0} = ${beta}.`,
            4,
            (label) => {
                const v = index.get(label) ?? 0;
                return columns.some((s) => (s & (1 << v)) !== 0) ? "sorted" : "unvisited";
            },
            () => "idle",
            { dimension: k, betti: beta },
        );
    }

    const euler = simplexCounts
        .slice(0, maxDimension + 1)
        .reduce((total, count, k) => total + (k % 2 === 0 ? count : -count), 0);
    yield render(
        `Done – Betti numbers [${betti.join(", ")}], Euler characteristic ${euler}.`,
        5,
        () => "sorted",
        () => "path",
        { betti: betti.join(","), euler },
    );
}

const module: AlgorithmModule = {
    id: "clique-complex-betti-numbers",
    name: "Clique Complex Betti Numbers",
    category: "graph",
    complexity: { time: "O(2^n * n^2 + S^3 / 64)", space: "O(S^2)" },
    defaultInput: {
        graph: {
            A: ["C", "D", "E", "F"],
            B: ["C", "D", "E", "F"],
            C: ["A", "B", "E", "F"],
            D: ["A", "B", "E", "F"],
            E: ["A", "B", "C", "D"],
            F: ["A", "B", "C", "D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and represent vertices as bits",
        "enumerate every subset that is a clique and group by dimension",
        "build each boundary matrix over GF(2)",
        "row-reduce the boundary matrices to obtain their ranks",
        "Betti k = (simplices of dimension k − rank ∂k) − rank ∂(k+1)",
        "done: report the Betti numbers and the Euler characteristic",
    ],
    education: {
        intuition:
            "A graph already contains higher-dimensional cells whenever its vertices form cliques: a triangle is a filled disk, a tetrahedron is a solid ball. The clique complex records all of them. Betti numbers then count the holes that survive: pieces for β0, unfilled loops for β1, enclosed cavities for β2. A boundary matrix says which cycles are filled, and its rank measures how many independent fillings there are.",
        invariants: [
            "Every face of a clique is a clique, so the simplex set is closed under taking subsets.",
            "The boundary of a boundary is zero over GF(2), which makes the Betti formula well defined.",
            "β0 equals the number of connected components of the graph.",
            "The alternating sum of Betti numbers equals the alternating sum of simplex counts.",
        ],
        correctness:
            "For a chain complex over a field, the k-th homology has dimension dim ker ∂k − rank ∂(k+1). Since dim ker ∂k = (number of k-simplices) − rank ∂k, the stated formula follows from rank-nullity. Gaussian elimination computes exactly the rank over GF(2), and every clique is enumerated, so the chain complex is the clique complex of the input.",
        complexityRationale:
            "There are 2^n vertex subsets and each clique test scans O(n^2) pairs. With S simplices, a boundary matrix has at most S columns and S rows, and bitset elimination costs O(S^3 / 64) word operations. The matrices dominate memory at O(S^2). Since S can be exponential in n, this is a small-graph exact method.",
        uses: [
            "Topological data analysis of point-cloud proximity graphs",
            "Detecting cavities in sensor and communication networks",
            "Studying the topology of neural and protein interaction networks",
            "Teaching the connection between combinatorics and algebraic topology",
        ],
        references: [
            "A. Hatcher, Algebraic Topology, 2002",
            "E. B. Curtis and M. Dyer, computing Betti numbers of clique complexes, 2010",
            "H. Edelsbrunner and J. Harer, Computational Topology: An Introduction, 2010",
        ],
        workedExample:
            "The octahedron K(2,2,2) has 6 vertices, 12 edges, 8 triangles, and no tetrahedra. Its clique complex is the surface of a sphere, so β0 = 1, β1 = 0, and β2 = 1. Check the Euler characteristic: 6 − 12 + 8 = 2, which equals 1 − 0 + 1.",
    },
};

export default module;

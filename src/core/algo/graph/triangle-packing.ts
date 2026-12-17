/**
 * triangle-packing.ts - Maximum Edge-Disjoint Triangle Packing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A triangle packing is a set of triangles that share no edge. Finding the
 * largest such set is the triangle edge-packing problem, the 3-uniform case of
 * set packing and the combinatorial core of many clique-partition questions.
 * This module lists every triangle, packs greedily as a warm start, then runs
 * an exact branch-and-bound: it takes a triangle when its edges are free,
 * skips it otherwise, and prunes a branch once the remaining edges cannot beat
 * the best packing found so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^T * (T + E)) in the worst case (exact search over T triangles)
 *   Space: O(T + E) for the triangle masks and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The triangle under consideration is YELLOW (active) on its edges.
 *   - Edges already in the packing are BLUE (visited).
 *   - Vertices of packed triangles are BLUE (visited).
 *   - The final packing turns its edges and vertices GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C", "D"],
    C: ["A", "B", "E"],
    D: ["A", "B"],
    E: ["A", "C"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    }
    return adjacency;
}

interface Triangle {
    key: string;
    mask: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const hasEdge = (u: string, v: string): boolean => (adjacency[u] ?? []).includes(v);

    const pairs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u < v) pairs.push([u, v]);
        }
    }
    const edgeIndex = new Map(pairs.map(([u, v], index) => [`${u}-${v}`, index]));
    const full = (1 << pairs.length) - 1;

    const triangles: Triangle[] = [];
    for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
            for (let k = j + 1; k < labels.length; k += 1) {
                const a = labels[i] as string;
                const b = labels[j] as string;
                const c = labels[k] as string;
                if (!hasEdge(a, b) || !hasEdge(a, c) || !hasEdge(b, c)) continue;
                const mask =
                    (1 << (edgeIndex.get(`${a}-${b}`) as number)) |
                    (1 << (edgeIndex.get(`${a}-${c}`) as number)) |
                    (1 << (edgeIndex.get(`${b}-${c}`) as number));
                triangles.push({ key: `${a}${b}${c}`, mask });
            }
        }
    }
    triangles.sort((a, b) => a.mask - b.mask);

    function popcount(mask: number): number {
        let count = 0;
        let value = mask;
        while (value > 0) {
            count += value & 1;
            value >>= 1;
        }
        return count;
    }

    const packing: Triangle[] = [];
    let used = 0;
    let active: Triangle | null = null;
    let best: Triangle[] = [];
    let bestCount = 0;
    let step = 0;
    let branches = 0;
    let pruned = 0;
    // shortcut: the exact search is 2^T, so cap it; the greedy packing stays a
    // valid lower bound when the cap is hit.
    const MAX_BRANCHES = 200000;
    let exact = true;

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const packingText = (items: Triangle[]): string => items.map((item) => item.key).join(";");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const packedEdges = new Set<number>();
        const packedVertices = new Set<string>();
        for (const item of packing) {
            pairs.forEach(([u, v], index) => {
                if ((item.mask & (1 << index)) !== 0) {
                    packedEdges.add(index);
                    packedVertices.add(u);
                    packedVertices.add(v);
                }
            });
        }
        const activeVertices = new Set<string>(active ? active.key.split("") : []);
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: (activeVertices.has(node.label)
                    ? "comparing"
                    : packedVertices.has(node.label)
                      ? "visited"
                      : "unvisited") as EntityState,
            })),
            edges: edges.map((edge, index) => ({
                ...edge,
                state: (active && (active.mask & (1 << index)) !== 0
                    ? "active"
                    : packedEdges.has(index)
                      ? "visited"
                      : "idle") as EntityState,
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                triangles: triangles.length,
                packingCount: packing.length,
                packing: packingText(packing),
                bestCount,
                best: packingText(best),
                branches,
                pruned,
                ...extra,
            },
        };
    };

    yield snapshot("Read the graph and list its edges.", 0, { edges: pairs.length });
    if (pairs.length > 30) {
        yield snapshot(
            `Too many edges (${pairs.length}) for 32-bit triangle masks; the cap is 30.`,
            1,
            { capped: true },
        );
        return;
    }
    yield snapshot(
        `Enumerated ${triangles.length} triangle(s): ${triangles.map((item) => item.key).join(", ")}.`,
        1,
    );

    for (const triangle of triangles) {
        active = triangle;
        if ((triangle.mask & used) === 0) {
            packing.push(triangle);
            used |= triangle.mask;
            yield snapshot(`Greedily take triangle ${triangle.key}.`, 3);
        } else {
            yield snapshot(`Triangle ${triangle.key} shares an edge, so skip it.`, 4);
        }
    }
    active = null;
    best = packing.slice();
    bestCount = packing.length;
    yield snapshot(`Greedy packing has ${bestCount} triangle(s); exact search may improve it.`, 2, {
        greedy: bestCount,
    });

    packing.length = 0;
    used = 0;

    function* search(index: number, occupied: number): Generator<VisualFrame, void, unknown> {
        branches += 1;
        if (branches > MAX_BRANCHES) {
            exact = false;
            return;
        }
        if (index === triangles.length) {
            if (packing.length > bestCount) {
                bestCount = packing.length;
                best = packing.slice();
                yield snapshot(`Improved the packing to ${bestCount} triangle(s).`, 5, {
                    improved: true,
                });
            }
            return;
        }
        const free = popcount(full & ~occupied);
        if (packing.length + Math.floor(free / 3) <= bestCount) {
            pruned += 1;
            yield snapshot(
                `Prune: ${packing.length} packed plus at most ${Math.floor(free / 3)} more cannot beat ${bestCount}.`,
                5,
            );
            return;
        }
        const triangle = triangles[index] as Triangle;
        if ((triangle.mask & occupied) === 0) {
            active = triangle;
            packing.push(triangle);
            yield snapshot(`Take triangle ${triangle.key} in the exact search.`, 3);
            yield* search(index + 1, occupied | triangle.mask);
            packing.pop();
        }
        active = null;
        yield* search(index + 1, occupied);
    }

    yield* search(0, 0);

    packing.length = 0;
    for (const item of best) packing.push(item);
    active = null;
    yield snapshot(
        exact
            ? `Done: maximum edge-disjoint packing of ${bestCount} triangle(s): ${packingText(best)}.`
            : `Search capped: best edge-disjoint packing found has ${bestCount} triangle(s): ${packingText(best)}.`,
        6,
        { optimal: exact, exact },
    );
}

const module: AlgorithmModule = {
    id: "triangle-packing",
    name: "Triangle Packing",
    category: "graph",
    complexity: { time: "O(2^T · (T + E))", space: "O(T + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and list its edges",
        "enumerate every triangle of G",
        "greedily pack nonoverlapping triangles",
        "  take a triangle whose edges are all free",
        "  otherwise skip it",
        "improve the packing by exact search, pruning when the rest cannot beat it",
        "done: a maximum set of edge-disjoint triangles",
    ],
    education: {
        intuition:
            "Every triangle claims three edges, so a packing is a set of triangles that never compete for an edge. Greedy packing is fast but short-sighted: a triangle taken early can block two that are disjoint from each other. The exact search repairs that by exploring both choices for each triangle, taking it when its edges are free and skipping it otherwise, while a counting bound discards branches that cannot possibly beat the best packing already found.",
        invariants: [
            "No two triangles in the current packing share an edge.",
            "occupied is exactly the union of the edges of the packed triangles.",
            "bestCount is the size of a real packing, so a branch whose ceiling cannot exceed it is safely pruned.",
        ],
        correctness:
            "The search considers, for every triangle in a fixed order, both taking it (only when disjoint from the current packing) and skipping it, so every packing is reachable. A leaf records the packing when it beats the best. The prune uses the ceiling of remaining edges divided by three, which is an upper bound on any additional triangles, so no branch that could improve the best is removed. The final best is therefore maximum.",
        complexityRationale:
            "With T triangles the binary search tree has at most 2^T leaves, and each node does constant mask work plus a popcount over at most E bits, giving O(2^T · (T + E)) in the worst case. The triangle masks and the recursion stack take O(T + E) space.",
        uses: [
            "Clique partitioning and edge decomposition",
            "Packing local structures in network design",
            "Teaching set packing and branch-and-bound on a small combinatorial family",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability, W. H. Freeman, 1979",
            "Holyer, The NP-completeness of some edge-partition problems, SIAM Journal on Computing, 1981",
            "Cornuejols, Nemhauser, and Wolsey, The uncapacitated facility location problem, in Discrete Location Theory, 1990",
        ],
        workedExample:
            "On the graph with triangles ABC, ABD, and ACE, greedy takes ABC first and then blocks both others, packing one triangle. The exact search instead takes ABD and ACE, which share only vertex A and no edge, for a packing of two.",
    },
};

export default module;

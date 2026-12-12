/**
 * dixon-rauch-tarjan-mst.ts – Dixon-Rauch-Tarjan Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DRT is a randomized MST algorithm built on edge filtering. At each level it
 * samples a random subset of the surviving edges, computes the sample's MST,
 * and uses the cycle property: if an edge is heavier than every edge on the
 * sample-tree path between its endpoints, that edge can never belong to the
 * MST and is discarded. The sample MST plus all surviving edges are passed to
 * the next level, so the graph shrinks quickly. When few edges remain, plain
 * Kruskal finishes the job.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E) expected
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sampled edges are YELLOW (comparing).
 *   - The sample MST is GREEN (sorted).
 *   - Discarded edges flash RED (error).
 *   - The final MST is GREEN at the last frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The filtering is safe for any sample, not just a lucky one.
 *   - Randomness only affects speed; a fixed seed makes it deterministic here.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Weighted = { u: string; v: string; w: number; id: number };

/**
 * Seeded 32-bit PRNG (mulberry32) so the run is reproducible.
 *
 * @param seed The initial state.
 * @returns A function producing uniform numbers in [0, 1).
 */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A tiny union-find for Kruskal. */
class DSU {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (!this.parent.has(x)) {
            this.parent.set(x, x);
        }
        const p = this.parent.get(x) as string;
        if (p !== x) {
            const root = this.find(p);
            this.parent.set(x, root);
            return root;
        }
        return p;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

/**
 * Kruskal on a list of edges.
 *
 * @param edges The candidate edges.
 * @returns The MST edges.
 */
function kruskal(edges: Weighted[]): Weighted[] {
    const dsu = new DSU();
    const tree: Weighted[] = [];
    for (const e of [...edges].sort((a, b) => a.w - b.w || a.id - b.id)) {
        if (dsu.union(e.u, e.v)) {
            tree.push(e);
        }
    }
    return tree;
}

/**
 * Heaviest edge on the path between two vertices in a tree.
 *
 * @param tree The tree edges.
 * @param a The start vertex.
 * @param b The end vertex.
 * @returns The maximum edge weight, or Infinity when disconnected.
 */
function pathMax(tree: Weighted[], a: string, b: string): number {
    if (a === b) {
        return -Infinity;
    }
    const adj = new Map<string, Array<[string, number]>>();
    for (const e of tree) {
        if (!adj.has(e.u)) {
            adj.set(e.u, []);
        }
        if (!adj.has(e.v)) {
            adj.set(e.v, []);
        }
        adj.get(e.u)?.push([e.v, e.w]);
        adj.get(e.v)?.push([e.u, e.w]);
    }
    const best = new Map<string, number>([[a, -Infinity]]);
    const queue = [a];
    while (queue.length > 0) {
        const x = queue.shift() as string;
        for (const [y, w] of adj.get(x) ?? []) {
            if (!best.has(y)) {
                best.set(y, Math.max(best.get(x) ?? -Infinity, w));
                queue.push(y);
            }
        }
    }
    return best.get(b) ?? Infinity;
}

/**
 * The DRT generator.
 *
 * @param input `{ vertices, edges, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            seed?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];
    const seed = task.seed ?? 12345;

    const allEdges: Weighted[] = edgeList.map(([u, v, w], id) => ({ u, v, w, id }));
    const rand = mulberry32(seed);

    const THRESHOLD = 6;
    const MAX_DEPTH = vertices.length + 4;

    let step = 0;

    const nodes = (): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label },
        }));

    const edges = (states: Map<number, EntityState> = new Map()): VisualEdge[] =>
        allEdges.map((e) => ({
            id: `edge-${e.id}`,
            sourceId: `node-${e.u}`,
            targetId: `node-${e.v}`,
            label: String(e.w),
            state: states.get(e.id) ?? "idle",
            directed: false,
        }));

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(states),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { level: 0, ...meta },
    });

    const solve = function* (
        candidates: Weighted[],
        depth: number,
    ): Generator<VisualFrame, Weighted[], unknown> {
        if (depth > MAX_DEPTH || candidates.length <= THRESHOLD) {
            const tree = kruskal(candidates);
            yield frame(
                `Only ${candidates.length} edge(s) left – Kruskal finishes with ${tree.length} tree edge(s).`,
                1,
                new Map(tree.map((e) => [e.id, "sorted" as EntityState])),
                { level: depth, candidates: candidates.length },
            );
            step += 1;
            return tree;
        }

        // Sample each surviving edge with probability 1/2.
        const sample = candidates.filter(() => rand() < 0.5);
        yield frame(
            `Level ${depth}: sampled ${sample.length} of ${candidates.length} edges.`,
            2,
            new Map(sample.map((e) => [e.id, "comparing" as EntityState])),
            { level: depth, candidates: candidates.length, sampled: sample.length },
        );
        step += 1;

        const sampleTree = kruskal(sample);
        yield frame(
            `Sample MST has ${sampleTree.length} edge(s): ${sampleTree.map((e) => `${e.u}–${e.v}(${e.w})`).join(", ") || "none"}.`,
            3,
            new Map(sampleTree.map((e) => [e.id, "sorted" as EntityState])),
            { level: depth, sampleTree: sampleTree.length },
        );
        step += 1;

        const kept: Weighted[] = [...sampleTree];
        const discarded: Weighted[] = [];
        for (const e of candidates) {
            if (sampleTree.includes(e)) {
                continue;
            }
            const heaviest = pathMax(sampleTree, e.u, e.v);
            if (heaviest < e.w) {
                discarded.push(e);
            } else {
                kept.push(e);
            }
        }

        yield frame(
            `Checked every other edge against the heaviest edge on its sample-tree path.`,
            4,
            new Map(sampleTree.map((e) => [e.id, "sorted" as EntityState])),
            { level: depth, checked: candidates.length - sampleTree.length },
        );
        step += 1;

        if (discarded.length > 0) {
            const states = new Map<number, EntityState>(
                sampleTree.map((e) => [e.id, "sorted" as EntityState]),
            );
            for (const e of discarded) {
                states.set(e.id, "error");
            }
            yield frame(
                `Discarded ${discarded.length} edge(s) heavier than their sample-tree path maximum: ${discarded.map((e) => `${e.u}–${e.v}(${e.w})`).join(", ")}.`,
                5,
                states,
                { level: depth, discarded: discarded.length },
            );
            step += 1;
        }

        if (kept.length >= candidates.length) {
            const tree = kruskal(candidates);
            yield frame(
                `No edge was filtered – Kruskal finishes with ${tree.length} tree edge(s).`,
                1,
                new Map(tree.map((e) => [e.id, "sorted" as EntityState])),
                { level: depth, candidates: candidates.length },
            );
            step += 1;
            return tree;
        }

        yield frame(
            `Recursing on ${kept.length} edge(s): the sample MST plus every kept edge.`,
            6,
            new Map(kept.map((e) => [e.id, "idle" as EntityState])),
            { level: depth + 1, candidates: kept.length },
        );
        step += 1;

        return yield* solve(kept, depth + 1);
    };

    yield frame(
        `Dixon-Rauch-Tarjan on ${vertices.length} vertices, ${edgeList.length} edges – random sampling filters edges level by level.`,
        0,
        new Map(),
        { candidates: edgeList.length },
    );
    step += 1;

    const mst = yield* solve(allEdges, 0);
    const total = mst.reduce((sum, e) => sum + e.w, 0);

    yield frame(
        `Minimum spanning tree: ${mst.length} edges, total weight ${total} – ${mst.map((e) => `${e.u}–${e.v}(${e.w})`).join(", ")}.`,
        7,
        new Map(mst.map((e) => [e.id, "sorted" as EntityState])),
        { candidates: 0, mstWeight: total, mstEdges: mst.length },
    );
}

/** The DRT module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most edges can be ruled out without much work. Take a random sample, build its MST, and compare every other edge with the heaviest edge on the sample-tree path between its endpoints. If the edge is heavier, the cycle property says it can never be in the MST, so throw it away and recurse on the rest.",
        invariants: [
            "Every edge discarded at a level is strictly heavier than the path maximum in the sample MST, so it belongs to no MST.",
            "The sample MST is always kept for the next level.",
            "The true MST is a subset of the surviving edges at every level.",
        ],
        correctness:
            "For an unsampled edge e = (u, v), the sample-tree path from u to v plus e is a cycle. If e is strictly heavier than every edge on that path, it is the unique heaviest edge of the cycle and, by the cycle property, cannot appear in any MST. Discarding it preserves at least one MST. The sample MST edges are kept because the recursive call must still be able to build the true MST. At the base case Kruskal returns an exact MST of the survivors, which contains the true MST.",
        complexityRationale:
            "With sampling probability p = 1/2, the expected number of surviving edges shrinks geometrically per level, and the sample MST has O(V) edges, so the total expected work is linear in E. The path-max queries are O(V) each on the small sample tree, still within the expected linear bound for sparse graphs. Space stores the graph and the recursion's edge subsets.",
        uses: [
            "Linear-time MST in theory",
            "A template for random-sampling filters in graph algorithms",
            "Contrasting randomized speedups with deterministic Kruskal and Prim",
        ],
        references: [
            "Dixon, Rauch, and Tarjan, Verification and Sensitivity Analysis of Minimum Spanning Trees in Linear Time (1992)",
            "Karger, Klein, and Tarjan, A Randomized Linear-Time Algorithm to Find Minimum Spanning Trees (1995)",
        ],
        workedExample:
            "On the 6-vertex graph, a sample of about half the edges forms a small MST. An edge of weight 10 between C and E is discarded when the sample-tree path C–D–E has maximum 8, because 10 is heavier than every edge on that cycle. The surviving graph is nearly a tree, so the next level finishes with Kruskal at total weight 13.",
    },
    id: "dixon-rauch-tarjan-mst",
    name: "Dixon-Rauch-Tarjan MST",
    category: "mst",
    complexity: { time: "O(E) expected", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
        seed: 12345,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with every edge of the graph",
        "if few edges remain, run Kruskal and return its tree",
        "sample each surviving edge independently with probability p",
        "compute the MST of the sampled edges",
        "for each other edge, find the heaviest edge on the sample-tree path between its endpoints",
        "discard the edge when it is heavier than that path maximum",
        "recurse on the sample MST plus every kept edge",
        "done: the final Kruskal tree is the MST",
    ],
};

export default module;

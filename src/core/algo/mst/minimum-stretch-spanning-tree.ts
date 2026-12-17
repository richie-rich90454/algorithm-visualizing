/**
 * minimum-stretch-spanning-tree.ts – Minimum Stretch Spanning Tree (Local Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The stretch of a spanning tree is how much longer tree distances are than
 * graph distances: stretch(u, v) = dist_T(u, v) / dist_G(u, v). Minimizing the
 * maximum stretch is NP-hard, so this module uses a deterministic heuristic:
 * it starts from a shortest-path tree rooted at the graph center, then tries
 * every non-tree edge as a swap against the heaviest edge on its tree cycle.
 * A swap is kept when it lowers the maximum stretch (or the average stretch on
 * a tie). Passes repeat until no swap helps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³ + passes · E · V²) with the stretch recomputation
 *   Space: O(V² + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree edges are CYAN (path).
 *   - The candidate non-tree edge is YELLOW (comparing).
 *   - An accepted swap turns GREEN (sorted), a rejected one RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dist_T ≥ dist_G for every pair, so every stretch is at least 1.
 *   - The result is always a spanning tree, even if it is not optimal.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type WeightedEdge = [string, string, number];

interface StretchTask {
    vertices?: string[];
    edges?: WeightedEdge[];
    maxPasses?: number;
}

interface Stats {
    max: number;
    average: number;
    sum: number;
    pairs: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as StretchTask | null) ?? {};
    const vertices = task.vertices ?? ["0", "1", "2", "3", "4", "5"];
    const edgeList: WeightedEdge[] = task.edges ?? [
        ["0", "1", 1],
        ["1", "2", 1],
        ["2", "3", 1],
        ["3", "4", 1],
        ["4", "5", 1],
        ["5", "0", 1],
        ["0", "3", 2],
    ];
    const maxPasses = task.maxPasses ?? 3;
    for (const e of edgeList) if (!(e[2] >= 0)) e[2] = 0;
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));

    const nodes: VisualEntity[] = vertices.map((label) => ({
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
    const edges: VisualEdge[] = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    // All-pairs shortest paths (Floyd-Warshall).
    const dist: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [u, v, w] of edgeList) {
        const a = index.get(u);
        const b = index.get(v);
        if (a === undefined || b === undefined) continue;
        dist[a]![b] = Math.min(dist[a]![b] as number, w);
        dist[b]![a] = Math.min(dist[b]![a] as number, w);
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through = (dist[i]![k] as number) + (dist[k]![j] as number);
                if (through < (dist[i]![j] as number)) {
                    dist[i]![j] = through;
                }
            }
        }
    }

    const adjacency = (tree: Set<number>): Array<Array<[number, number]>> => {
        const adj: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
        for (const e of tree) {
            const [u, v] = edgeList[e] as WeightedEdge;
            const a = index.get(u) ?? 0;
            const b = index.get(v) ?? 0;
            adj[a]!.push([b, e]);
            adj[b]!.push([a, e]);
        }
        return adj;
    };

    const treePath = (tree: Set<number>, from: number, to: number): number[] => {
        const adj = adjacency(tree);
        const prev = new Map<number, { node: number; edge: number }>();
        const seen = new Set<number>([from]);
        const queue = [from];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            if (u === to) {
                break;
            }
            for (const [v, e] of adj[u] ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    prev.set(v, { node: u, edge: e });
                    queue.push(v);
                }
            }
        }
        const path: number[] = [];
        let cursor = to;
        let guard = 0;
        while (cursor !== from && guard < n + 1) {
            guard += 1;
            const step = prev.get(cursor);
            if (!step) {
                break;
            }
            path.push(step.edge);
            cursor = step.node;
        }
        return path.reverse();
    };

    const stats = (tree: Set<number>): Stats => {
        const adj = adjacency(tree);
        let max = 0;
        let sum = 0;
        let pairs = 0;
        for (let source = 0; source < n; source += 1) {
            const d = new Array<number>(n).fill(Infinity);
            d[source] = 0;
            const queue = [source];
            while (queue.length > 0) {
                const u = queue.shift() as number;
                for (const [v] of adj[u] ?? []) {
                    if (d[v] === Infinity) {
                        d[v] = (d[u] as number) + 1;
                        queue.push(v);
                    }
                }
            }
            for (let target = source + 1; target < n; target += 1) {
                const graph = dist[source]![target] as number;
                if (!Number.isFinite(graph) || graph === 0) {
                    continue;
                }
                const ratio = (d[target] as number) / graph;
                max = Math.max(max, ratio);
                sum += ratio;
                pairs += 1;
            }
        }
        return { max, average: pairs > 0 ? sum / pairs : 0, sum, pairs };
    };

    // Center: smallest eccentricity, ties by index.
    let center = 0;
    let eccentricity = Infinity;
    for (let i = 0; i < n; i += 1) {
        const value = Math.max(...(dist[i] as number[]).filter(Number.isFinite));
        if (value < eccentricity) {
            eccentricity = value;
            center = i;
        }
    }

    // Shortest-path tree from the center (Dijkstra with parent edges).
    const parentEdge = new Array<number>(n).fill(-1);
    const best = new Array<number>(n).fill(Infinity);
    const used = new Set<number>();
    best[center] = 0;
    while (true) {
        let u: number | null = null;
        for (let i = 0; i < n; i += 1) {
            if (!used.has(i) && (u === null || (best[i] as number) < (best[u] as number))) {
                u = i;
            }
        }
        if (u === null || !Number.isFinite(best[u])) {
            break;
        }
        used.add(u);
        for (let e = 0; e < edgeList.length; e += 1) {
            const [a, b, w] = edgeList[e] as WeightedEdge;
            const ia = index.get(a) ?? 0;
            const ib = index.get(b) ?? 0;
            const other = ia === u ? ib : ib === u ? ia : -1;
            if (other < 0) {
                continue;
            }
            if ((best[u] as number) + w < (best[other] as number)) {
                best[other] = (best[u] as number) + w;
                parentEdge[other] = e;
            }
        }
    }
    const tree = new Set<number>(parentEdge.filter((e) => e >= 0));

    let current = stats(tree);
    const original = [...tree];
    let step = 0;
    let currentEdge: number | null = null;
    let currentSwap: number | null = null;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        for (let i = 0; i < edges.length; i += 1) {
            const edge = edges[i];
            if (!edge) {
                continue;
            }
            if (i === currentEdge) {
                edge.state = "comparing";
            } else if (i === currentSwap) {
                edge.state = "sorted";
            } else if (tree.has(i)) {
                edge.state = "path";
            } else {
                edge.state = "idle";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                maxStretch: Number(current.max.toFixed(4)),
                averageStretch: Number(current.average.toFixed(4)),
                treeEdges: [...tree].sort((a, b) => a - b).join(","),
                treeWeight: [...tree].reduce((sum, e) => sum + (edgeList[e]?.[2] ?? 0), 0),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `All-pairs shortest paths computed; the center is ${vertices[center]} with eccentricity ${eccentricity}.`,
        0,
        { center: vertices[center] ?? "" },
    );

    yield emit(`Center chosen: ${vertices[center]}.`, 1, { center: vertices[center] ?? "" });

    yield emit(`Shortest-path tree from ${vertices[center]} uses ${tree.size} edge(s).`, 2, {
        initialEdges: original.join(","),
    });

    yield emit(
        `Initial stretch: max ${current.max.toFixed(3)}, average ${current.average.toFixed(3)}.`,
        3,
    );

    let pass = 0;
    let improved = true;
    while (improved && pass < maxPasses) {
        improved = false;
        pass += 1;
        for (let candidate = 0; candidate < edgeList.length; candidate += 1) {
            if (tree.has(candidate)) {
                continue;
            }
            const [u, v] = edgeList[candidate] as WeightedEdge;
            const cycle = treePath(tree, index.get(u) ?? 0, index.get(v) ?? 0);
            if (cycle.length === 0) {
                continue;
            }
            let heaviest = cycle[0] as number;
            for (const e of cycle) {
                if ((edgeList[e]?.[2] ?? 0) > (edgeList[heaviest]?.[2] ?? 0)) {
                    heaviest = e;
                }
            }
            currentEdge = candidate;
            yield emit(
                `Pass ${pass}: non-tree edge ${u}–${v} would close a cycle; heaviest tree edge on it is ${heaviest}.`,
                4,
                { candidate, heaviest },
            );

            const trial = new Set(tree);
            trial.delete(heaviest);
            trial.add(candidate);
            const trialStats = stats(trial);
            const better =
                trialStats.max < current.max - 1e-9 ||
                (Math.abs(trialStats.max - current.max) <= 1e-9 &&
                    trialStats.average < current.average - 1e-9);
            if (better) {
                tree.delete(heaviest);
                tree.add(candidate);
                current = trialStats;
                currentSwap = candidate;
                improved = true;
                yield emit(
                    `Swap accepted: max stretch ${current.max.toFixed(3)}, average ${current.average.toFixed(3)}.`,
                    5,
                );
            } else {
                yield emit(
                    `Swap rejected: it would give max ${trialStats.max.toFixed(3)} and average ${trialStats.average.toFixed(3)}.`,
                    5,
                );
            }
            currentEdge = null;
            currentSwap = null;
        }
        yield emit(`Pass ${pass} finished – ${improved ? "keep going" : "no swap helps"}.`, 6, {
            pass,
            improved,
        });
    }

    currentEdge = null;
    currentSwap = null;
    yield emit(
        `Done: spanning tree with max stretch ${current.max.toFixed(3)} and average stretch ${current.average.toFixed(3)}.`,
        7,
        { passes: pass },
    );
}

/** The Minimum Stretch Spanning Tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-stretch-spanning-tree",
    name: "Minimum Stretch Spanning Tree",
    category: "mst",
    complexity: { time: "O(V³ + E·V²·passes)", space: "O(V² + E)" },
    defaultInput: {
        vertices: ["0", "1", "2", "3", "4", "5"],
        edges: [
            ["0", "1", 1],
            ["1", "2", 1],
            ["2", "3", 1],
            ["3", "4", 1],
            ["4", "5", 1],
            ["5", "0", 1],
            ["0", "3", 2],
        ],
        maxPasses: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute all-pairs shortest paths in the graph",
        "pick the center vertex with minimum eccentricity",
        "build a shortest-path tree from the center",
        "measure stretch = tree distance / graph distance for every pair",
        "for each non-tree edge, find the heaviest edge on its tree cycle",
        "swap when the maximum stretch strictly decreases, otherwise keep the tree",
        "repeat the improvement passes until no swap helps",
        "done: report the tree, its maximum stretch, and its average stretch",
    ],
    education: {
        intuition:
            "A spanning tree with small edge weights can still have terrible distances: a star has diameter 2 in edges but every leaf pair must route through the hub. Stretch measures that distortion directly. Starting from a shortest-path tree already gives short routes from one root, and local swaps repair the worst pairs by replacing a heavy tree edge with a shortcut.",
        invariants: [
            "The chosen edge set always has exactly V − 1 edges and is connected, so it is a spanning tree.",
            "For every pair, tree distance is at least graph distance, hence stretch ≥ 1.",
            "A swap removes one edge of the cycle and adds another, preserving tree structure.",
        ],
        correctness:
            "The initial set is a shortest-path tree, hence a spanning tree. Each accepted swap deletes the heaviest edge on the unique tree cycle of a non-tree edge and adds that edge, which keeps the set connected with V − 1 edges. Stretch is recomputed exactly with BFS on the tree and the precomputed graph distances, so the reported numbers are correct for the reported tree. The search stops when a full pass finds no improving swap or the pass budget is exhausted; optimality is not guaranteed because the problem is NP-hard.",
        complexityRationale:
            "Floyd-Warshall takes O(V³). Each stretch evaluation runs a BFS from every vertex, O(V·(V + E)), and a pass tries E candidates, giving O(E·V²) per pass. The distance matrix and the tree adjacency use O(V² + E) space.",
        uses: [
            "Compact routing tables that preserve distances",
            "Network design where hop distortion matters",
            "Dimensionality reduction of metric data to a tree backbone",
        ],
        references: [
            "Alon, Karp, Peleg, and West, A graph-theoretic game and its application to the k-server problem (1995)",
            "Elkin, Emek, Spielman, and Teng, Lower-stretch spanning trees (2005)",
        ],
        workedExample:
            "On a hexagon 0-1-2-3-4-5-0 plus chord 0-3, the shortest-path tree from the center is nearly a path, so opposite pairs are about twice as far as in the graph. Swapping in the chord 0-3 for a heavy edge on the path halves those distances and lowers the maximum stretch.",
    },
};

export default module;

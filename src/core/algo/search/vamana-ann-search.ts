/**
 * vamana-ann-search.ts - Vamana Graph ANN Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Vamana builds a navigable proximity graph for approximate nearest-neighbor
 * search. It starts from a bounded-degree graph, then improves every node by
 * running a greedy beam search for that node and pruning the visited set with
 * the robust-prune rule: a closer neighbor discards a farther one unless the
 * farther point is much farther from the closer one than from the query node,
 * controlled by alpha. Two passes, alpha = 1 and alpha > 1, produce a graph
 * that is both well connected and easy to navigate. A query then runs the same
 * greedy beam search from the medoid and returns the k closest points found.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * L * R) for the two construction passes, O(L * R) per query
 *   Space: O(n * R) for the graph plus O(L) for the beam
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The point being processed is PURPLE (pivot).
 *   - Its selected neighbors are PINK (highlight).
 *   - Visited nodes during a search are BLUE (visited).
 *   - The current candidate is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Approximate: recall grows with the beam size L.
 *   - Bounded degree R keeps the graph small and disk friendly.
 *   - alpha > 1 in the second pass fills holes that greedy pruning leaves.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface VamanaTask {
    points?: number[][];
    query?: number[];
    R?: number;
    L?: number;
    alpha?: number;
    k?: number;
}

const DEFAULT_TASK: VamanaTask = {
    points: [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [5, 5],
        [6, 5],
        [5, 6],
        [6, 6],
    ],
    query: [5.2, 5.1],
    R: 3,
    L: 4,
    alpha: 1.2,
    k: 2,
};

function dist(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        const delta = (a[i] as number) - (b[i] as number);
        sum += delta * delta;
    }
    return Math.sqrt(sum);
}

/**
 * Build one node per point; positions are supplied by the graph layout.
 *
 * @param points The points being indexed.
 * @param states Optional node -> state overrides.
 */
function makeNodes(
    points: number[][],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return points.map((point, index) => ({
        id: `node-s${index}`,
        type: "node" as const,
        label: `s${index}`,
        value: index,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, px: point[0] ?? 0, py: point[1] ?? 0 },
    }));
}

/**
 * The Vamana generator.
 *
 * @param input Points, a query, and the degree, beam, alpha, and k parameters.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VamanaTask | null) ?? DEFAULT_TASK;
    const points =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.filter((point) => Array.isArray(point) && point.length > 0)
            : (DEFAULT_TASK.points as number[][]);
    const n = points.length;
    const query =
        Array.isArray(task.query) && task.query.length > 0
            ? task.query
            : (DEFAULT_TASK.query as number[]);
    const R =
        typeof task.R === "number" && task.R >= 1 ? Math.min(Math.floor(task.R), n - 1 || 1) : 3;
    const L = typeof task.L === "number" && task.L >= 1 ? Math.floor(task.L) : 4;
    const alphaMax = typeof task.alpha === "number" && task.alpha >= 1 ? task.alpha : 1.2;
    const k = typeof task.k === "number" && task.k >= 1 ? Math.min(Math.floor(task.k), n) : 2;

    let step = 0;

    const graph: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const edges: VisualEdge[] = [];
        for (let from = 0; from < n; from += 1) {
            for (const to of [...(graph[from] as Set<number>)].sort((a, b) => a - b)) {
                edges.push({
                    id: `edge-${from}-${to}`,
                    sourceId: `node-s${from}`,
                    targetId: `node-s${to}`,
                    label: "",
                    state: states.get(from) === "pivot" ? "comparing" : "idle",
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step,
            entities: makeNodes(points, states),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { R, L, alpha: alphaMax, k, query: query.join(","), ...extra },
        };
    };

    // Deterministic bounded-degree starting graph: each point links to its next
    // R neighbors on a ring.
    for (let from = 0; from < n; from += 1) {
        for (let offset = 1; offset <= R; offset += 1) {
            const to = (from + offset) % n;
            if (to !== from) {
                graph[from]?.add(to);
                graph[to]?.add(from);
            }
        }
    }

    // The medoid is the point closest to the centroid in total distance.
    let medoid = 0;
    let medoidCost = Number.POSITIVE_INFINITY;
    for (let index = 0; index < n; index += 1) {
        let cost = 0;
        for (let other = 0; other < n; other += 1) {
            cost += dist(points[index] as number[], points[other] as number[]);
        }
        if (cost < medoidCost) {
            medoidCost = cost;
            medoid = index;
        }
    }

    yield frame(
        new Map([[medoid, "active"]]),
        `Starting graph has degree ≤ ${R}; medoid is s${medoid}.`,
        0,
        { medoid },
    );
    step += 1;

    // Deterministic shuffle for the construction order.
    let seed = 987654321;
    const rand = (): number => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed;
    };
    const order = Array.from({ length: n }, (_, index) => index);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = rand() % (i + 1);
        const temp = order[i] as number;
        order[i] = order[j] as number;
        order[j] = temp;
    }

    const worstOf = (results: Array<{ node: number; d: number }>): number =>
        results.reduce((worst, entry) => Math.max(worst, entry.d), Number.NEGATIVE_INFINITY);

    /** Greedy beam search from the medoid toward `target`, keeping L results. */
    const greedySearch = (target: number[], beam: number): number[] => {
        const visited = new Set<number>([medoid]);
        const start = { node: medoid, d: dist(points[medoid] as number[], target) };
        const candidates = [start];
        const results = [start];
        while (candidates.length > 0) {
            candidates.sort((a, b) => a.d - b.d || a.node - b.node);
            const current = candidates.shift() as { node: number; d: number };
            if (results.length >= beam && current.d > worstOf(results)) {
                break;
            }
            for (const neighbor of [...(graph[current.node] as Set<number>)].sort(
                (a, b) => a - b,
            )) {
                if (visited.has(neighbor)) {
                    continue;
                }
                visited.add(neighbor);
                const d = dist(points[neighbor] as number[], target);
                if (results.length < beam || d < worstOf(results)) {
                    candidates.push({ node: neighbor, d });
                    results.push({ node: neighbor, d });
                    results.sort((a, b) => a.d - b.d || a.node - b.node);
                    if (results.length > beam) {
                        results.pop();
                    }
                }
            }
        }
        return [...new Set([...results.map((entry) => entry.node)])];
    };

    /** Robust prune: keep at most R diverse neighbors from the candidate set. */
    const robustPrune = (
        p: number,
        candidates: number[],
        alpha: number,
        degree: number,
    ): number[] => {
        const sorted = candidates
            .filter((candidate) => candidate !== p)
            .map((candidate) => ({
                node: candidate,
                d: dist(points[p] as number[], points[candidate] as number[]),
            }))
            .sort((a, b) => a.d - b.d || a.node - b.node);
        const kept: number[] = [];
        while (sorted.length > 0 && kept.length < degree) {
            const first = sorted.shift() as { node: number; d: number };
            kept.push(first.node);
            for (let index = sorted.length - 1; index >= 0; index -= 1) {
                const candidate = sorted[index] as { node: number; d: number };
                if (
                    alpha *
                        dist(points[first.node] as number[], points[candidate.node] as number[]) <=
                    candidate.d
                ) {
                    sorted.splice(index, 1);
                }
            }
        }
        return kept;
    };

    for (const passAlpha of [1, alphaMax]) {
        yield frame(new Map(), `Construction pass with α = ${passAlpha}.`, 1, { passAlpha });
        step += 1;

        for (const p of order) {
            const visited = greedySearch(points[p] as number[], L);
            yield frame(
                new Map([[p, "active"]]),
                `Greedy search for s${p} visited ${visited.length} candidate(s).`,
                2,
                {
                    p,
                    candidates: visited.join(","),
                },
            );
            step += 1;

            const pruned = robustPrune(p, visited, passAlpha, R);
            graph[p] = new Set(pruned);
            const pruneStates = new Map<number, EntityState>([[p, "pivot"]]);
            for (const neighbor of pruned) {
                pruneStates.set(neighbor, "highlight");
            }
            yield frame(
                pruneStates,
                `robustPrune keeps ${pruned.length} neighbor(s) for s${p}.`,
                3,
                {
                    p,
                    neighbors: pruned.join(","),
                },
            );
            step += 1;

            for (const neighbor of pruned) {
                (graph[neighbor] as Set<number>).add(p);
                if ((graph[neighbor] as Set<number>).size > R) {
                    graph[neighbor] = new Set(
                        robustPrune(neighbor, [...(graph[neighbor] as Set<number>)], passAlpha, R),
                    );
                }
            }
            const reverseStates = new Map<number, EntityState>([[p, "active"]]);
            for (const neighbor of pruned) {
                reverseStates.set(neighbor, "visited");
            }
            yield frame(
                reverseStates,
                `Reverse edges from s${p} added; any overfull node was pruned back to ${R}.`,
                4,
                {
                    p,
                },
            );
            step += 1;
        }
    }

    // Query phase: the same greedy beam search, visualized.
    const visited = new Set<number>([medoid]);
    const startEntry = { node: medoid, d: dist(points[medoid] as number[], query) };
    const candidates = [startEntry];
    const results = [startEntry];

    yield frame(new Map([[medoid, "active"]]), `Query starts at medoid s${medoid}.`, 5, { medoid });
    step += 1;

    while (candidates.length > 0) {
        candidates.sort((a, b) => a.d - b.d || a.node - b.node);
        const current = candidates.shift() as { node: number; d: number };

        yield frame(
            new Map([[current.node, "comparing"]]),
            `Pop s${current.node} at distance ${current.d.toFixed(3)}.`,
            6,
            {
                current: current.node,
                distance: Number(current.d.toFixed(3)),
            },
        );
        step += 1;

        if (results.length >= L && current.d > worstOf(results)) {
            break;
        }

        const states = new Map<number, EntityState>();
        for (const node of visited) {
            states.set(node, "visited");
        }
        states.set(current.node, "comparing");
        let expanded = 0;
        for (const neighbor of [...(graph[current.node] as Set<number>)].sort((a, b) => a - b)) {
            if (visited.has(neighbor)) {
                continue;
            }
            visited.add(neighbor);
            expanded += 1;
            const d = dist(points[neighbor] as number[], query);
            if (results.length < L || d < worstOf(results)) {
                candidates.push({ node: neighbor, d });
                results.push({ node: neighbor, d });
                results.sort((a, b) => a.d - b.d || a.node - b.node);
                if (results.length > L) {
                    results.pop();
                }
                states.set(neighbor, "highlight");
            }
        }
        yield frame(
            states,
            `Expanded ${expanded} new neighbor(s); beam holds ${results.length} of ${L}.`,
            7,
            {
                beam: results.map((entry) => entry.node).join(","),
            },
        );
        step += 1;
    }

    const answer = results
        .slice()
        .sort((a, b) => a.d - b.d || a.node - b.node)
        .slice(0, k)
        .map((entry) => entry.node);
    const finalStates = new Map<number, EntityState>();
    for (const node of answer) {
        finalStates.set(node, "sorted");
    }
    yield frame(
        finalStates,
        `Returned ${answer.length} approximate nearest neighbor(s): ${answer.join(", ")}.`,
        8,
        {
            answer: answer.join(","),
        },
    );
}

/** The Vamana module, registered with the engine. */
const module: AlgorithmModule = {
    id: "vamana-ann-search",
    name: "Vamana Graph ANN Search",
    category: "searching",
    complexity: { time: "O(n · L · R) build, O(L · R) query", space: "O(n · R)" },
    defaultInput: DEFAULT_TASK,
    visualType: "graph",
    run,
    pseudocode: [
        "G ← R-regular graph; medoid ← point nearest the centroid",
        "for α in [1, α_max]: for each p in a random order:",
        "V ← greedy search from the medoid for p (keep L closest)",
        "G[p] ← robustPrune(p, V, α, R)",
        "for each q in G[p]: add p to G[q]; prune G[q] if over degree R",
        "query q: start the beam at the medoid",
        "pop the closest candidate c; stop when c is farther than the L-th best",
        "for each unvisited neighbor u of c: add u to the beam and trim to L",
        "done: return the k closest results",
    ],
    education: {
        intuition:
            "Build a road map where every point keeps a few well-spread neighbors. To improve a point's neighborhood, search the map for that point, then keep only neighbors that are not easily reachable through an even closer one. A second pass with alpha > 1 keeps some longer edges so the map stays connected across clusters. A query is then just a greedy walk with a small beam.",
        invariants: [
            "Every node has out-degree at most R after pruning.",
            "robustPrune never keeps a candidate that is dominated by a closer kept neighbor unless the geometric test allows it.",
            "The beam always contains the L closest nodes seen so far during a search.",
        ],
        correctness:
            "The graph construction does not change the set of points, only the edges between them. The query is a best-first search with a beam bound, so it always returns nodes that were actually reached and always terminates when the closest candidate cannot beat the L-th best. The result is therefore a valid approximate k-NN answer; exactness is recovered when L is at least the number of reachable nodes, because then the beam never prunes a candidate.",
        complexityRationale:
            "Each construction pass runs n greedy searches of O(L * R) edge relaxations, plus pruning of the candidate set, giving O(n * L * R) per pass and two passes. A query repeats the same beam search once, O(L * R). The graph stores at most n * R directed edges and the beam stores L entries.",
        uses: [
            "Billion-scale vector search on a single machine (DiskANN)",
            "Retrieval and recommendation over embeddings",
            "Any metric-space index where distances are cheap but exhaustive scans are not",
        ],
        references: [
            "S. Subramanya et al., DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node, NeurIPS 2019",
            "Y. Malkov and D. Yashunin, HNSW: Efficient and robust approximate nearest neighbor search, IEEE TPAMI 2018",
        ],
        workedExample:
            "With two clusters {(0,0),(1,0),(0,1),(1,1)} and {(5,5),(6,5),(5,6),(6,6)}, a query at (5.2,5.1) starts at the medoid, walks into the far cluster, and the robust-pruned edges keep the beam from wandering back into the near cluster.",
    },
};

export default module;

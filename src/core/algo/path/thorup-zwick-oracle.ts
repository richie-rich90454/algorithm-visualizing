/**
 * thorup-zwick-oracle.ts – Thorup-Zwick Approximate Distance Oracle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A (2k−1)-approximate distance oracle answers distance queries from a compact
 * label without running a search. The construction samples nested landmark
 * sets:
 *
 *   A₀ = V,  A_i ⊆ A_{i−1} with each vertex kept with probability n^(−1/k),
 *   A_k = ∅
 *
 * For every vertex v and level i, p_i(v) is v's closest landmark in A_i and
 * d_i(v) is that distance. The bunch of v collects every landmark w ∈ A_i \ A_{i+1}
 * that is closer to v than v's nearest A_{i+1} landmark.
 *
 * A query walks w from one endpoint and alternates the endpoints, climbing
 * levels until w lands in the other endpoint's bunch, then returns
 * d(w,u) + d(w,v). The triangle inequality gives the 2k−1 stretch, and the
 * expected bunch size is O(k·n^(1/k)), so the whole label is small.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Preprocessing: O(k·m·n^(1/k)) expected
 *   Space:         O(k·n^(1+1/k))
 *   Query:         O(k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Landmarks of the current level are VISITED (blue).
 *   - The bunch being built is HIGHLIGHTED (purple).
 *   - The current query landmark is PIVOT (orange).
 *   - The final estimate is reported next to the true distance.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The estimate never underestimates a true distance.
 *   - Its stretch is at most 2k−1.
 *   - k = 1 degenerates to the full distance matrix (exact answers).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * A tiny deterministic PRNG (mulberry32).
 *
 * @param seed The starting state.
 * @returns A function producing floats in [0, 1).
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

/**
 * The Thorup-Zwick generator.
 *
 * @param input `{ graph, k, seed, queries }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            k?: number;
            seed?: number;
            queries?: Array<[string, string]>;
        } | null) ?? {};
    const graph = task.graph ?? {
        A: [
            ["B", 1],
            ["C", 3],
        ],
        B: [
            ["A", 1],
            ["C", 1],
            ["D", 4],
        ],
        C: [
            ["A", 3],
            ["B", 1],
            ["D", 1],
            ["E", 5],
        ],
        D: [
            ["B", 4],
            ["C", 1],
            ["E", 2],
            ["F", 6],
        ],
        E: [
            ["C", 5],
            ["D", 2],
            ["F", 1],
        ],
        F: [
            ["D", 6],
            ["E", 1],
        ],
    };
    const vertices = Object.keys(graph).sort();
    const n = vertices.length;
    const k = Math.max(1, Math.min(4, task.k ?? 2));
    const seed = task.seed ?? 7;
    const queries = task.queries ?? [
        ["A", "F"],
        ["E", "A"],
        ["A", "D"],
    ];

    // Undirected adjacency with the smallest weight per pair.
    const neighborMap = new Map<string, Map<string, number>>();
    for (const vertex of vertices) neighborMap.set(vertex, new Map());
    for (const [u, list] of Object.entries(graph)) {
        for (const [v, weight] of list) {
            if (!neighborMap.has(v)) neighborMap.set(v, new Map());
            const uv = neighborMap.get(u) as Map<string, number>;
            const vu = neighborMap.get(v) as Map<string, number>;
            uv.set(v, Math.min(uv.get(v) ?? Infinity, weight));
            vu.set(u, Math.min(vu.get(u) ?? Infinity, weight));
        }
    }
    const allVertices = [...neighborMap.keys()].sort();

    const dijkstra = (source: string): Map<string, number> => {
        const dist = new Map<string, number>(allVertices.map((v) => [v, Infinity]));
        dist.set(source, 0);
        const done = new Set<string>();
        while (done.size < allVertices.length) {
            let best: string | null = null;
            let bestDist = Infinity;
            for (const v of allVertices) {
                if (!done.has(v) && (dist.get(v) ?? Infinity) < bestDist) {
                    best = v;
                    bestDist = dist.get(v) ?? Infinity;
                }
            }
            if (best === null) break;
            done.add(best);
            for (const [next, weight] of neighborMap.get(best) ?? []) {
                const candidate = bestDist + weight;
                if (candidate < (dist.get(next) ?? Infinity)) dist.set(next, candidate);
            }
        }
        return dist;
    };

    const distances = new Map<string, Map<string, number>>();
    for (const vertex of allVertices) distances.set(vertex, dijkstra(vertex));
    const dist = (a: string, b: string): number => distances.get(a)?.get(b) ?? Infinity;

    // Nested landmark sets.
    const levels: string[][] = [allVertices];
    const rng = mulberry32(seed);
    const probability = Math.pow(allVertices.length || 1, -1 / k);
    for (let i = 1; i <= k; i += 1) {
        const previous = levels[i - 1] ?? [];
        if (i === k) {
            levels.push([]);
        } else {
            const sampled = previous.filter(() => rng() < probability);
            // Keep every level nonempty so nesting and the query loop hold.
            levels.push(sampled.length > 0 ? sampled : previous.slice(0, 1));
        }
    }

    const levelSets = levels.map((level) => new Set(level));
    const closest: Array<Map<string, string>> = [];
    const closestDist: Array<Map<string, number>> = [];
    for (let i = 0; i < k; i += 1) {
        const map = new Map<string, string>();
        const distMap = new Map<string, number>();
        for (const v of allVertices) {
            let best: string | null = null;
            let bestDist = Infinity;
            for (const w of levels[i] ?? []) {
                const d = dist(v, w);
                if (d < bestDist || (d === bestDist && best !== null && w < best)) {
                    bestDist = d;
                    best = w;
                }
            }
            if (best !== null) {
                map.set(v, best);
                distMap.set(v, bestDist);
            }
        }
        closest.push(map);
        closestDist.push(distMap);
    }
    const bunch = new Map<string, Set<string>>();
    for (const v of allVertices) {
        const set = new Set<string>();
        for (let i = 0; i < k; i += 1) {
            const nextDist = closestDist[i + 1]?.get(v) ?? Infinity;
            const inAi = levelSets[i] ?? new Set<string>();
            const inNext = levelSets[i + 1] ?? new Set<string>();
            for (const w of inAi) {
                if (inNext.has(w)) continue;
                if (dist(v, w) < nextDist) set.add(w);
            }
        }
        bunch.set(v, set);
    }

    let step = 0;

    interface Highlight {
        level?: number;
        bunchOf?: string;
        pivot?: string;
        query?: [string, string];
        estimate?: number;
        trueDistance?: number;
    }

    const nodes: VisualEntity[] = allVertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = [];
    for (const [u, neighbors] of neighborMap) {
        for (const [v, weight] of neighbors) {
            if (u < v) {
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: String(weight),
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const frame = (description: string, line: number, highlight: Highlight): VisualFrame => {
        const levelSet = highlight.level !== undefined ? levelSets[highlight.level] ?? new Set<string>() : null;
        const bunchSet = highlight.bunchOf !== undefined ? bunch.get(highlight.bunchOf) ?? new Set<string>() : null;
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (levelSet?.has(label)) state = "visited";
            if (bunchSet?.has(label)) state = "highlight";
            if (highlight.pivot === label) state = "pivot";
            return { ...node, state };
        });
        const drawn = edges.map((edge) => {
            const source = edge.sourceId.slice("node-".length);
            const target = edge.targetId.slice("node-".length);
            let state: EntityState = "idle";
            if (
                highlight.query &&
                ((highlight.query[0] === source && highlight.query[1] === target) ||
                    (highlight.query[0] === target && highlight.query[1] === source))
            ) {
                state = "path";
            }
            return { ...edge, state };
        });
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities,
            edges: drawn,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                k,
                levels: levels.map((level) => level.join(",")),
                bunchSize: highlight.bunchOf !== undefined ? (bunch.get(highlight.bunchOf)?.size ?? 0) : 0,
                query: highlight.query ? `${highlight.query[0]}-${highlight.query[1]}` : "",
                estimate: highlight.estimate ?? -1,
                trueDistance: highlight.trueDistance ?? -1,
                stretch:
                    highlight.trueDistance && highlight.trueDistance > 0
                        ? Number(((highlight.estimate ?? 0) / highlight.trueDistance).toFixed(2))
                        : 0,
            },
        };
    };

    yield frame(
        `${allVertices.length} vertices, k = ${k}: the oracle stores O(k·n^(1+1/k)) labels.`,
        0,
        {},
    );

    for (let i = 1; i < k; i += 1) {
        yield frame(
            `Level ${i}: sampled ${levels[i]?.length ?? 0} landmark(s) {${(levels[i] ?? []).join(", ")}} from level ${i - 1}.`,
            1,
            { level: i },
        );
    }

    for (let i = 1; i < k; i += 1) {
        yield frame(
            `Closest level-${i} landmark: ${allVertices
                .map((v) => `${v}→${closest[i]?.get(v) ?? "∅"}(${closestDist[i]?.get(v) ?? "∞"})`)
                .join(", ")}.`,
            2,
            { level: i },
        );
    }

    for (const v of allVertices) {
        yield frame(
            `Bunch of ${v}: {${[...(bunch.get(v) ?? [])].join(", ")}} – landmarks closer than the next level's nearest.`,
            3,
            { bunchOf: v },
        );
    }

    for (const [from, to] of queries) {
        let u = from;
        let v = to;
        let w = u;
        let level = 0;
        let guard = 0;
        const trueDistance = dist(from, to);
        yield frame(`Query ${from} → ${to}: start with w = ${w} at level 0.`, 4, {
            query: [from, to],
            pivot: w,
        });
        while (!(bunch.get(v)?.has(w) ?? false) && guard < k + 1) {
            guard += 1;
            yield frame(
                `${w} is not in the bunch of ${v}; climb one level and swap the endpoints.`,
                5,
                { query: [from, to], pivot: w },
            );
            level += 1;
            [u, v] = [v, u];
            const next = closest[level]?.get(u);
            if (next === undefined) break;
            w = next;
            yield frame(`Level ${level}: w = p_${level}(${u}) = ${w}.`, 6, {
                query: [from, to],
                pivot: w,
            });
        }
        const estimate = dist(w, u) + dist(w, v);
        yield frame(
            `Answer ${estimate} for ${from} → ${to} (true ${trueDistance}, stretch ${trueDistance > 0 ? (estimate / trueDistance).toFixed(2) : "1"}).`,
            7,
            { query: [from, to], estimate, trueDistance, pivot: w },
        );
    }

    yield frame("Done: every query answered from the stored labels.", 7, {});
}

/** The Thorup-Zwick module, registered with the engine. */
const module: AlgorithmModule = {
    id: "thorup-zwick-oracle",
    name: "Thorup-Zwick Distance Oracle",
    category: "shortest-path",
    complexity: { time: "O(k·m·n^(1/k)) preprocess, O(k) query", space: "O(k·n^(1+1/k))" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["C", 3],
            ],
            B: [
                ["A", 1],
                ["C", 1],
                ["D", 4],
            ],
            C: [
                ["A", 3],
                ["B", 1],
                ["D", 1],
                ["E", 5],
            ],
            D: [
                ["B", 4],
                ["C", 1],
                ["E", 2],
                ["F", 6],
            ],
            E: [
                ["C", 5],
                ["D", 2],
                ["F", 1],
            ],
            F: [
                ["D", 6],
                ["E", 1],
            ],
        },
        k: 2,
        seed: 7,
        queries: [
            ["A", "F"],
            ["E", "A"],
            ["A", "D"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set A[0] ← V, sample A[i] from A[i-1], and A[k] ← empty",
        "compute all distances from every vertex (preprocessing)",
        "for each vertex v and level i: p[i][v] ← closest vertex of A[i], d[i][v] ← its distance",
        "bunch[v] ← { w ∈ A[i] \\ A[i+1] : dist(v,w) < dist(v, A[i+1]) }",
        "query(u, v): w ← u, i ← 0",
        "while w is not in bunch[v]:",
        "i ← i + 1; swap u and v; w ← p[i][u]",
        "done: return dist(w,u) + dist(w,v)",
    ],
    education: {
        intuition:
            "Store just enough landmarks that any two vertices share one nearby. The nested samples shrink geometrically, so level i has n^(1−i/k) landmarks. Each vertex keeps only the landmarks that are closer than the next level's nearest one, which bounds the label size. A query climbs levels from one endpoint until it hits a landmark stored at the other endpoint, and the triangle inequality bounds the error.",
        invariants: [
            "A_0 = V and A_{i+1} ⊆ A_i, with A_k = ∅.",
            "d_i(v) = dist(v, A_i) is nondecreasing in i.",
            "A_{k-1} ⊆ B(v) for every vertex v, so the query loop terminates.",
        ],
        correctness:
            "The returned value is dist(w,u) + dist(w,v) for a real vertex w, so it is at least the true distance by the triangle inequality. For the upper bound, each loop iteration swaps endpoints and increases dist(w,u) by at most the query distance δ; after at most k−1 iterations dist(w,u) ≤ (k−1)δ and dist(w,v) ≤ kδ, giving at most (2k−1)δ.",
        complexityRationale:
            "Each level costs O(m) to compute closest landmarks, and there are k levels, so preprocessing is O(k·m·n^(1/k)) in expectation. The expected bunch size is O(k·n^(1/k)), so the labels total O(k·n^(1+1/k)) space. A query climbs at most k levels with O(1) work each.",
        uses: [
            "Constant-time distance estimates in routing and navigation",
            "Graph embeddings and spanner construction",
            "Compact indexes for large road and social networks",
        ],
        references: [
            "M. Thorup and U. Zwick, \"Approximate Distance Oracles\", Journal of the ACM, 2005",
            "M. Thorup and U. Zwick, \"Compact Routing Schemes\", SPAA 2001",
        ],
        workedExample:
            "With k = 2 and landmarks A_1 = {B, D}, the bunch of A contains B if B is closer than A's nearest level-2 landmark (there is none, so all of A_1) plus vertices closer than A's nearest A_1 vertex. Querying A → F climbs from A to level 1, swaps to F, and finds a shared landmark, returning a distance at most 3 times the true one.",
    },
};

export default module;

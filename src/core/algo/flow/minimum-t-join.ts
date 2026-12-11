/**
 * minimum-t-join.ts – Minimum T-Join
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an undirected weighted graph and an even-size terminal set T, a
 * T-join is an edge subset whose odd-degree vertices are exactly T. The
 * minimum T-join is the cheapest such subset. It is the parity-constrained
 * sibling of the matching problem and the core of route inspection.
 *
 * The classic reduction is:
 *
 *   1. Compute shortest-path distances between terminals.
 *   2. Find a minimum perfect matching on T using those distances.
 *   3. Take the symmetric difference of the shortest paths of matched pairs.
 *
 * The symmetric difference is what gives every terminal odd degree and every
 * other vertex even degree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|T|·V² + 2^|T|·|T|²) – one Dijkstra per terminal plus subset DP
 *   Space: O(V + E + 2^|T|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Terminals are PINK (highlight).
 *   - The path being toggled is BLUE (active).
 *   - Final T-join edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exists exactly when every connected component contains an even number
 *     of terminals.
 *   - Minimum T-join = minimum perfect matching on the terminal metric
 *     closure, which is why matching algorithms solve it.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Edge = [string, string, number];

/** Build node entities with optional state overrides. */
function makeNodes(
    vertices: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
}

/** Build undirected edge entities with optional state overrides. */
function makeEdges(
    edges: Edge[],
    states: Map<number, EntityState> = new Map(),
): VisualEdge[] {
    return edges.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: states.get(index) ?? "idle",
        directed: false,
    }));
}

/** Plain O(V²) Dijkstra returning distances and predecessor edge indices. */
function dijkstra(
    source: string,
    vertices: string[],
    adjacency: Map<string, Array<[string, number, number]>>,
): { dist: Map<string, number>; prevEdge: Map<string, number> } {
    const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
    const prevEdge = new Map<string, number>();
    const settled = new Set<string>();
    dist.set(source, 0);

    for (;;) {
        let bestVertex: string | null = null;
        let bestDistance = Infinity;
        for (const vertex of vertices) {
            if (!settled.has(vertex) && (dist.get(vertex) ?? Infinity) < bestDistance) {
                bestDistance = dist.get(vertex) ?? Infinity;
                bestVertex = vertex;
            }
        }
        if (bestVertex === null) {
            break;
        }
        settled.add(bestVertex);
        for (const [neighbor, weight, edgeIndex] of adjacency.get(bestVertex) ?? []) {
            const candidate = bestDistance + weight;
            if (candidate < (dist.get(neighbor) ?? Infinity)) {
                dist.set(neighbor, candidate);
                prevEdge.set(neighbor, edgeIndex);
            }
        }
    }
    return { dist, prevEdge };
}

/** Walk predecessor edges from `to` back to `from`, returning edge indices. */
function pathTo(
    from: string,
    to: string,
    prevEdge: Map<string, number>,
    edges: Edge[],
): number[] {
    const path: number[] = [];
    let cursor = to;
    while (cursor !== from) {
        const edgeIndex = prevEdge.get(cursor);
        if (edgeIndex === undefined) {
            return [];
        }
        path.push(edgeIndex);
        const [a, b] = edges[edgeIndex] ?? ["", ""];
        cursor = a === cursor ? b : a;
    }
    return path;
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Edge[];
            terminals?: string[];
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edges: Edge[] = task.edges ?? [
        ["A", "B", 3],
        ["B", "C", 1],
        ["C", "D", 4],
        ["A", "D", 8],
        ["B", "D", 2],
        ["C", "E", 5],
        ["D", "E", 1],
        ["E", "F", 2],
        ["D", "F", 6],
    ];
    const terminals = (task.terminals ?? ["A", "C", "E", "F"]).filter((t) =>
        vertices.includes(t),
    );

    const adjacency = new Map<string, Array<[string, number, number]>>(
        vertices.map((v) => [v, []]),
    );
    edges.forEach(([a, b, weight], index) => {
        adjacency.get(a)?.push([b, weight, index]);
        adjacency.get(b)?.push([a, weight, index]);
    });

    let step = 0;
    const joinEdges = new Set<number>();
    let activePath = new Set<number>();

    const snap = (
        description: string,
        line: number,
        options: {
            nodeStates?: Map<string, EntityState>;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const edgeStates = new Map<number, EntityState>();
        for (const index of joinEdges) {
            edgeStates.set(index, "sorted");
        }
        for (const index of activePath) {
            edgeStates.set(index, "active");
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, options.nodeStates),
            edges: makeEdges(edges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                terminals: terminals.length,
                joinEdges: joinEdges.size,
                ...options.meta,
            },
        };
    };

    const terminalStates = new Map<string, EntityState>(
        terminals.map((t) => [t, "highlight" as EntityState]),
    );

    yield snap(
        `Minimum T-join on ${vertices.length} vertices, ${edges.length} edges; T = {${terminals.join(", ")}}.`,
        0,
        { nodeStates: terminalStates },
    );
    step += 1;

    if (terminals.length % 2 === 1) {
        yield snap("An odd number of terminals has no T-join: every vertex degree is even overall.", 6, {
            nodeStates: terminalStates,
            meta: { feasible: false, weight: 0 },
        });
        return;
    }

    // Shortest-path runs, one per terminal.
    const runs = new Map<string, ReturnType<typeof dijkstra>>();
    for (const terminal of terminals) {
        const result = dijkstra(terminal, vertices, adjacency);
        runs.set(terminal, result);
        yield snap(
            `Shortest paths from terminal ${terminal}: ${terminals
                .map((t) => `${t}=${result.dist.get(t) === Infinity ? "∞" : result.dist.get(t)}`)
                .join(", ")}.`,
            1,
            { nodeStates: terminalStates },
        );
        step += 1;
    }

    // Metric closure between terminals.
    const k = terminals.length;
    const distance: number[][] = Array.from({ length: k }, () => new Array(k).fill(Infinity));
    for (let i = 0; i < k; i += 1) {
        for (let j = 0; j < k; j += 1) {
            distance[i][j] = runs.get(terminals[i] as string)?.dist.get(terminals[j] as string) ?? Infinity;
        }
    }

    const full = (1 << k) - 1;
    const dp = new Array<number>(1 << k).fill(Infinity);
    const choice = new Array<number>(1 << k).fill(-1);
    dp[0] = 0;

    yield snap("Metric closure ready; initialize dp[∅] = 0 and every other subset to ∞.", 2, {
        nodeStates: terminalStates,
    });
    step += 1;

    const bitCount = (mask: number): number => {
        let count = 0;
        for (let m = mask; m > 0; m >>= 1) {
            count += m & 1;
        }
        return count;
    };

    for (let mask = 1; mask <= full; mask += 1) {
        if (bitCount(mask) % 2 === 1) {
            continue;
        }
        let low = 0;
        while (((mask >> low) & 1) === 0) {
            low += 1;
        }
        const rest = mask ^ (1 << low);
        for (let other = 0; other < k; other += 1) {
            if (((rest >> other) & 1) === 0) {
                continue;
            }
            const previous = dp[mask ^ (1 << low) ^ (1 << other)];
            const candidate = (previous ?? Infinity) + (distance[low]?.[other] ?? Infinity);
            if (candidate < (dp[mask] ?? Infinity)) {
                dp[mask] = candidate;
                choice[mask] = other;
            }
        }
        if (dp[mask] !== Infinity) {
            yield snap(
                `dp[{${terminals
                    .filter((_, index) => ((mask >> index) & 1) === 1)
                    .join(", ")}}] = ${dp[mask]}.`,
                3,
                { nodeStates: terminalStates, meta: { best: dp[mask] ?? Infinity } },
            );
            step += 1;
        }
    }

    if (dp[full] === Infinity) {
        yield snap("No perfect matching of T exists: some terminals lie in different components.", 6, {
            nodeStates: terminalStates,
            meta: { feasible: false, weight: 0 },
        });
        return;
    }

    // Recover the matching.
    const pairs: Array<[string, string]> = [];
    let mask = full;
    while (mask > 0) {
        let low = 0;
        while (((mask >> low) & 1) === 0) {
            low += 1;
        }
        const other = choice[mask] ?? -1;
        if (other < 0) {
            break;
        }
        const a = terminals[low] as string;
        const b = terminals[other] as string;
        pairs.push([a, b]);
        yield snap(`Match ${a} with ${b} (shortest distance ${distance[low]?.[other]}).`, 4, {
            nodeStates: new Map<string, EntityState>([
                ...terminalStates,
                [a, "active"],
                [b, "active"],
            ]),
        });
        step += 1;
        mask ^= 1 << low;
        mask ^= 1 << other;
    }

    // Toggle the matched shortest paths.
    const parity = new Map<number, number>();
    for (const [a, b] of pairs) {
        const path = pathTo(a, b, runs.get(a)?.prevEdge ?? new Map(), edges);
        activePath = new Set(path);
        for (const index of path) {
            parity.set(index, ((parity.get(index) ?? 0) + 1) % 2);
        }
        yield snap(`Toggle the shortest path ${a} → ${b} (${path.length} edge(s)).`, 5, {
            nodeStates: terminalStates,
        });
        step += 1;
    }
    activePath = new Set();

    for (const [index, count] of parity) {
        if (count % 2 === 1) {
            joinEdges.add(index);
        }
    }

    let weight = 0;
    for (const index of joinEdges) {
        weight += edges[index]?.[2] ?? 0;
    }

    yield snap(
        `Minimum T-join complete: ${joinEdges.size} edge(s), total weight ${weight}.`,
        6,
        {
            nodeStates: new Map<string, EntityState>([
                ...terminalStates,
                ...terminals.map((t) => [t, "sorted" as EntityState] as [string, EntityState]),
            ]),
            meta: { feasible: true, weight, pairs: pairs.map(([a, b]) => `${a}-${b}`) },
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A T-join fixes parity: terminals must have odd degree and everyone else even. Pairing terminals through shortest paths and taking the symmetric difference cancels every edge used twice, so only the parity of each path matters. Choosing the cheapest pairing is a perfect matching on the terminal metric closure.",
        invariants: [
            "Every intermediate edge set has odd degree exactly at the symmetric difference of the terminals of the paths toggled so far.",
            "A shortest path from a terminal visits each vertex at most once, so its edges toggle cleanly.",
            "The matching value is a lower bound on any T-join, and the reconstructed join attains it.",
        ],
        correctness:
            "Any T-join decomposes into edge-disjoint paths pairing up T plus a collection of cycles. Dropping the cycles leaves a pairing whose total shortest-path length is no larger, so the minimum T-join weight is at least the minimum perfect matching on the metric closure. Conversely, toggling the shortest paths of a minimum matching produces a subgraph whose odd-degree set is exactly T, because each terminal appears in exactly one path and every path endpoint contributes odd degree. Hence the two optima coincide.",
        complexityRationale:
            "One Dijkstra run per terminal costs O(|T|·V²) with the simple array implementation. The subset DP visits 2^|T| masks and tries O(|T|²) pairs per mask. Storing the graph, distances, and DP table uses O(V + E + 2^|T|) space.",
        uses: [
            "Route inspection and postman tours that must traverse every street",
            "Making a graph Eulerian with the fewest duplicated edges",
            "Parity-constrained network design and matching-based proofs",
        ],
        references: [
            "Edmonds and Johnson, Matching, Euler tours and the Chinese postman (1973)",
            "Schrijver, Combinatorial Optimization, T-joins and T-cuts chapter",
            "Lovász and Plummer, Matching Theory",
        ],
        workedExample:
            "On a square A-B-C-D-A with all edges of weight 1 and T = {A, C}, the shortest A-C path uses two edges. Toggling A-B-C gives odd degree at A and C and even degree at B, so it is a minimum T-join of weight 2. The alternative path A-D-C has the same weight.",
    },
    id: "minimum-t-join",
    name: "Minimum T-Join",
    category: "flow",
    complexity: { time: "O(|T|·V² + 2^|T|·|T|²)", space: "O(V + E + 2^|T|)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 3],
            ["B", "C", 1],
            ["C", "D", 4],
            ["A", "D", 8],
            ["B", "D", 2],
            ["C", "E", 5],
            ["D", "E", 1],
            ["E", "F", 2],
            ["D", "F", 6],
        ],
        terminals: ["A", "C", "E", "F"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: mark the terminal set T and build the undirected weighted graph",
        "compute shortest-path distances between every pair of terminals",
        "build the metric closure on T and set dp[empty] ← 0, all other states ← ∞",
        "for each even subset S: dp[S] ← min over u,v in S of dp[S−{u,v}] + dist(u,v)",
        "recover a minimum perfect matching of T by backtracking the dp table",
        "for each matched pair, walk its shortest path and toggle those edges",
        "return the toggled edges: the minimum T-join with odd-degree set exactly T",
    ],
};

export default module;

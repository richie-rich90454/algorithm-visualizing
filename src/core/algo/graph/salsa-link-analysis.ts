/**
 * salsa-link-analysis.ts - SALSA Link Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SALSA (Stochastic Approach for Link-Structure Analysis) ranks the pages of a
 * directed graph by turning it into a bipartite graph. Every page with
 * outgoing links becomes a hub, every page with incoming links becomes an
 * authority, and each original link becomes a hub-to-authority edge. A random
 * walk alternates between the two sides, choosing edges uniformly, and the
 * stationary distribution over authorities is the authority score. Unlike a
 * plain eigenvector method, the walk is normalized by degrees, so popular hubs
 * do not dominate just because they have many links.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * E) - each sweep relaxes every link once
 *   Space: O(V + E) for the in/out adjacency and the score vector
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pages with a positive score are BLUE (visited).
 *   - The best-ranked page turns GREEN (sorted) at the end.
 *   - Links are drawn with arrowheads in their current state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The authority vector is non-negative and sums to one.
 *   - Pages with no incoming link always score zero.
 *   - At a fixed point one more walk step reproduces the same vector.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 2],
    [3, 4],
    [4, 3],
];
const MAX_ITERATIONS = 40;
const TOLERANCE = 1e-9;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = `${u}|${v}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
    }

    const outgoing = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    const incoming = new Map<string, string[]>(vertices.map((vertex) => [vertex, []]));
    for (const [u, v] of edges) {
        outgoing.get(u)?.push(v);
        incoming.get(v)?.push(u);
    }

    const authorities = vertices.filter((vertex) => (incoming.get(vertex) ?? []).length > 0);
    const hubs = vertices.filter((vertex) => (outgoing.get(vertex) ?? []).length > 0);

    const scores = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
    if (authorities.length > 0) {
        for (const vertex of authorities) {
            scores.set(vertex, 1 / authorities.length);
        }
    }

    const nodeState = new Map<string, EntityState>(vertices.map((vertex) => [vertex, "unvisited"]));
    for (const vertex of hubs) {
        nodeState.set(vertex, "highlight");
    }
    for (const vertex of authorities) {
        nodeState.set(vertex, "visited");
    }

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node" as const,
            label: `${vertex}:${(scores.get(vertex) ?? 0).toFixed(3)}`,
            value: vertex,
            state: nodeState.get(vertex) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex, score: Number((scores.get(vertex) ?? 0).toFixed(6)) },
        }));
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "idle" as const,
            directed: true,
        }));
        const scoreTable: Record<string, number> = {};
        for (const vertex of vertices) {
            scoreTable[vertex] = Number((scores.get(vertex) ?? 0).toFixed(6));
        }
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { ...meta, scores: scoreTable },
        };
    };

    yield snapshot(
        `Read a directed graph with ${vertices.length} pages and ${edges.length} links.`,
        0,
        {
            vertices: vertices.length,
            edges: edges.length,
        },
    );

    yield snapshot(
        `Split the pages: ${hubs.length} hub(s) for outgoing links and ${authorities.length} authority node(s) for incoming links.`,
        1,
        { hubs: hubs.length, authorities: authorities.length },
    );

    const averageIn = authorities.length > 0 ? edges.length / authorities.length : 0;
    yield snapshot(
        `From an authority, step back to one of its in-neighbors uniformly; the average in-degree is ${averageIn.toFixed(3)}.`,
        2,
        { averageInDegree: Number(averageIn.toFixed(3)) },
    );

    const averageOut = hubs.length > 0 ? edges.length / hubs.length : 0;
    yield snapshot(
        `From a hub, step forward to one of its out-neighbors uniformly; the average out-degree is ${averageOut.toFixed(3)}.`,
        3,
        { averageOutDegree: Number(averageOut.toFixed(3)) },
    );

    let iterations = 0;
    let delta = Number.POSITIVE_INFINITY;
    while (iterations < MAX_ITERATIONS && authorities.length > 0) {
        const next = new Map<string, number>(vertices.map((vertex) => [vertex, 0]));
        for (const authority of authorities) {
            const mass = scores.get(authority) ?? 0;
            if (mass === 0) {
                continue;
            }
            const inNeighbors = incoming.get(authority) ?? [];
            const share = mass / inNeighbors.length;
            for (const hub of inNeighbors) {
                const targets = outgoing.get(hub) ?? [];
                const perTarget = share / targets.length;
                for (const target of targets) {
                    next.set(target, (next.get(target) ?? 0) + perTarget);
                }
            }
        }
        let sum = 0;
        for (const value of next.values()) {
            sum += value;
        }
        if (sum > 0) {
            for (const [vertex, value] of next) {
                next.set(vertex, value / sum);
            }
        }
        delta = 0;
        for (const vertex of vertices) {
            delta += Math.abs((next.get(vertex) ?? 0) - (scores.get(vertex) ?? 0));
            scores.set(vertex, next.get(vertex) ?? 0);
        }
        iterations += 1;
        yield snapshot(
            `Iteration ${iterations}: one walk step gives delta ${delta.toExponential(3)}.`,
            4,
            { iteration: iterations, delta: Number(delta.toExponential(3)) },
        );
        if (delta < TOLERANCE) {
            break;
        }
    }

    let total = 0;
    for (const value of scores.values()) {
        total += value;
    }
    yield snapshot(`Normalize the scores so they sum to one; the sum is ${total.toFixed(6)}.`, 5, {
        sum: Number(total.toFixed(6)),
    });

    const ranked = [...authorities].sort((a, b) => {
        const difference = (scores.get(b) ?? 0) - (scores.get(a) ?? 0);
        return Math.abs(difference) > 1e-12 ? difference : a.localeCompare(b);
    });
    if (ranked.length > 0) {
        nodeState.set(ranked[0] as string, "sorted");
    }
    yield snapshot(
        `SALSA ranks ${ranked.map((vertex) => `${vertex} (${(scores.get(vertex) ?? 0).toFixed(3)})`).join(" > ")}.`,
        6,
        {
            ranking: ranked.join(" > "),
            iterations,
            converged: delta < TOLERANCE,
        },
    );
}

const module: AlgorithmModule = {
    id: "salsa-link-analysis",
    name: "SALSA Link Analysis",
    category: "graph",
    complexity: { time: "O(iterations * E)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed graph of pages and links",
        "split each vertex into a hub (out-links) and an authority (in-links)",
        "from an authority, step back to a hub uniformly over its in-links",
        "from that hub, step forward uniformly over its out-links",
        "iterate the authority vector until it stops changing",
        "normalize the vector so the scores sum to one",
        "done: authority scores rank the pages",
    ],
    education: {
        intuition:
            "Hubs are pages that point somewhere and authorities are pages that are pointed at. A random surfer who keeps alternating between the two sides tends to spend time on authorities that are reachable from well connected hubs, but because each hub splits its weight among its out-links, a page cannot buy influence just by linking to everything. The stationary distribution of that walk is the score.",
        invariants: [
            "The score vector is non-negative and sums to one after normalization.",
            "A page with no incoming link is never an authority and keeps score zero.",
            "Each hub distributes exactly its incoming mass over its out-links.",
        ],
        correctness:
            "The transition matrix is row-stochastic on the authority nodes because each authority splits its mass over its in-neighbors and each hub splits its share over its out-neighbors. Power iteration on a finite stochastic chain converges to a stationary vector when the chain is aperiodic and irreducible on its reachable classes; the normalization at each step keeps the vector a probability distribution. At the fixed point one more walk step reproduces the vector, which is exactly the SALSA authority score.",
        complexityRationale:
            "One sweep visits every authority, then every in-link of that authority, and then every out-link of each hub reached, which is bounded by the total number of links E. With a fixed iteration cap the time is O(iterations * E). The in/out adjacency lists and the score map use O(V + E) space.",
        uses: [
            "Ranking web pages and citations with degree-corrected authority scores",
            "Finding influential nodes in directed social or economic networks",
            "A teaching contrast between HITS and random-walk ranking",
        ],
        references: [
            "R. Lempel and S. Moran, The stochastic approach for link-structure analysis (SALSA) and the TKC effect, Computer Networks 33 (2000)",
            "J. M. Kleinberg, Authoritative sources in a hyperlinked environment, Journal of the ACM 46 (1999)",
            "S. Brin and L. Page, The anatomy of a large-scale hypertextual web search engine, Computer Networks 30 (1998)",
        ],
        workedExample:
            "Two pages A and B both link to C, and C links back to A. Authority C gets all the mass. From C the walker steps back to A or B with equal probability, then A's only out-link and B's only out-link both lead to C again. The fixed point puts all the authority mass on C, while A and B score zero because no page links to them.",
    },
};

export default module;

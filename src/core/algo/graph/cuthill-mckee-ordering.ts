/**
 * cuthill-mckee-ordering.ts – Cuthill–McKee Bandwidth Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cuthill–McKee renumbers the vertices of a sparse graph to keep neighbors
 * close in the new order, shrinking matrix bandwidth. It starts a breadth-first
 * search at a minimum-degree vertex, and whenever a vertex is expanded its
 * unvisited neighbors are queued in increasing degree. Reversing the resulting
 * order gives the Reverse Cuthill–McKee (RCM) order, which usually has a
 * smaller profile and is the order engineers actually use.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) with degree-sorted neighbor lists
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being expanded flashes RED (swapped).
 *   - Its newly queued neighbors are ORANGE (comparing).
 *   - Vertices already placed in the order are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result is a permutation of the vertices, never a repeat.
 *   - On a path the RCM bandwidth is 1, the best possible.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D", "E"],
    C: ["A", "F"],
    D: ["B", "G"],
    E: ["B", "G"],
    F: ["C"],
    G: ["D", "E"],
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
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – nothing to order.", 0);
        return;
    }

    const degree = (v: string): number => adjacency[v].length;
    const byDegree = (a: string, b: string): number =>
        degree(a) - degree(b) || a.localeCompare(b);

    const color = (placed: Set<string>, current: string, fresh: string[]): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
        for (const v of placed) {
            const n = byId.get(`node-${v}`);
            if (n) n.state = "sorted";
        }
        const cur = byId.get(`node-${current}`);
        if (cur) cur.state = "swapped";
        for (const v of fresh) {
            const n = byId.get(`node-${v}`);
            if (n) n.state = "comparing";
            const e = edges.find(
                (x) =>
                    (x.sourceId === `node-${current}` && x.targetId === `node-${v}`) ||
                    (x.sourceId === `node-${v}` && x.targetId === `node-${current}`),
            );
            if (e) e.state = "visited";
        }
    };

    const visited = new Set<string>();
    const order: string[] = [];
    let root = 0;
    yield snap("Start a BFS at the unvisited vertex of smallest degree.", 0, {});
    step += 1;
    while (order.length < labels.length) {
        const start = labels
            .filter((v) => !visited.has(v))
            .sort(byDegree)[0] as string;
        const queue: string[] = [start];
        visited.add(start);
        yield snap(`New BFS root ${start} (smallest unvisited degree).`, 1, {});
        step += 1;
        while (queue.length > 0) {
            const v = queue.shift() as string;
            order.push(v);
            yield snap(`Popped ${v} – appended to the order.`, 2, { position: order.length - 1 });
            step += 1;
            const fresh = adjacency[v]
                .filter((u) => !visited.has(u))
                .sort(byDegree);
            for (const u of fresh) {
                visited.add(u);
                queue.push(u);
            }
            color(new Set(order), v, fresh);
            yield snap(
                `Expand ${v}: queue its ${fresh.length} unvisited neighbor(s) by degree.`,
                3,
                { position: order.length - 1, order: order.join(",") },
            );
            step += 1;
            root += 1;
        }
    }

    const rcm = [...order].reverse();
    const position = new Map(rcm.map((v, i) => [v, i]));
    let bandwidth = 0;
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const gap = Math.abs((position.get(u) as number) - (position.get(v) as number));
            if (gap > bandwidth) bandwidth = gap;
        }
    }
    for (const n of nodes) n.state = "sorted";
    yield snap(
        `Reverse order ${rcm.join("→")} has bandwidth ${bandwidth}.`,
        4,
        { bandwidth, order: rcm.join(","), expansions: root },
    );
}

const module: AlgorithmModule = {
    id: "cuthill-mckee-ordering",
    name: "Cuthill–McKee Ordering",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "mark every vertex unvisited",
        "while an unvisited vertex remains: start a BFS from the smallest-degree one",
        "pop a vertex and append it to the order",
        "enqueue its unvisited neighbors in increasing degree",
        "done: reverse the order to get the RCM ordering and its bandwidth",
    ],
    education: {
        intuition:
            "Sparse matrices have most entries zero, but bandwidth still governs how much work elimination does. Placing graph neighbors near each other in the new indexing keeps nonzeros inside a narrow band. A degree-ordered BFS naturally visits a vertex together with its whole neighborhood before moving on.",
        invariants: [
            "Every vertex enters the order exactly once, when it leaves the queue.",
            "Neighbors are queued in nondecreasing degree order, breaking ties by label.",
            "The reversed order is still a permutation of the vertices.",
        ],
        correctness:
            "The BFS queue contains only vertices not yet in the order, so appending on dequeue yields a permutation. Ordering neighbors by degree is the Cuthill–McKee heuristic for keeping tightly connected vertices adjacent in the numbering; reversing the finished order preserves that locality while improving the profile in most sparse matrices.",
        complexityRationale:
            "Each vertex and each incident edge is examined once. Sorting a vertex's neighbors costs O(deg log deg), and the sum of degrees is 2E, so the total is O(V + E) up to the sorting factor; space is O(V + E) for the queue, order, and adjacency.",
        uses: [
            "Preconditioning sparse linear systems before Cholesky or LU factorization",
            "Reducing cache misses in sparse matrix–vector products",
            "Laying out circuit netlists and finite-element meshes",
        ],
        references: [
            "Cuthill and McKee, Reducing the bandwidth of sparse symmetric matrices (1969)",
            "George and Liu, Computer Solution of Large Sparse Positive Definite Systems (1981)",
            "Gibbs, Poole, and Stockmeyer, An algorithm for reducing the bandwidth and profile of a sparse matrix (1976)",
        ],
        workedExample:
            "On a path of six vertices the BFS starts at an endpoint; each vertex has one unvisited neighbor, so the order walks the path from one end. The reversed order also walks the path, and every edge joins consecutive positions, giving bandwidth 1.",
    },
};

export default module;

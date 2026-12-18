/**
 * sloan-ordering.ts – Sloan Profile-Reducing Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sloan's algorithm renumbers the vertices of a sparse graph so that neighbors
 * stay close together in the new order, shrinking both the matrix profile and
 * the wavefront during elimination. It first finds a pseudo-peripheral pair of
 * vertices s and e with breadth-first search. It then grows an order from s,
 * always expanding the queued vertex with the highest priority
 * d_e(v) - 2 * open(v), where d_e is the distance to the far end e and open(v)
 * counts unnumbered neighbors: vertices far from e are favored, while vertices
 * that would widen the frontier are held back.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + V log V) – BFS passes plus the priority selection
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being numbered flashes YELLOW (comparing).
 *   - Queued candidates are ORANGE (visited).
 *   - Vertices already placed are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The order is a permutation of the vertices, never a repeat.
 *   - On a path the order runs from one end to the other, giving bandwidth 1.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "D", "E"],
    D: ["B", "C", "F"],
    E: ["C", "F"],
    F: ["D", "E", "G"],
    G: ["F"],
};

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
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
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function bfs(adjacency: Adjacency, start: string): Map<string, number> {
    const dist = new Map<string, number>([[start, 0]]);
    const queue: string[] = [start];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        const du = dist.get(u) as number;
        for (const v of adjacency[u]) {
            if (!dist.has(v)) {
                dist.set(v, du + 1);
                queue.push(v);
            }
        }
    }
    return dist;
}

function farthest(dist: Map<string, number>): string {
    let best = "";
    let bestDistance = -1;
    for (const [vertex, d] of dist) {
        if (d > bestDistance || (d === bestDistance && vertex < best)) {
            best = vertex;
            bestDistance = d;
        }
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setNode = (v: string, s: EntityState): void => {
        const node = byId.get(`node-${v}`);
        if (node) node.state = s;
    };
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
        layout: "graph",
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – nothing to order.", 0);
        return;
    }

    const order: string[] = [];
    const numbered = new Set<string>();
    const remaining = new Set(labels);

    yield snap("Sloan ordering: begin by searching for a pseudo-peripheral pair.", 0, {
        numbered: 0,
    });
    step += 1;

    while (remaining.size > 0) {
        const seed = [...remaining].sort()[0] as string;
        const fromSeed = bfs(adjacency, seed);
        const component = [...fromSeed.keys()];
        const start = farthest(fromSeed);
        const fromStart = bfs(adjacency, start);
        const end = farthest(fromStart);
        const fromEnd = bfs(adjacency, end);

        for (const v of component) remaining.delete(v);

        for (const n of nodes) n.state = numbered.has(n.label) ? "sorted" : "unvisited";
        yield snap(
            `Component anchored at s=${start}, e=${end}: d_s and d_e computed for ${component.length} vertices.`,
            0,
            { start, end, component: component.join(",") },
        );
        step += 1;

        numbered.add(start);
        order.push(start);
        const candidates = new Set(adjacency[start].filter((v) => !numbered.has(v)));
        setNode(start, "sorted");
        for (const v of candidates) setNode(v, "visited");
        function priority(v: string): number {
            const open = adjacency[v].filter((u) => !numbered.has(u)).length;
            return (fromEnd.get(v) ?? 0) - 2 * open;
        }
        yield snap(`Number ${start} first; ${candidates.size} neighbor(s) become candidates.`, 1, {
            priority: priority(start),
        });
        step += 1;

        while (candidates.size > 0) {
            let chosen = "";
            for (const v of candidates) {
                if (
                    chosen === "" ||
                    priority(v) > priority(chosen) ||
                    (priority(v) === priority(chosen) && v < chosen)
                ) {
                    chosen = v;
                }
            }
            candidates.delete(chosen);
            setNode(chosen, "comparing");
            yield snap(
                `Pop ${chosen}: priority d_e − 2·open = ${priority(chosen)} (d_e=${fromEnd.get(chosen)}, open=${adjacency[chosen].filter((u) => !numbered.has(u)).length}).`,
                2,
                { vertex: chosen, priority: priority(chosen), queued: candidates.size },
            );
            step += 1;

            numbered.add(chosen);
            order.push(chosen);
            const fresh = adjacency[chosen].filter((v) => !numbered.has(v));
            for (const v of fresh) candidates.add(v);
            setNode(chosen, "sorted");
            for (const v of candidates) setNode(v, "visited");
            yield snap(
                `Append ${chosen} at position ${order.length - 1}; queue ${fresh.length} new neighbor(s).`,
                3,
                { vertex: chosen, position: order.length - 1, queued: candidates.size },
            );
            step += 1;
        }

        yield snap(
            remaining.size > 0
                ? `Queue drained; restart on the next component (${remaining.size} vertices left).`
                : "Queue drained; every vertex is numbered.",
            4,
            { numbered: order.length },
        );
        step += 1;
    }

    const position = new Map(order.map((v, index) => [v, index]));
    let profile = 0;
    let wavefront = 0;
    let bandwidth = 0;
    for (const v of order) {
        const p = position.get(v) as number;
        let low = p;
        for (const u of adjacency[v]) low = Math.min(low, position.get(u) as number);
        profile += p - low;
        wavefront = Math.max(wavefront, p - low);
    }
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            bandwidth = Math.max(
                bandwidth,
                Math.abs((position.get(u) as number) - (position.get(v) as number)),
            );
        }
    }

    for (const n of nodes) n.state = "sorted";
    yield snap(
        `Order ${order.join("→")} gives profile ${profile}, wavefront ${wavefront}, bandwidth ${bandwidth}.`,
        5,
        { profile, wavefront, bandwidth, order: order.join(",") },
    );
    step += 1;

    yield snap("Sloan ordering complete.", 6, {
        profile,
        wavefront,
        bandwidth,
        order: order.join(","),
    });
}

const module: AlgorithmModule = {
    id: "sloan-ordering",
    name: "Sloan Ordering",
    category: "graph",
    complexity: { time: "O(V + E + V log V)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "find a pseudo-peripheral start s and a far end e by BFS",
        "number s first and queue its unnumbered neighbors",
        "pop the queued vertex with the highest priority d_e − 2·open",
        "append it to the order and queue its unnumbered neighbors",
        "repeat until the queue is empty, then restart on the next component",
        "measure the profile, wavefront, and bandwidth of the finished order",
        "done: the Sloan order and its metrics",
    ],
    education: {
        intuition:
            "Elimination on a sparse matrix only works hard around the moving frontier of already numbered vertices. Sloan's priority balances two forces: pushing away from the start keeps progress steady, while pulling toward the far end keeps the frontier from spreading. The result is an order whose neighbors sit close together without a full graph search for the optimum.",
        invariants: [
            "Every vertex enters the order exactly once, when it is popped from the candidate set.",
            "The candidate set always contains exactly the unnumbered vertices adjacent to some numbered vertex.",
            "Priorities are computed from distances that are fixed for the whole component.",
        ],
        correctness:
            "The candidate set is seeded with the neighbors of the first numbered vertex and grows only by adding unnumbered neighbors of newly numbered vertices, so it never misses a frontier vertex. Popping the maximum-priority element is a deterministic selection, and ties break by label, so the order is a permutation of the component. Processing components one after another therefore produces a permutation of all vertices, which is exactly what an ordering must be.",
        complexityRationale:
            "Each component needs three breadth-first searches, O(V + E) in total over all components. Every vertex and edge is touched a constant number of times, and selecting the maximum priority from the candidate set costs O(V) per pop in this implementation, O(V log V) overall with a heap. Space is O(V + E) for adjacency, distances, and the order.",
        uses: [
            "Reordering sparse matrices before Cholesky or LU factorization",
            "Reducing fill-in and wavefront in finite-element assembly",
            "Preconditioning iterative solvers with a locality-friendly numbering",
        ],
        references: [
            "Sloan, A fast algorithm for profile and wavefront reduction (1986)",
            "Duff, Erisman, and Reid, Direct Methods for Sparse Matrices (1986)",
            "Gibbs, Poole, and Stockmeyer, An algorithm for reducing the bandwidth and profile of a sparse matrix (1976)",
        ],
        workedExample:
            "On a path 0-1-2-3-4 the pseudo-peripheral pair is (0, 4). Every queued vertex has exactly one unnumbered neighbor, so the priority d_e − 2 is highest nearest 0 and falls toward 4, giving the order 0,1,2,3,4. Every edge joins consecutive positions, giving bandwidth 1 and profile 4 = n − 1, the best possible for a path.",
    },
};

export default module;

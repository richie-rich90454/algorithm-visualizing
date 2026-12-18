/**
 * double-tree-tsp.ts – Double-Tree TSP Approximation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The double-tree heuristic is the shortest proof that metric TSP has a cheap
 * approximation. Build a minimum spanning tree, walk around it depth-first so
 * every edge is used twice, then shortcut repeated vertices to obtain a tour.
 * The walk is a closed route of length 2 * MST, and shortcutting can only
 * shorten it because distances obey the triangle inequality. Since deleting
 * one edge of an optimal tour leaves a spanning tree, MST <= OPT, so the tour
 * is at most twice optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) with array Prim plus O(n) for the walk and shortcut
 *   Space: O(n^2) for the distance matrix and O(n) for the tree and tour
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - MST edges are BLUE (path); the edge currently walked is YELLOW (active).
 *   - The vertex being entered is YELLOW; finished vertices are GREEN.
 *   - Skipped repeats flash RED (swapped) when the shortcut removes them.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The final tour visits every city exactly once.
 *   - Its length is at most twice the optimal tour for metric distances.
 *   - The walk uses every tree edge exactly twice.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_CITIES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_DISTANCES: number[][] = [
    [0, 4, 8, 9, 12, 5],
    [4, 0, 5, 7, 9, 6],
    [8, 5, 0, 3, 5, 10],
    [9, 7, 3, 0, 4, 11],
    [12, 9, 5, 4, 0, 7],
    [5, 6, 10, 11, 7, 0],
];

function readInput(input: unknown): { cities: string[]; distances: number[][] } {
    const task = (input as { cities?: unknown; distances?: unknown } | null) ?? {};
    const cities =
        Array.isArray(task.cities) && task.cities.length >= 2
            ? task.cities.map(String)
            : DEFAULT_CITIES;
    const n = cities.length;
    const raw = task.distances;
    const valid =
        Array.isArray(raw) &&
        raw.length === n &&
        raw.every(
            (row) =>
                Array.isArray(row) &&
                row.length === n &&
                row.every((x) => Number.isFinite(Number(x))),
        );
    if (!valid)
        return { cities: [...DEFAULT_CITIES], distances: DEFAULT_DISTANCES.map((row) => [...row]) };
    const distances = (raw as unknown[][]).map((row) => row.map((x) => Math.max(0, Number(x))));
    for (let i = 0; i < n; i += 1) {
        distances[i]![i] = 0;
        for (let j = i + 1; j < n; j += 1) {
            const mean = (distances[i]![j]! + distances[j]![i]!) / 2;
            distances[i]![j] = mean;
            distances[j]![i] = mean;
        }
    }
    return { cities, distances };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { cities, distances } = readInput(input);
    const n = cities.length;
    const nodes = makeGraphNodes(cities);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    interface TourEdge {
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }
    const edges: TourEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            edges.push({
                id: `edge-${cities[i]}-${cities[j]}`,
                sourceId: `node-${cities[i]}`,
                targetId: `node-${cities[j]}`,
                label: String(distances[i]![j]),
                state: "idle",
                directed: false,
            });
        }
    }
    const edgeId = (a: number, b: number): string => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return `edge-${cities[lo]}-${cities[hi]}`;
    };

    let step = 0;
    const mst: Array<[number, number]> = [];
    const mstSet = new Set<string>();
    const tour: number[] = [];
    const inTour = new Set<number>();
    let walk: number[] = [];

    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
        activeEdge: string | null = null,
        activeNode: number | null = null,
    ): VisualFrame => {
        for (const node of nodes) node.state = "unvisited";
        for (const vertex of inTour) {
            const node = byId.get(`node-${cities[vertex]}`);
            if (node) node.state = "visited";
        }
        if (activeNode !== null) {
            const node = byId.get(`node-${cities[activeNode]}`);
            if (node) node.state = "comparing";
        }
        for (const edge of edges) edge.state = mstSet.has(edge.id) ? "path" : "idle";
        if (activeEdge) {
            const edge = edges.find((e) => e.id === activeEdge);
            if (edge) edge.state = "active";
        }
        const length = (() => {
            let total = 0;
            for (let i = 0; i + 1 < tour.length; i += 1)
                total += distances[tour[i]!]![tour[i + 1]!]!;
            return total;
        })();
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                mstWeight: mst.reduce((sum, [a, b]) => sum + distances[a]![b]!, 0),
                mstEdges: mst.map(([a, b]) => `${cities[a]}-${cities[b]}`),
                walk,
                tour: tour.map((v) => cities[v]!),
                tourLength: length,
                ...extra,
            },
        };
    };

    yield snap("Start: no spanning tree yet.", 0);
    step += 1;

    const inTree = new Set<number>([0]);
    while (mst.length < n - 1) {
        let best: [number, number] | null = null;
        for (const u of [...inTree].sort((a, b) => a - b)) {
            for (let v = 0; v < n; v += 1) {
                if (inTree.has(v)) continue;
                if (best === null || distances[u]![v]! < distances[best[0]]![best[1]]!)
                    best = [u, v];
            }
        }
        if (!best) break;
        mst.push(best);
        mstSet.add(edgeId(best[0], best[1]));
        inTree.add(best[1]);
        yield snap(
            `Add MST edge ${cities[best[0]]}-${cities[best[1]]} (weight ${distances[best[0]]![best[1]]}).`,
            0,
            {},
            edgeId(best[0], best[1]),
        );
        step += 1;
    }

    const children = new Map<number, number[]>();
    for (const [a, b] of mst) {
        children.set(a, [...(children.get(a) ?? []), b]);
        children.set(b, [...(children.get(b) ?? []), a]);
    }
    for (const [key, list] of children)
        children.set(
            key,
            list.sort((x, y) => x - y),
        );

    const walkSequence: number[] = [];
    const visit = (vertex: number, parent: number): void => {
        walkSequence.push(vertex);
        for (const child of children.get(vertex) ?? []) {
            if (child === parent) continue;
            visit(child, vertex);
            walkSequence.push(vertex);
        }
    };
    visit(0, -1);
    walk = walkSequence;

    inTour.add(0);
    tour.push(0);
    for (let i = 1; i < walkSequence.length; i += 1) {
        const from = walkSequence[i - 1]!;
        const to = walkSequence[i]!;
        yield snap(
            `Walk ${cities[from]} -> ${cities[to]} (tree edge, second direction allowed).`,
            1,
            {},
            edgeId(from, to),
            to,
        );
        step += 1;
        if (!inTour.has(to)) {
            inTour.add(to);
            tour.push(to);
            yield snap(`First visit to ${cities[to]}: record it in the tour.`, 2, {}, null, to);
            step += 1;
        }
    }

    for (let i = 1; i < walkSequence.length; i += 1) {
        const vertex = walkSequence[i]!;
        const first = walkSequence.indexOf(vertex);
        if (first !== i) {
            yield snap(
                `Shortcut: ${cities[vertex]} already appears earlier, skip this repeat.`,
                3,
                {},
                null,
                vertex,
            );
            step += 1;
        }
    }

    if (tour[0] !== undefined) {
        const closeEdge = edgeId(tour[tour.length - 1]!, tour[0]);
        yield snap(
            `Close the tour from ${cities[tour[tour.length - 1]!]} back to ${cities[tour[0]]}.`,
            4,
            {},
            closeEdge,
            tour[0],
        );
        step += 1;
    }

    let finalLength = 0;
    for (let i = 0; i < tour.length; i += 1)
        finalLength += distances[tour[i]!]![tour[(i + 1) % tour.length]!]!;
    yield snap(
        `Double-tree tour complete: ${tour.map((v) => cities[v]).join(" -> ")} (length ${finalLength}).`,
        5,
        {
            tourLength: finalLength,
            optimalBound: 2 * mst.reduce((sum, [a, b]) => sum + distances[a]![b]!, 0),
        },
    );
}

const module: AlgorithmModule = {
    id: "double-tree-tsp",
    name: "Double-Tree TSP Approximation",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: {
        cities: DEFAULT_CITIES,
        distances: DEFAULT_DISTANCES,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build a minimum spanning tree of the cities",
        "walk the tree depth-first, traversing each edge twice",
        "record a vertex the first time the walk reaches it",
        "skip a vertex already in the tour (shortcut)",
        "close the tour back to the start",
        "done: a tour at most twice the optimum",
    ],
    education: {
        intuition:
            "A tree is easy to traverse but is not a tour. Walking around the tree visits every edge twice and returns to the start, producing a closed route that may repeat vertices. Because of the triangle inequality, jumping directly to the next new vertex is never longer than the walk it replaces. So a cheap tree gives a cheap tour.",
        invariants: [
            "The walk is closed and uses every tree edge exactly twice.",
            "Shortcutting never increases the route length under the triangle inequality.",
            "The recorded tour contains each city at most once at all times.",
            "MST weight is a lower bound on the optimal tour.",
        ],
        correctness:
            "Deleting one edge from an optimal tour yields a spanning tree, so MST <= OPT. The doubled walk has length 2 * MST. Replacing each repeated-vertex segment by a direct edge is no worse by the triangle inequality, so the shortcut tour is at most 2 * MST <= 2 * OPT. The shortcut keeps exactly the first occurrence of each city, and every city is reached by the walk, so the result is a Hamiltonian tour.",
        complexityRationale:
            "Array-based Prim scans all n vertices for each of the n - 1 tree edges, costing O(n^2). The depth-first walk visits 2n - 2 edges and the shortcut pass is linear, so they do not change the bound. The distance matrix dominates the O(n^2) space.",
        uses: [
            "A quick baseline tour before stronger local search",
            "Teaching the MST lower bound and shortcutting argument",
            "The first step of the Christofides pipeline",
            "Routing when a guaranteed 2-approximation is enough",
        ],
        references: [
            "Rosenkrantz, Stearns, and Lewis, An Analysis of Several Heuristics for the Traveling Salesman Problem, 1977",
            "Christofides, Worst-Case Analysis of a New Heuristic for the Traveling Salesman Problem, 1976",
            "Applegate, Bixby, Chvatal, and Cook, The Traveling Salesman Problem: A Computational Study, 2006",
        ],
        workedExample:
            "On six cities the MST might be A-B (4), B-C (5), C-D (3), D-E (4), A-F (5) for weight 21. Walking from A gives A, B, C, D, E, D, C, B, A, F, A, and taking first visits gives A, B, C, D, E, F. The closed tour is no longer than 42, exactly twice the tree, and usually much shorter after shortcutting.",
    },
};

export default module;

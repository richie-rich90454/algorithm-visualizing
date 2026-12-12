/**
 * minimum-power-spanning-tree.ts – Minimum Power Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a wireless network a vertex transmits with enough power to reach its
 * farthest incident link. For a spanning tree T, the power of vertex v is
 *
 *     power(v) = max { w(u, v) : (u, v) ∈ T },   or 0 for a lone vertex,
 *
 * and the total power is the sum over vertices. Minimizing that sum is a
 * different objective from minimizing the sum of edge weights: one heavy edge
 * is charged to both of its endpoints, while many light edges can share a
 * vertex's single power level. The objective is not additive over edges, so
 * Kruskal's greedy argument does not apply. This module searches spanning
 * trees exactly with branch-and-bound, pruning whenever the partial power sum
 * already reaches the best complete tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case, O(2^E · E·α(V)) with pruning
 *   Space: O(V + E) for the recursion, the disjoint set, and the best tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are NODE circles.
 *   - The edge being considered is YELLOW (comparing).
 *   - Edges of the current candidate are BLUE (active).
 *   - A rejected edge flashes RED (error).
 *   - The best tree found so far is CYAN (path).
 *   - Vertices inside the best tree are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every candidate accepted as a tree has exactly V − 1 acyclic edges and
 *     is connected.
 *   - Pruning never discards a tree that could beat the incumbent, because
 *     adding edges can only raise the power sum.
 *   - The search is exhaustive, so the final answer is optimal.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type WeightedEdge = [string, string, number];

/** Tiny array-backed disjoint set used by the search. */
class DisjointSet {
    private parent: number[];

    constructor(size: number) {
        this.parent = Array.from({ length: size }, (_, index) => index);
    }

    find(x: number): number {
        let root = x;
        while (this.parent[root] !== root) {
            root = this.parent[root]!;
        }
        let cursor = x;
        while (this.parent[cursor] !== root) {
            const next = this.parent[cursor]!;
            this.parent[cursor] = root;
            cursor = next;
        }
        return root;
    }

    union(a: number, b: number): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent[ra] = rb;
        return true;
    }

    snapshot(): number[] {
        return [...this.parent];
    }

    restore(state: number[]): void {
        this.parent = [...state];
    }
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: WeightedEdge[] = [
    ["A", "B", 4],
    ["A", "C", 2],
    ["B", "C", 1],
    ["B", "D", 5],
    ["C", "D", 2],
    ["D", "E", 3],
    ["C", "E", 8],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: WeightedEdge[] } | null) ?? {};
    const vertices = task.vertices ?? DEFAULT_VERTICES;
    const edgeList = task.edges ?? DEFAULT_EDGES;
    const n = vertices.length;
    const indexOf = new Map(vertices.map((label, index) => [label, index]));
    const usable = edgeList.filter(
        ([a, b, w]) => indexOf.has(a) && indexOf.has(b) && Number.isFinite(w),
    );

    let step = 0;
    let bestPower = Infinity;
    let bestEdges: number[] = [];

    const nodes = (states: Map<number, EntityState> = new Map()): VisualEntity[] =>
        vertices.map((label, index) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: states.get(index) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, index },
        }));

    const edges = (states: Map<number, EntityState> = new Map()): VisualEdge[] =>
        usable.map(([a, b, w], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(w),
            state: states.get(index) ?? "idle",
            directed: false,
        }));

    const bestStates = (): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of bestEdges) {
            states.set(index, "path");
        }
        return states;
    };

    const bestNodes = (): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of bestEdges) {
            const [a, b] = usable[index] ?? ["", ""];
            const ia = indexOf.get(a);
            const ib = indexOf.get(b);
            if (ia !== undefined) states.set(ia, "sorted");
            if (ib !== undefined) states.set(ib, "sorted");
        }
        return states;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        edgeStates: Map<number, EntityState> = new Map(),
        nodeStates: Map<number, EntityState> = new Map(),
        chosen: number[] = [],
    ): VisualFrame => {
        const merged = new Map<number, EntityState>(bestStates());
        for (const [key, value] of edgeStates) {
            merged.set(key, value);
        }
        const mergedNodes = new Map<number, EntityState>(bestNodes());
        for (const [key, value] of nodeStates) {
            mergedNodes.set(key, value);
        }
        return {
            stepNumber: step,
            entities: nodes(mergedNodes),
            edges: edges(merged),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                bestPower: Number.isFinite(bestPower) ? bestPower : -1,
                bestEdges: bestEdges.join(","),
                candidateEdges: chosen.join(","),
            },
        };
    };

    // Line 0: setup.
    yield frame(
        `Search spanning trees of ${n} vertices and ${usable.length} edges; power(v) is the heaviest incident tree edge.`,
        0,
    );
    step += 1;

    if (n <= 1) {
        bestPower = 0;
        bestEdges = [];
        for (const [code, text] of [
            [4, "A single vertex has power 0."],
            [5, "Incumbent updated to 0."],
            [6, "Done: minimum power is 0."],
        ] as Array<[number, string]>) {
            yield frame(text, code);
            step += 1;
        }
        return;
    }

    const dsu = new DisjointSet(n);
    const power = new Array<number>(n).fill(0);
    const chosen: number[] = [];

    function* search(start: number, sum: number): Generator<VisualFrame, void, unknown> {
        if (chosen.length === n - 1) {
            const roots = new Set<number>();
            for (let v = 0; v < n; v += 1) {
                roots.add(dsu.find(v));
            }
            const connected = roots.size === 1;
            const candidateStates = new Map<number, EntityState>();
            for (const index of chosen) {
                candidateStates.set(index, connected ? "active" : "error");
            }
            yield frame(
                connected
                    ? `Complete tree with power sum ${sum}.`
                    : `Candidate has ${n - 1} edges but is disconnected; rejected.`,
                4,
                candidateStates,
                new Map(),
                chosen,
            );
            step += 1;
            if (connected && sum < bestPower) {
                bestPower = sum;
                bestEdges = [...chosen];
                yield frame(
                    `New incumbent: power ${sum} from edges [${chosen.join(", ")}].`,
                    5,
                    new Map(chosen.map((index) => [index, "sorted" as EntityState])),
                    new Map(),
                    chosen,
                );
                step += 1;
            }
            return;
        }

        for (let index = start; index < usable.length; index += 1) {
            const [a, b, w] = usable[index] as WeightedEdge;
            const ia = indexOf.get(a) as number;
            const ib = indexOf.get(b) as number;

            // Line 1: consider the edge.
            yield frame(
                `Consider ${a}–${b} (weight ${w}); ${chosen.length} of ${n - 1} edges chosen.`,
                1,
                new Map([[index, "comparing" as EntityState]]),
                new Map([
                    [ia, "comparing" as EntityState],
                    [ib, "comparing" as EntityState],
                ]),
                chosen,
            );
            step += 1;

            // Line 2: reject cycle edges.
            if (dsu.find(ia) === dsu.find(ib)) {
                yield frame(
                    `Skip ${a}–${b}: its endpoints are already connected, so it would close a cycle.`,
                    2,
                    new Map([[index, "error" as EntityState]]),
                    new Map(),
                    chosen,
                );
                step += 1;
                continue;
            }

            // Line 3: add the edge and recurse.
            const before = dsu.snapshot();
            dsu.union(ia, ib);
            const oldA = power[ia]!;
            const oldB = power[ib]!;
            power[ia] = Math.max(oldA, w);
            power[ib] = Math.max(oldB, w);
            const delta = power[ia]! - oldA + (power[ib]! - oldB);
            const nextSum = sum + delta;
            chosen.push(index);
            yield frame(
                `Add ${a}–${b}; power becomes ${power[ia]} at ${a} and ${power[ib]} at ${b}, partial sum ${nextSum}.`,
                3,
                new Map(chosen.map((i) => [i, "active" as EntityState])),
                new Map(),
                chosen,
            );
            step += 1;

            if (nextSum < bestPower) {
                yield* search(index + 1, nextSum);
            } else {
                yield frame(
                    `Prune: partial power ${nextSum} cannot beat the incumbent ${bestPower}.`,
                    2,
                    new Map(chosen.map((i) => [i, "error" as EntityState])),
                    new Map(),
                    chosen,
                );
                step += 1;
            }

            chosen.pop();
            power[ia] = oldA;
            power[ib] = oldB;
            dsu.restore(before);
        }
    }

    yield* search(0, 0);

    // Line 6: final answer.
    yield frame(
        Number.isFinite(bestPower)
            ? `Done: minimum power ${bestPower} using edges [${bestEdges.join(", ")}].`
            : "Done: the graph is disconnected, so no spanning tree exists.",
        6,
    );
}

/** The Minimum Power Spanning Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A radio's power is set by its farthest neighbor, not by the sum of its links. So we choose a tree, charge every vertex its heaviest incident edge, and minimize the total charge. Because one edge is paid at both ends, the cheapest edge set is not always the best tree, and the search must compare whole trees.",
        invariants: [
            "The chosen edges always form a forest.",
            "power(v) equals the maximum weight among chosen edges incident to v.",
            "The partial sum is a lower bound for every completion, which justifies pruning.",
        ],
        correctness:
            "Every spanning tree is reached exactly once by the increasing-index recursion, and the connectivity test accepts exactly the acyclic connected sets of V − 1 edges. Adding an edge never lowers any power value, so a partial sum at least the incumbent cannot lead to a better tree. Hence the final incumbent is the global minimum.",
        complexityRationale:
            "There are exponentially many edge subsets, and each node of the search does a disjoint-set operation plus an O(V + E) frame copy, giving O(2^E · E·α(V)) worst-case time. The recursion, disjoint set, and incumbent use O(V + E) space.",
        uses: [
            "Energy-aware topology control in wireless sensor networks",
            "Broadcast and multicast tree design",
            "Any spanning-tree objective that is a maximum over incident edges",
        ],
        references: [
            "Kirousis, Kranakis, Krizanc, and Pelc, Power consumption in packet radio networks, Theoretical Computer Science (2000)",
            "Althaus, Calinescu, Mandoiu, Prasad, Tcherevenski, and Zelikovsky, Power efficient range assignment for symmetric connectivity in static ad hoc wireless networks, Wireless Networks (2006)",
        ],
        workedExample:
            "On a four-vertex path A–B–C–D with weights 1, 2, 3, the powers are A=1, B=2, C=3, D=3, totaling 9. Replacing the 3-edge with a direct A–D edge of weight 3 and keeping B–C of weight 2 gives powers A=3, B=2, C=2, D=3, totaling 10, so the path is better even though it has more edges. The search compares both exactly.",
    },
    id: "minimum-power-spanning-tree",
    name: "Minimum Power Spanning Tree",
    category: "mst",
    complexity: { time: "exponential (exact branch-and-bound)", space: "O(V + E)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read vertices and weighted edges; set incumbent ← ∞",
        "consider the next edge in increasing index order",
        "skip it if it closes a cycle or cannot improve the incumbent",
        "otherwise add it, raise both endpoint powers, and recurse",
        "when V − 1 edges are chosen, test connectivity and total power",
        "if the tree is connected and cheaper, replace the incumbent",
        "done: the incumbent is the minimum power spanning tree",
    ],
};

export default module;

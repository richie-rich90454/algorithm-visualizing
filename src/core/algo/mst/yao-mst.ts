/**
 * yao-mst.ts – Yao's Bucketed Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Yao's algorithm keeps the Boruvka idea of growing many components at once,
 * but replaces the "scan every edge for every component" step with a bucket
 * priority queue. Each vertex stores its incident edges in one bucket per
 * weight class, ordered from lightest to heaviest. A round scans the classes in
 * increasing order and offers each bucket edge to the current minimum of both
 * endpoint components. Once every component has a cheapest outgoing edge, the
 * chosen edges are merged. Bucketing turns the per-round cost into
 * O(E + V log log V) for integer weights, giving O(E log log V) overall.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log log V) with bucketed weight classes
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The weight class being scanned is shown in the caption.
 *   - An edge offered to a component is YELLOW (comparing).
 *   - A chosen edge turns GREEN (sorted) when its components merge.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Same greedy cut rule as Boruvka, different priority-queue machinery.
 *   - Works best when edge weights come from a small integer universe.
 *   - Naturally parallel: every component chooses independently.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

/** A tiny union-find for component tracking. */
class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (this.parent.get(x) === undefined) {
            this.parent.set(x, x);
        }
        const root = this.parent.get(x) as string;
        if (root !== x) {
            this.parent.set(x, this.find(root));
        }
        return this.parent.get(x) as string;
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
 * The Yao MST generator.
 *
 * @param input `{ edges, vertices }` – an undirected weighted edge list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { edges?: Array<[string, string, number]>; vertices?: string[] } | null) ?? {};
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

    const nodes: VisualEntity[] = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    // One bucket list per vertex, indexed by weight class.
    const ranks = [...new Set(edgeList.map(([, , weight]) => weight))].sort((a, b) => a - b);
    const rankOf = new Map(ranks.map((weight, rank) => [weight, rank]));
    const buckets = new Map<string, Map<number, number[]>>();
    for (const vertex of vertices) {
        buckets.set(vertex, new Map());
    }
    edgeList.forEach(([a, b, weight], index) => {
        const rank = rankOf.get(weight) ?? 0;
        for (const vertex of [a, b]) {
            const byRank = buckets.get(vertex) ?? new Map<number, number[]>();
            byRank.set(rank, [...(byRank.get(rank) ?? []), index]);
            buckets.set(vertex, byRank);
        }
    });

    const uf = new UnionFind();
    const accepted = new Set<number>();
    let step = 0;
    let rounds = 0;

    const totalWeight = (): number =>
        [...accepted].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const componentCount = (): number => {
        const roots = new Set<string>();
        for (const vertex of vertices) {
            roots.add(uf.find(vertex));
        }
        return roots.size;
    };

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Yao's MST on ${vertices.length} vertices and ${edgeList.length} edges – bucketing every vertex's incident edges by weight class (${ranks.length} classes).`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { rounds: 0, accepted: 0, totalWeight: 0, weightClasses: ranks.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Every vertex starts in its own component – ${componentCount()} components.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { rounds: 0, accepted: 0, totalWeight: 0, components: componentCount() },
    };
    step += 1;

    while (componentCount() > 1) {
        rounds += 1;
        for (const edge of edges) {
            edge.state = "idle";
        }
        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Round ${rounds}: ${componentCount()} components remain, so each one looks for its cheapest outgoing edge.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: {
                rounds,
                accepted: accepted.size,
                totalWeight: totalWeight(),
                components: componentCount(),
            },
        };
        step += 1;

        const cheapest = new Map<string, { edge: number; weight: number }>();
        for (let rank = 0; rank < ranks.length; rank += 1) {
            yield {
                stepNumber: step,
                entities: nodes.map((n) => ({ ...n })),
                edges: edges.map((e) => ({ ...e })),
                description: `Round ${rounds}: scanning weight class ${rank} (weight ${ranks[rank]}).`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { rounds, accepted: accepted.size, totalWeight: totalWeight(), rank },
            };
            step += 1;

            let offered = 0;
            for (const vertex of vertices) {
                for (const index of buckets.get(vertex)?.get(rank) ?? []) {
                    const [a, b, weight] = edgeList[index] ?? [];
                    if (!a || !b) {
                        continue;
                    }
                    const ra = uf.find(a);
                    const rb = uf.find(b);
                    if (ra === rb) {
                        continue;
                    }
                    offered += 1;
                    const edge = edges[index];
                    if (edge) {
                        edge.state = "comparing";
                    }
                    if (!cheapest.has(ra)) {
                        cheapest.set(ra, { edge: index, weight });
                    }
                    if (!cheapest.has(rb)) {
                        cheapest.set(rb, { edge: index, weight });
                    }
                }
            }

            yield {
                stepNumber: step,
                entities: nodes.map((n) => ({ ...n })),
                edges: edges.map((e) => ({ ...e })),
                description: `Round ${rounds}, class ${rank}: ${offered} bucket edge(s) offered to their components.`,
                codeLineNumber: 4,
                layout: "graph",
                meta: {
                    rounds,
                    accepted: accepted.size,
                    totalWeight: totalWeight(),
                    rank,
                    offered,
                },
            };
            step += 1;

            if (cheapest.size === componentCount()) {
                break;
            }
        }

        if (cheapest.size === 0) {
            break;
        }

        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Round ${rounds}: ${cheapest.size} component(s) kept a lightest outgoing edge.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: {
                rounds,
                accepted: accepted.size,
                totalWeight: totalWeight(),
                chosen: cheapest.size,
            },
        };
        step += 1;

        for (const { edge } of cheapest.values()) {
            const [a, b] = edgeList[edge] ?? [];
            if (!a || !b) {
                continue;
            }
            if (uf.union(a, b)) {
                accepted.add(edge);
                const visual = edges[edge];
                if (visual) {
                    visual.state = "sorted";
                }
            }
        }

        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Round ${rounds}: merged along the chosen edges – ${accepted.size} accepted, total weight ${totalWeight()}.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: {
                rounds,
                accepted: accepted.size,
                totalWeight: totalWeight(),
                components: componentCount(),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: ${accepted.size} edge(s) in the minimum spanning tree with total weight ${totalWeight()}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            rounds,
            accepted: accepted.size,
            totalWeight: totalWeight(),
            components: componentCount(),
        },
    };
}

/** The Yao MST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "yao-mst",
    name: "Yao's MST",
    category: "mst",
    complexity: { time: "O(E log log V)", space: "O(V + E)" },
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
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build one weight bucket per vertex, ordered by weight class",
        "start with every vertex in its own component",
        "repeat until one component remains",
        "scan weight classes from lightest to heaviest",
        "for each vertex, offer its bucket edges to the component minimum",
        "keep the lightest outgoing edge found for each component",
        "merge components along the chosen edges and add them to the MST",
        "done: the accepted edges form a minimum spanning tree",
    ],
    education: {
        intuition:
            "Boruvka's algorithm is easy to state but wasteful: every round rescans every edge to find each component's cheapest way out. Yao's idea is to pre-bucket each vertex's incident edges by weight class so that a component can find its lightest outgoing edge by looking at the smallest non-empty buckets first. Buckets replace comparisons with array indexing, which is why the bound drops to O(E log log V) for small integer weight universes.",
        invariants: [
            "Every accepted edge joins two different components, so the accepted set stays a forest.",
            "Within a round, a component's stored edge is the lightest outgoing edge seen so far.",
            "The number of components strictly decreases in every round that finds an edge.",
        ],
        correctness:
            "The cut property says the lightest edge leaving any component is safe for some minimum spanning tree. Yao's round finds exactly that edge for every component because weight classes are scanned in increasing order and every incident edge sits in its class. Merging all chosen edges therefore preserves the invariant that the accepted forest is contained in some minimum spanning tree. When one component remains, the forest is a spanning tree and hence minimum.",
        complexityRationale:
            "Each round scans each weight class once per vertex, so the bucketed search costs O(V + E) plus the cost of finding non-empty classes, which is O(log log V) per vertex with a nested bucket structure. Components at least halve each round, so there are O(log V) rounds and O(E log log V) total time. Buckets store each edge twice, O(V + E) space.",
        uses: [
            "MST computation when weights are small integers",
            "Parallel and distributed spanning-tree algorithms that grow many components at once",
            "Teaching the trade-off between comparison-based heaps and direct-address buckets",
        ],
        references: [
            "A. C. Yao, An O(|E| log log |V|) algorithm for finding minimum spanning trees, Information Processing Letters 1975",
            "J. Cheriton and R. E. Tarjan, Finding minimum spanning trees, SIAM Journal on Computing 1976",
            "R. E. Tarjan, Data Structures and Network Algorithms, SIAM 1983",
        ],
        workedExample:
            "With weights 1, 2, 2, 3, 4, 5, 6, 8, 10 there are eight weight classes. In round one, class 0 offers B-C (weight 1) to the B and C components. Class 1 offers A-C (2) to the A and C components and D-E (2) to D and E. Merging the chosen edges leaves three components: A, B, C together, D and E together, and F alone. Round two scans the same buckets again: E-F (3) links D-E to F and B-D (5) links A-B-C to D-E, leaving one component. The five accepted edges weigh 13 in total.",
    },
};

export default module;

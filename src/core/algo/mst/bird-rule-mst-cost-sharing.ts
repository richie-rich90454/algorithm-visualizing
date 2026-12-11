/**
 * bird-rule-mst-cost-sharing.ts – Bird's Rule for MST Cost Sharing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A group of players must be connected to a common source, and the cheapest
 * way to do that is a minimum spanning tree. Who should pay for it? This is
 * the minimum cost spanning tree game: a coalition S can always connect
 * S ∪ {source} on its own, so a fair allocation should never charge S more
 * than that stand-alone cost.
 *
 * Bird's rule is refreshingly direct:
 *
 *   1. Root the MST at the source.
 *   2. Run Prim from the source.
 *   3. Every vertex except the source pays the cost of the edge that first
 *      connected it to the growing tree; the source pays nothing.
 *
 * The shares add up to the MST cost, and every coalition pays at most what it
 * would pay alone, so the allocation lies in the core of the game.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V²) with a simple Prim scan
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex added in the current Prim step is YELLOW (active).
 *   - Tree edges are GREEN (sorted).
 *   - The source is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Budget balanced: shares sum to the MST cost.
 *   - Core stable: no coalition can do better on its own.
 *   - Depends on the root and on Prim's tie-breaking.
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

/** Build node entities with state overrides. */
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

/** Build undirected edge entities with state overrides. */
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

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Edge[]; root?: string } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "C", "D", "E"];
    const edges: Edge[] = task.edges ?? [
        ["S", "A", 4],
        ["S", "B", 6],
        ["A", "B", 2],
        ["A", "C", 5],
        ["B", "C", 1],
        ["B", "D", 7],
        ["C", "D", 3],
        ["C", "E", 8],
        ["D", "E", 2],
    ];
    const root = task.root && vertices.includes(task.root) ? task.root : (vertices[0] as string);

    const adjacency = new Map<string, Array<[string, number, number]>>(
        vertices.map((v) => [v, []]),
    );
    edges.forEach(([a, b, weight], index) => {
        adjacency.get(a)?.push([b, weight, index]);
        adjacency.get(b)?.push([a, weight, index]);
    });

    const inTree = new Set<string>([root]);
    const share = new Map<string, number>([[root, 0]]);
    const treeEdges = new Set<number>();
    let step = 0;

    const snap = (
        description: string,
        line: number,
        options: {
            active?: string;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const nodeStates = new Map<string, EntityState>();
        nodeStates.set(root, "highlight");
        for (const v of inTree) {
            nodeStates.set(v, "sorted");
        }
        if (options.active) {
            nodeStates.set(options.active, "active");
        }
        const edgeStates = new Map<number, EntityState>();
        for (const index of treeEdges) {
            edgeStates.set(index, "sorted");
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, nodeStates),
            edges: makeEdges(edges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: vertices.length,
                connected: inTree.size,
                total: [...share.values()].reduce((sum, value) => sum + value, 0),
                ...options.meta,
            },
        };
    };

    yield snap(`Root the tree at the source ${root}; only the source is connected.`, 0);
    step += 1;

    yield snap(`The source pays nothing; every other player pays its joining edge.`, 3, {
        meta: { shares: Object.fromEntries(share) },
    });
    step += 1;

    while (inTree.size < vertices.length) {
        let best: { vertex: string; from: string; weight: number; edge: number } | null = null;
        for (const u of inTree) {
            for (const [v, weight, edgeIndex] of adjacency.get(u) ?? []) {
                if (inTree.has(v)) {
                    continue;
                }
                if (best === null || weight < best.weight) {
                    best = { vertex: v, from: u, weight, edge: edgeIndex };
                }
            }
        }
        if (best === null) {
            yield snap("The remaining vertices are unreachable from the source.", 4, {
                meta: { connected: false },
            });
            return;
        }

        yield snap(
            `Prim considers the cheapest frontier edge ${best.from}–${best.vertex} of cost ${best.weight}.`,
            1,
            { active: best.vertex, meta: { edge: `${best.from}-${best.vertex}` } },
        );
        step += 1;

        inTree.add(best.vertex);
        treeEdges.add(best.edge);
        share.set(best.vertex, best.weight);

        yield snap(
            `${best.vertex} joins through ${best.from} and pays ${best.weight}.`,
            2,
            {
                active: best.vertex,
                meta: {
                    shares: Object.fromEntries(share),
                    lastShare: best.weight,
                },
            },
        );
        step += 1;
    }

    const total = [...share.values()].reduce((sum, value) => sum + value, 0);
    yield snap(`All vertices connected; the shares add up to the MST cost ${total}.`, 4, {
        meta: { shares: Object.fromEntries(share) },
    });
    step += 1;

    yield snap(
        `Bird allocation complete: ${[...share].map(([v, value]) => `${v}=${value}`).join(", ")}.`,
        5,
        {
            meta: {
                shares: Object.fromEntries(share),
                total,
                done: true,
            },
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine the source is already connected and players join one by one. When you are the next vertex pulled into the tree, the edge that pulls you is the price of your connection, so that is exactly what you pay. Vertices that join early may pay a lot, but they were the ones making the connection possible; the source pays nothing because it is the anchor everyone else connects to.",
        invariants: [
            "Tree vertices form a connected set containing the source.",
            "Each non-source share equals the cost of a distinct tree edge.",
            "The sum of all shares equals the MST cost.",
        ],
        correctness:
            "Prim adds exactly V−1 edges, each assigned to the vertex it first connects, so the shares sum to the MST cost. For core stability, take any coalition S. Consider the first moment the tree reaches a vertex of S ∪ {source}: the joining edge has one endpoint already connected and one in S ∪ {source}, and its cost is exactly the share of that new vertex. Inducting over the order in which S ∪ {source} joins shows the shares of S never exceed the cost of the edges Prim used to connect S ∪ {source}, which is at most the cheapest way to connect it alone.",
        complexityRationale:
            "Each Prim step scans the frontier of the tree, which is at most all edges, for O(V² + E) total work with the simple array implementation. The tree, share map, and adjacency lists use O(V + E) space.",
        uses: [
            "Sharing the cost of a shared infrastructure network among users",
            "Fair water, power, or fiber connection charges",
            "Cooperative game theory examples of core allocations",
        ],
        references: [
            "Bird, On cost allocation for a spanning tree: a game theoretic approach (1976)",
            "Dutta and Ray, A concept of egalitarianism under participation constraints (1989)",
            "Jain and Mahdian, Cost sharing, chapter in Algorithmic Game Theory",
        ],
        workedExample:
            "On the path S-A (2), A-B (3), S-B (9), rooted at S, Prim takes S-A (2) then A-B (3). Shares are S=0, A=2, B=3, totaling 5, the MST cost. Coalition {B} alone would need 9 to reach S, which is more than B's share of 3, so B cannot object.",
    },
    id: "bird-rule-mst-cost-sharing",
    name: "Bird Rule (MST Cost Sharing)",
    category: "mst",
    complexity: { time: "O(V²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "C", "D", "E"],
        edges: [
            ["S", "A", 4],
            ["S", "B", 6],
            ["A", "B", 2],
            ["A", "C", 5],
            ["B", "C", 1],
            ["B", "D", 7],
            ["C", "D", 3],
            ["C", "E", 8],
            ["D", "E", 2],
        ],
        root: "S",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "choose a root and initialize the tree with the root only",
        "grow the tree with Prim: add the cheapest edge from the tree to a new vertex",
        "when vertex v joins through edge (u,v) of cost w, record share(v) ← w",
        "the root's share is 0; every other vertex pays exactly its joining edge",
        "the shares sum to the MST cost, so the allocation is efficient",
        "return shares; each coalition pays at most its stand-alone connection cost",
    ],
};

export default module;

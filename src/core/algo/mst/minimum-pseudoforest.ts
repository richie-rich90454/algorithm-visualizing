/**
 * minimum-pseudoforest.ts – Minimum-Weight Pseudoforest
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pseudoforest is an undirected graph in which every connected component
 * contains at most one cycle. Equivalently, a component with v vertices holds
 * at most v edges. Pseudoforests are the independent sets of the bicircular
 * matroid, so the usual matroid greedy algorithm applies:
 *
 *   - Sort edges by increasing weight.
 *   - Add an edge if the result is still a pseudoforest.
 *
 * The independence test needs one bit per component: whether it already has a
 * cycle. A merge is allowed unless both components are already cyclic, and a
 * same-component edge is allowed only while that component is acyclic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) – dominated by the sort
 *   Space: O(V) for the union-find
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being considered is YELLOW (comparing).
 *   - Accepted edges are GREEN (sorted).
 *   - Rejected edges flash RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Greedy is optimal because pseudoforests form a matroid.
 *   - Every component ends with exactly one cycle or is a tree.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface PseudoforestInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/**
 * The minimum pseudoforest generator.
 *
 * @param input `{ vertices, edges }` – an undirected weighted edge list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PseudoforestInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F", "G"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 1],
        ["D", "E", 1],
        ["E", "F", 1],
        ["A", "C", 2],
        ["D", "F", 2],
        ["E", "G", 2],
        ["C", "D", 3],
        ["C", "E", 4],
    ];

    const position = new Map(vertices.map((label, index) => [label, index]));
    const parent = vertices.map((_, index) => index);
    const cyclic = vertices.map(() => false);

    const find = (vertex: number): number => {
        let root = vertex;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        let cursor = vertex;
        while (parent[cursor] !== cursor) {
            const next = parent[cursor] as number;
            parent[cursor] = root;
            cursor = next;
        }
        return root;
    };

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: "unvisited" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));

    const edges: VisualEdge[] = edgeList.map(([from, to, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    const accepted: number[] = [];
    let step = 0;

    const totalWeight = (): number =>
        accepted.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const snapshot = (message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            accepted: accepted.length,
            totalWeight: totalWeight(),
            acceptedEdges: [...accepted],
        },
    });

    yield snapshot(
        `${vertices.length} vertices start as acyclic components – no edges chosen yet.`,
        0,
    );
    step += 1;

    const order = edgeList
        .map((_, index) => index)
        .sort((a, b) => (edgeList[a]?.[2] ?? 0) - (edgeList[b]?.[2] ?? 0) || a - b);

    yield snapshot(
        `Edges sorted by weight: ${order.map((index) => `${edgeList[index]?.[0]}–${edgeList[index]?.[1]}(${edgeList[index]?.[2]})`).join(", ")}.`,
        1,
    );
    step += 1;

    for (const index of order) {
        const [from, to, weight] = edgeList[index] ?? ["", "", 0];
        const edge = edges[index];
        if (!edge) {
            continue;
        }
        edge.state = "comparing";
        yield snapshot(`Consider ${from}–${to} (weight ${weight}).`, 2);
        step += 1;

        const rootFrom = find(position.get(from) ?? 0);
        const rootTo = find(position.get(to) ?? 0);

        if (rootFrom !== rootTo) {
            if (cyclic[rootFrom] && cyclic[rootTo]) {
                edge.state = "swapped";
                yield snapshot(
                    `Reject ${from}–${to}: both components already contain a cycle.`,
                    5,
                );
                step += 1;
                continue;
            }
            parent[rootTo] = rootFrom;
            cyclic[rootFrom] = cyclic[rootFrom] || cyclic[rootTo];
            accepted.push(index);
            edge.state = "sorted";
            yield snapshot(
                `Add ${from}–${to}: the components merge without creating a second cycle.`,
                3,
            );
            step += 1;
            continue;
        }

        if (!cyclic[rootFrom]) {
            cyclic[rootFrom] = true;
            accepted.push(index);
            edge.state = "sorted";
            yield snapshot(`Add ${from}–${to}: this component now has exactly one cycle.`, 4);
            step += 1;
        } else {
            edge.state = "swapped";
            yield snapshot(`Reject ${from}–${to}: the component is already cyclic.`, 5);
            step += 1;
        }
    }

    yield snapshot(
        `Done – ${accepted.length} edges with total weight ${totalWeight()} form a minimum pseudoforest.`,
        6,
    );
}

/** The minimum pseudoforest module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Allow spanning-forest components to hold one extra edge, so each may carry a single cycle. Because that family is a matroid, sorting by weight and adding any edge that keeps the family closed is optimal. A union-find with one cycle bit per component decides membership in constant time.",
        invariants: [
            "Every component of the accepted edges contains at most one cycle.",
            "Accepted edges never form two cycles inside one component.",
            "The accepted set is a maximal independent set of the bicircular matroid.",
        ],
        correctness:
            "Pseudoforests are exactly the independent sets of the bicircular matroid. The greedy algorithm over a matroid returns a minimum-weight basis when edges are processed in increasing weight, because the exchange property guarantees that no cheaper completion is lost by taking a currently safe edge. The union-find test accepts exactly the edges whose addition preserves the one-cycle-per-component invariant.",
        complexityRationale:
            "Sorting the edges costs O(E log E). Each edge performs two union-find finds with path compression, nearly constant, so the scan is O(E α(V)). The parent and cycle arrays use O(V) space.",
        uses: [
            "Network design where one redundant link per component is allowed",
            "Approximating survivable network layouts",
            "Teaching matroid greedy beyond spanning trees",
        ],
        references: [
            "Matthews and Oxley, Coherent Matroids and Pseudoforests, 1992",
            "Oxley, Matroid Theory, 2011",
        ],
        workedExample:
            "On the demo graph, edges of weight 1 connect A-B-C and D-E-F. Weight-2 edges A-C and D-F each close one cycle, and E-G attaches a tree. The weight-3 edge C-D is rejected because both sides already have a cycle. The final pseudoforest has 7 edges of total weight 10.",
    },
    id: "minimum-pseudoforest",
    name: "Minimum Pseudoforest",
    category: "mst",
    complexity: { time: "O(E log E)", space: "O(V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F", "G"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 1],
            ["D", "E", 1],
            ["E", "F", 1],
            ["A", "C", 2],
            ["D", "F", 2],
            ["E", "G", 2],
            ["C", "D", 3],
            ["C", "E", 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize every vertex as its own acyclic component",
        "sort edges by increasing weight",
        "consider the next edge u–v",
        "if u and v are in different components and not both cyclic: add and merge",
        "if u and v are in the same acyclic component: add and mark it cyclic",
        "otherwise reject the edge",
        "done: accepted edges form a minimum-weight pseudoforest",
    ],
};

export default module;

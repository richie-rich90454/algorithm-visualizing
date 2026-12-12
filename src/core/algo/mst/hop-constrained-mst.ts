/**
 * hop-constrained-mst.ts – Hop-Constrained Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hop-constrained spanning tree limits the number of edges on every
 * root-to-vertex path to at most H. Minimizing total weight under that limit
 * is the hop-constrained MST problem (HMST), which is NP-hard in general and
 * is solved here exactly for small graphs by enumerating layer assignments.
 *
 * The key observation: in any tree, assign each vertex the layer equal to its
 * distance from the root. Every non-root vertex then has its parent in the
 * previous layer. Conversely, any assignment of vertices to layers 1..H with
 * no empty layer below a used one defines a valid tree by giving each vertex
 * its cheapest edge to the previous layer. So minimizing over layerings is
 * exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(H^(n-1) · (n + m)) – exponential, exact for small graphs
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are labeled with their layer, e.g. "C@2".
 *   - Chosen parent edges are CYAN (path); other edges stay IDLE.
 *   - An invalid layering (empty layer) is marked RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With H >= n - 1 the hop limit is vacuous and the answer equals the MST.
 *   - With H = 1 only a star rooted at the root is feasible.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

/**
 * The Hop-Constrained MST generator.
 *
 * @param input `{ vertices, edges, root, hopLimit }` – undirected weighted graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            root?: string;
            hopLimit?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 3],
        ["B", "C", 1],
        ["B", "D", 2],
        ["C", "D", 1],
        ["A", "D", 6],
    ];
    const root = task.root ?? "A";
    const n = vertices.length;
    const hopLimit = Math.max(1, Math.min(task.hopLimit ?? 2, Math.max(1, n - 1)));
    const index = new Map<string, number>(vertices.map((vertex, i) => [vertex, i]));
    const rootIndex = index.get(root) ?? 0;
    const others = vertices.map((_, i) => i).filter((i) => i !== rootIndex);

    const nodes = makeGraphNodes(vertices);

    const makeEdges = (chosen: Set<number>, invalidEdge = -1): VisualEdge[] =>
        edgeList.map(([u, v, weight], i) => ({
            id: `edge-${i}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: String(weight),
            state: i === invalidEdge ? "error" : chosen.has(i) ? "path" : "idle",
            directed: false,
        }));

    const totalAssignments = Math.pow(hopLimit, others.length);
    let step = 0;

    yield {
        stepNumber: step,
        entities: nodes.map((node, i) => ({
            ...node,
            label: i === rootIndex ? `${vertices[i]}@0` : (vertices[i] as string),
            state: i === rootIndex ? "sorted" : "unvisited",
            metadata: { ...node.metadata, layer: i === rootIndex ? 0 : -1 },
        })),
        edges: makeEdges(new Set()),
        description: `Hop-constrained MST rooted at ${root} with hop limit H = ${hopLimit} – enumerate ${totalAssignments} layer assignment(s).`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { hopLimit, assignments: totalAssignments },
    };
    step += 1;

    let bestCost = Infinity;
    let bestChosen: number[] = [];
    let bestLayers: number[] = [];
    let bestCode = -1;

    for (let code = 0; code < totalAssignments; code += 1) {
        const layers = new Array<number>(n).fill(0);
        let rest = code;
        for (const vertex of others) {
            layers[vertex] = 1 + (rest % hopLimit);
            rest = Math.floor(rest / hopLimit);
        }
        const maxLayer = Math.max(...layers);
        const label = others.map((vertex) => `${vertices[vertex]}:${layers[vertex]}`).join(" ");

        yield {
            stepNumber: step,
            entities: nodes.map((node, i) => ({
                ...node,
                label: `${vertices[i]}@${layers[i]}`,
                state: layers[i] === 0 ? "sorted" : "comparing",
                metadata: { ...node.metadata, layer: layers[i] ?? 0 },
            })),
            edges: makeEdges(new Set()),
            description: `Layering ${label} – every vertex may only connect to the previous layer.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { code, layers: layers.join(",") },
        };
        step += 1;

        let valid = true;
        for (let layer = 2; layer <= maxLayer; layer += 1) {
            if (!layers.some((value) => value === layer - 1)) {
                valid = false;
            }
        }
        if (!valid) {
            yield {
                stepNumber: step,
                entities: nodes.map((node) => ({ ...node })),
                edges: makeEdges(new Set(), 0),
                description: `Layering ${label} is invalid – a used layer has an empty predecessor layer.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { code, valid: false },
            };
            step += 1;
            continue;
        }

        const chosen = new Set<number>();
        let cost = 0;
        for (let vertex = 0; vertex < n; vertex += 1) {
            const layer = layers[vertex] ?? 0;
            if (layer === 0) {
                continue;
            }
            let bestEdge = -1;
            let bestWeight = Infinity;
            edgeList.forEach(([u, v, weight], i) => {
                const a = index.get(u) ?? -1;
                const b = index.get(v) ?? -1;
                const other = a === vertex ? b : b === vertex ? a : -1;
                if (other >= 0 && layers[other] === layer - 1 && weight < bestWeight) {
                    bestWeight = weight;
                    bestEdge = i;
                }
            });
            if (bestEdge < 0) {
                valid = false;
                break;
            }
            chosen.add(bestEdge);
            cost += bestWeight;
        }

        if (!valid) {
            yield {
                stepNumber: step,
                entities: nodes.map((node) => ({ ...node })),
                edges: makeEdges(new Set(), 0),
                description: `Layering ${label} is invalid – some vertex has no edge to the previous layer.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { code, valid: false },
            };
            step += 1;
            continue;
        }

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeEdges(chosen),
            description: `Layering ${label}: each vertex takes its cheapest edge to the previous layer, total cost ${cost}.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { code, cost },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeEdges(chosen),
            description: `Score of layering ${label} is ${cost}${cost < bestCost ? " – a new best" : ` – best stays ${bestCost}`}.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { code, cost, bestCost: Math.min(bestCost, cost) },
        };
        step += 1;

        if (cost < bestCost) {
            bestCost = cost;
            bestChosen = [...chosen];
            bestLayers = [...layers];
            bestCode = code;
            yield {
                stepNumber: step,
                entities: nodes.map((node) => ({ ...node })),
                edges: makeEdges(chosen),
                description: `Best layering updated to ${label} with cost ${cost}.`,
                codeLineNumber: 5,
                layout: "graph",
                meta: { code, bestCost },
            };
            step += 1;
        }
    }

    const bestSet = new Set(bestChosen);
    yield {
        stepNumber: step,
        entities: nodes.map((node, i) => ({
            ...node,
            label: `${vertices[i]}@${bestLayers[i] ?? 0}`,
            state: "sorted",
            metadata: { ...node.metadata, layer: bestLayers[i] ?? 0 },
        })),
        edges: makeEdges(bestSet),
        description: `Done – best hop-constrained spanning tree has cost ${bestCost} at layering code ${bestCode}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { bestCost, bestCode } as Record<string, MetaValue>,
    };
}

/** The Hop-Constrained MST module, registered with the engine. */
const module: AlgorithmModule = {

    education: {
        intuition:
            "In any tree, group vertices by their distance from the root. Each vertex's parent lies exactly one layer closer, so once the layers are fixed the cheapest tree for those layers picks each vertex's cheapest edge to the previous layer. Trying every layer assignment therefore finds the best hop-constrained tree.",
        invariants: [
            "Layer 0 contains only the root.",
            "Every vertex in layer k > 0 has exactly one parent in layer k - 1.",
            "Layers 1 through the maximum used layer are all nonempty.",
        ],
        correctness:
            "Any spanning tree of height at most H induces a valid layering by distance, and its cost is at least the layering score because the score uses the cheapest parent edge for each vertex. Conversely, every valid layering's chosen edges form a connected acyclic spanning subgraph of height at most H. Taking the minimum over layerings therefore equals the minimum over feasible trees.",
        complexityRationale:
            "There are H^(n-1) layerings, and scoring one scans every vertex and edge, giving O(H^(n-1) · (n + m)) time. Only the layer array, chosen set, and graph entities are stored, O(n + m) space. The problem is NP-hard in general, so exponential time is expected for an exact method.",
        uses: [
            "Designing networks with a bounded number of hops between routers",
            "Broadcast and multicast trees with delay measured in hops",
            "Clustering hierarchies where depth must stay small",
        ],
        references: [
            "Gouveia, \"Using the Miller-Tucker-Zemlin Constraints to Formulate the Hop-Constrained Minimum Spanning Tree Problem\", Computers & Operations Research, 1995",
            "Dahl, Gouveia, Requejo, \"On Formulations and Methods for the Hop-Constrained Minimum Spanning Tree Problem\", 2006",
        ],
        workedExample:
            "For the default graph rooted at A with H = 2, the unconstrained MST is A–B, B–C, C–D with cost 3, but D sits three hops away. The best H = 2 layering is B:1, C:2, D:2, giving A–B (1), B–C (1), B–D (2) for cost 4.",
    },
    id: "hop-constrained-mst",
    name: "Hop-Constrained MST",
    category: "mst",
    complexity: { time: "O(H^(n-1) · (n + m))", space: "O(n + m)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 3],
            ["B", "C", 1],
            ["B", "D", 2],
            ["C", "D", 1],
            ["A", "D", 6],
        ],
        root: "A",
        hopLimit: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "fix the root in layer 0",
        "enumerate every assignment of the other vertices to layers 1..H",
        "skip assignments with an empty layer below a used layer",
        "for each vertex take its cheapest edge to the previous layer",
        "sum the chosen edges to score the layering",
        "keep the layering with the smallest score",
        "done: chosen parents form a spanning tree of height at most H",
    ],
};

export default module;

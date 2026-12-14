/**
 * lightgcn.ts - LightGCN Embedding Propagation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LightGCN is a recommendation model that keeps only the neighborhood
 * aggregation of a graph convolution and drops the weight matrices and the
 * nonlinearities. User and item embeddings start from a feature vector, and
 * each layer replaces every node by the normalized sum of its neighbors'
 * embeddings from the previous layer. The final embedding of a node is the
 * average of its embeddings across all layers, which mixes short and long
 * range signals. A user-item score is simply the dot product of the two final
 * embeddings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * (U + I + E)) for K layers, U users, I items, E edges
 *   Space: O((K + 1) * (U + I)) to keep every layer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Users sit in the left column and items in the right column.
 *   - Graph edges show which user interacted with which item.
 *   - Meta carries the layer number and the current embedding of every node.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Graph {
    users: number;
    items: number;
    edges: Array<[number, number]>;
    feature: number[];
}

/** Positions: users in the left column, items in the right column. */
function position(node: number, users: number): { x: number; y: number } {
    if (node < users) return { x: 0, y: node * 3 };
    return { x: 6, y: (node - users) * 3 };
}

function makeEntities(graph: Graph, embedding: number[], active: number): VisualEntity[] {
    const total = graph.users + graph.items;
    const entities: VisualEntity[] = [];
    for (let node = 0; node < total; node += 1) {
        const isUser = node < graph.users;
        const { x, y } = position(node, graph.users);
        const state: EntityState =
            node === active ? "active" : isUser ? "visited" : "highlight";
        entities.push({
            id: `${isUser ? "user" : "item"}-${isUser ? node : node - graph.users}`,
            type: "node" as const,
            label: (embedding[node] ?? 0).toFixed(3),
            value: embedding[node] ?? 0,
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { node, kind: isUser ? "user" : "item", embedding: embedding[node] ?? 0 },
        });
    }
    return entities;
}

function makeEdges(graph: Graph, active: number): VisualEdge[] {
    return graph.edges.map(([u, i], index) => ({
        id: `edge-${u}-${i}`,
        sourceId: `user-${u}`,
        targetId: `item-${i}`,
        label: "",
        state: index === active ? "path" : "idle",
        directed: false,
    }));
}

/** The LightGCN propagation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<Graph> & { layers?: number } | null) ?? {};
    const graph: Graph = {
        users: typeof task.users === "number" ? Math.max(1, Math.floor(task.users)) : 3,
        items: typeof task.items === "number" ? Math.max(1, Math.floor(task.items)) : 3,
        edges: task.edges ?? [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 2],
            [2, 0],
            [2, 2],
        ],
        feature: task.feature ?? [1, -0.5, 0.5, 0.8, -0.2, 0.4],
    };
    const layers = Math.max(1, Math.min(5, Math.floor(task.layers ?? 2)));
    const total = graph.users + graph.items;

    const neighborUsers: number[][] = Array.from({ length: graph.users }, () => []);
    const neighborItems: number[][] = Array.from({ length: graph.items }, () => []);
    for (const [u, i] of graph.edges) {
        if (u >= 0 && u < graph.users && i >= 0 && i < graph.items) {
            neighborUsers[u]!.push(i);
            neighborItems[i]!.push(u);
        }
    }

    let current = new Array<number>(total).fill(0);
    for (let node = 0; node < total; node += 1) current[node] = graph.feature[node] ?? 0;
    const layerEmbeddings: number[][] = [current.slice()];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(graph, current, -1),
        edges: makeEdges(graph, -1),
        description: `LightGCN on ${graph.users} users, ${graph.items} items, ${graph.edges.length} edges for ${layers} layers.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { layer: 0, embeddings: [...current], layers },
    };
    step += 1;

    for (let layer = 1; layer <= layers; layer += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(graph, current, -1),
            edges: makeEdges(graph, -1),
            description: `Layer ${layer}: propagate embeddings along the user-item graph.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { layer, embeddings: [...current], layers },
        };
        step += 1;

        const next = new Array<number>(total).fill(0);
        for (let u = 0; u < graph.users; u += 1) {
            let sum = 0;
            for (const i of neighborUsers[u]!) {
                const norm = 1 / Math.sqrt(Math.max(1, neighborUsers[u]!.length) * Math.max(1, neighborItems[i]!.length));
                sum += (current[graph.users + i] ?? 0) * norm;
            }
            next[u] = sum;
        }
        const userView = current.slice();
        for (let u = 0; u < graph.users; u += 1) userView[u] = next[u] ?? 0;
        yield {
            stepNumber: step,
            entities: makeEntities(graph, userView, 0),
            edges: makeEdges(graph, 0),
            description: `Aggregate item neighbors into each user with 1/sqrt(deg_u * deg_i) weights.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { layer, embeddings: [...userView], layers },
        };
        step += 1;

        for (let i = 0; i < graph.items; i += 1) {
            let sum = 0;
            for (const u of neighborItems[i]!) {
                const norm = 1 / Math.sqrt(Math.max(1, neighborUsers[u]!.length) * Math.max(1, neighborItems[i]!.length));
                sum += (current[u] ?? 0) * norm;
            }
            next[graph.users + i] = sum;
        }
        yield {
            stepNumber: step,
            entities: makeEntities(graph, next, graph.users),
            edges: makeEdges(graph, 0),
            description: `Aggregate user neighbors into each item using the previous layer's embeddings.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { layer, embeddings: [...next], layers },
        };
        step += 1;

        current = next;
        layerEmbeddings.push(current.slice());
        yield {
            stepNumber: step,
            entities: makeEntities(graph, current, -1),
            edges: makeEdges(graph, -1),
            description: `Store layer ${layer} as the new embedding set.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { layer, embeddings: [...current], layers },
        };
        step += 1;
    }

    const averaged = new Array<number>(total).fill(0);
    for (const layer of layerEmbeddings) {
        for (let node = 0; node < total; node += 1) averaged[node] = (averaged[node] ?? 0) + (layer[node] ?? 0);
    }
    for (let node = 0; node < total; node += 1) averaged[node] = (averaged[node] ?? 0) / layerEmbeddings.length;
    yield {
        stepNumber: step,
        entities: makeEntities(graph, averaged, -1),
        edges: makeEdges(graph, -1),
        description: `Average the ${layerEmbeddings.length} layer embeddings into the final representation.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { layer: layers, embeddings: [...averaged], layers },
    };
    step += 1;

    const scores: number[] = [];
    for (let u = 0; u < graph.users; u += 1) {
        for (let i = 0; i < graph.items; i += 1) {
            scores.push((averaged[u] ?? 0) * (averaged[graph.users + i] ?? 0));
        }
    }
    yield {
        stepNumber: step,
        entities: makeEntities(graph, averaged, -1),
        edges: makeEdges(graph, -1),
        description: `Score every user-item pair by the dot product of final embeddings.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { layer: layers, embeddings: [...averaged], layers, scores },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(graph, averaged, -1),
        edges: makeEdges(graph, -1),
        description: `Done: final embeddings average ${layers + 1} layers; best pair score ${Math.max(...scores).toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: { layer: layers, embeddings: [...averaged], layers, scores, done: true },
    };
}

/** The LightGCN module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of users and items as people and topics connected when someone touches a topic. One round of sharing blends each node with its neighbors; repeating that lets information travel several edges away. LightGCN says the useful part of a graph convolution is exactly this sharing, so it removes the learned mixing matrices and keeps only the normalized sums, then averages every round so a node keeps both its local and its distant context.",
        invariants: [
            "Each layer aggregates only from the previous layer, never from a partially updated layer.",
            "An edge (u, i) contributes with weight 1/sqrt(deg(u) * deg(i)), the same in both directions.",
            "The final embedding of a node is the unweighted mean of its embeddings from layer zero through layer K.",
        ],
        correctness:
            "The propagation is a fixed linear operator on the stacked embeddings, so the final representation is a polynomial in the normalized adjacency matrix applied to the input features. Symmetric normalization keeps the operator's spectral radius at most one, so repeated application neither explodes nor vanishes. Averaging all layers damps the high-frequency components that oversmoothing would otherwise amplify, and the dot-product score is the bilinear form induced by those averaged embeddings.",
        complexityRationale:
            "Each layer touches every node once and every edge twice, so a layer costs O(U + I + E) and K layers cost O(K (U + I + E)). Keeping every layer for the average needs O((K + 1)(U + I)) space.",
        uses: [
            "Collaborative filtering for products, music, and videos",
            "Any bipartite recommendation graph with implicit feedback",
            "A lightweight backbone for graph-based ranking models",
        ],
        references: [
            "He, Deng, Wang, Li, Zhang, and Wang, LightGCN: Simplifying and Powering Graph Convolution Network for Recommendation, SIGIR 2020",
            "Kipf and Welling, Semi-Supervised Classification with Graph Convolutional Networks, ICLR 2017",
        ],
        workedExample:
            "With three users and three items in a ring, a user connected to two items starts at 1.0 and receives the average of their normalized embeddings in the first layer. After two layers the value has mixed information from nodes two edges away, and averaging layers zero, one, and two keeps the original feature from being washed out.",
    },
    id: "lightgcn",
    name: "LightGCN",
    category: "ml-ai",
    complexity: { time: "O(K * (U + I + E))", space: "O((K + 1) * (U + I))" },
    defaultInput: {
        users: 3,
        items: 3,
        edges: [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 2],
            [2, 0],
            [2, 2],
        ],
        feature: [1, -0.5, 0.5, 0.8, -0.2, 0.4],
        layers: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize each user and item embedding from its feature",
        "for each propagation layer",
        "for each user, aggregate its item neighbors with symmetric normalization",
        "for each item, aggregate its user neighbors with symmetric normalization",
        "store the new embeddings as this layer's output",
        "average the embeddings over all layers including the input layer",
        "score each user-item pair with a dot product",
        "done: report the final embeddings and scores",
    ],
};

export default module;

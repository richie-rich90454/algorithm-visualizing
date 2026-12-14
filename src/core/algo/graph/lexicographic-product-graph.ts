/**
 * lexicographic-product-graph.ts – Lexicographic product G[H].
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The lexicographic product G[H] has vertex set V(G) × V(H). Two product
 * vertices (g1,h1) and (g2,h2) are adjacent when g1 and g2 are adjacent in G,
 * or when g1 = g2 and h1 and h2 are adjacent in H. In other words, every
 * vertex of G is replaced by a copy of H, and copies of adjacent vertices are
 * joined completely. The module checks every unordered pair of product
 * vertices against that rule and records the resulting edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((|V(G)| · |V(H)|)²) for the pairwise construction
 *   Space: O(|V(G)| · |V(H)| + |E(G[H])|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two factor graphs are shown first in BLUE and PURPLE.
 *   - Product vertices are YELLOW (active) as they are created.
 *   - Accepted product edges are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - |V(G[H])| = |V(G)| · |V(H)|.
 *   - If G has an edge then every H-fiber pair between the two copies is joined.
 *   - Taking H = K1 gives back G.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ProductInput {
    left?: string[];
    leftEdges?: Array<[string, string]>;
    right?: string[];
    rightEdges?: Array<[string, string]>;
}

const DEFAULT_LEFT = ["1", "2", "3"];
const DEFAULT_LEFT_EDGES: Array<[string, string]> = [["1", "2"], ["2", "3"]];
const DEFAULT_RIGHT = ["a", "b"];
const DEFAULT_RIGHT_EDGES: Array<[string, string]> = [["a", "b"]];

function normalize(
    vertices: string[] | undefined,
    edges: Array<[string, string]> | undefined,
    fallbackVertices: string[],
    fallbackEdges: Array<[string, string]>,
): { vertices: string[]; edges: Array<[string, string]> } {
    const chosenVertices = Array.isArray(vertices) && vertices.length > 0
        ? [...new Set(vertices.map(String))]
        : fallbackVertices;
    const allowed = new Set(chosenVertices);
    const source = Array.isArray(edges) ? edges : fallbackEdges;
    const chosenEdges = source
        .filter((edge) => Array.isArray(edge) && edge.length === 2)
        .map(([a, b]) => [String(a), String(b)] as [string, string])
        .filter(([a, b]) => a !== b && allowed.has(a) && allowed.has(b));
    return { vertices: chosenVertices, edges: chosenEdges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ProductInput | null) ?? {};
    const left = normalize(task.left, task.leftEdges, DEFAULT_LEFT, DEFAULT_LEFT_EDGES);
    const right = normalize(task.right, task.rightEdges, DEFAULT_RIGHT, DEFAULT_RIGHT_EDGES);

    const leftEdgeKey = new Set(left.edges.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)));
    const rightEdgeKey = new Set(right.edges.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)));
    const hasLeftEdge = (a: string, b: string): boolean =>
        a !== b && leftEdgeKey.has(a < b ? `${a}-${b}` : `${b}-${a}`);
    const hasRightEdge = (a: string, b: string): boolean =>
        a !== b && rightEdgeKey.has(a < b ? `${a}-${b}` : `${b}-${a}`);

    const factorNodes: VisualEntity[] = [
        ...left.vertices.map((label) => ({
            id: `left-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "highlight" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "left", label },
        })),
        ...right.vertices.map((label) => ({
            id: `right-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "visited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "right", label },
        })),
    ];
    const factorEdges: VisualEdge[] = [
        ...left.edges.map(([a, b]) => ({
            id: `left-edge-${a}-${b}`,
            sourceId: `left-${a}`,
            targetId: `left-${b}`,
            label: "",
            state: "idle" as const,
            directed: false,
        })),
        ...right.edges.map(([a, b]) => ({
            id: `right-edge-${a}-${b}`,
            sourceId: `right-${a}`,
            targetId: `right-${b}`,
            label: "",
            state: "idle" as const,
            directed: false,
        })),
    ];

    const productNodes: VisualEntity[] = [];
    for (const g of left.vertices) {
        for (const h of right.vertices) {
            productNodes.push({
                id: `product-${g}-${h}`,
                type: "node",
                label: `${g}${h}`,
                value: `${g},${h}`,
                state: "active",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { left: g, right: h },
            });
        }
    }
    const productEdges: VisualEdge[] = [];

    let step = 0;
    const frame = (
        entities: VisualEntity[],
        edges: VisualEdge[],
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        factorNodes,
        factorEdges,
        `Factor graphs: G has ${left.vertices.length} vertices and ${left.edges.length} edges; H has ${right.vertices.length} and ${right.edges.length}.`,
        0,
        { leftVertices: left.vertices.length, rightVertices: right.vertices.length },
    );

    yield frame(
        productNodes,
        [],
        `Create ${productNodes.length} product vertices, one per pair (g, h).`,
        1,
        { productVertices: productNodes.length },
    );

    const pairs: Array<[VisualEntity, VisualEntity]> = [];
    for (let i = 0; i < productNodes.length; i += 1) {
        for (let j = i + 1; j < productNodes.length; j += 1) {
            pairs.push([productNodes[i], productNodes[j]]);
        }
    }

    let added = 0;
    for (const [first, second] of pairs) {
        const g1 = String(first.metadata.left);
        const h1 = String(first.metadata.right);
        const g2 = String(second.metadata.left);
        const h2 = String(second.metadata.right);

        yield frame(
            productNodes,
            productEdges,
            `Compare (${g1},${h1}) with (${g2},${h2}).`,
            2,
            { pair: [`${g1},${h1}`, `${g2},${h2}`] },
        );

        const differentLeft = g1 !== g2;
        const accepted = differentLeft ? hasLeftEdge(g1, g2) : hasRightEdge(h1, h2);

        yield frame(
            productNodes,
            productEdges,
            differentLeft
                ? `${g1} and ${g2} are ${hasLeftEdge(g1, g2) ? "adjacent" : "not adjacent"} in G, so the pair is ${accepted ? "joined" : "left apart"}.`
                : `${h1} and ${h2} are ${hasRightEdge(h1, h2) ? "adjacent" : "not adjacent"} in H inside the same G-vertex, so the pair is ${accepted ? "joined" : "left apart"}.`,
            differentLeft ? 3 : 4,
            { pair: [`${g1},${h1}`, `${g2},${h2}`], accepted },
        );

        if (accepted) {
            added += 1;
            productEdges.push({
                id: `product-edge-${first.id}-${second.id}`,
                sourceId: first.id,
                targetId: second.id,
                label: "",
                state: "path",
                directed: false,
            });
            yield frame(
                productNodes,
                productEdges,
                `Add the product edge between ${first.label} and ${second.label}.`,
                5,
                { productEdges: added },
            );
        }
    }

    yield frame(
        productNodes,
        productEdges,
        `Done: ${productNodes.length} vertices and ${productEdges.length} edges in G[H].`,
        6,
        { productVertices: productNodes.length, productEdges: productEdges.length },
    );
}

const module: AlgorithmModule = {
    id: "lexicographic-product-graph",
    name: "Lexicographic Product of Graphs",
    category: "graph",
    complexity: { time: "O((|V(G)| · |V(H)|)²)", space: "O(|V(G)| · |V(H)| + |E|)" },
    defaultInput: {
        left: DEFAULT_LEFT,
        leftEdges: DEFAULT_LEFT_EDGES,
        right: DEFAULT_RIGHT,
        rightEdges: DEFAULT_RIGHT_EDGES,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "take graphs G and H with their vertex and edge sets",
        "create a product vertex (g, h) for every g in G and h in H",
        "for each unordered pair of product vertices (g1,h1), (g2,h2)",
        "if g1 ≠ g2, connect them exactly when g1g2 is an edge of G",
        "if g1 = g2, connect them exactly when h1h2 is an edge of H",
        "add the edge when the rule says so",
        "done: the product has |V(G)|·|V(H)| vertices",
    ],
    education: {
        intuition:
            "Blow up every vertex of G into a private copy of H. Copies that belong to adjacent G-vertices are wired together completely; inside one copy you see H itself. The result is the lexicographic product, which behaves like a composition of the two graphs.",
        invariants: [
            "Every product vertex is a unique pair (g, h).",
            "Between different G-copies the H-coordinates are irrelevant: adjacency is decided only by G.",
            "Inside one G-copy adjacency is exactly adjacency in H.",
        ],
        correctness:
            "The loop examines every unordered pair once and applies the defining rule. An edge is recorded exactly for pairs that satisfy the definition, so the constructed edge set equals E(G[H]) with no duplicates and no omissions.",
        complexityRationale:
            "There are |V(G)|·|V(H)| product vertices, hence O((|V(G)|·|V(H)|)²) unordered pairs, each checked in constant time. Storing the product vertices and edges takes the stated space.",
        uses: [
            "Constructing families of graphs with prescribed structure",
            "Modeling hierarchical or clustered networks",
            "Graph spectra and algebraic graph theory",
        ],
        references: [
            "Hammack, Imrich and Klavžar, Handbook of Product Graphs, 2011",
            "Harary, Graph Theory, 1969",
        ],
        workedExample:
            "With G = 1–2–3 and H = a–b, the product has six vertices. The edge 1–2 in G joins all four pairs 1a,1b to 2a,2b, while inside the copy at 1 the H-edge joins 1a to 1b.",
    },
};

export default module;

/**
 * cartesian-product-graph.ts – Cartesian Product of Two Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Cartesian product H □ K has one vertex (h, k) for every pair of a
 * vertex of H and a vertex of K. Two product vertices are adjacent when they
 * agree in one coordinate and their other coordinates are adjacent in the
 * corresponding factor. It is the graph-theoretic version of a grid: taking
 * the product of two paths yields a rectangular lattice, and taking the
 * product with K2 gives the bipartite double cover.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V_H · V_K + E_H · V_K + E_K · V_H)
 *   Space: O(V_H · V_K + E_H · V_K + E_K · V_H)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Product vertices appear one at a time (YELLOW, comparing).
 *   - Edges copied from H are BLUE (active); edges copied from K are CYAN.
 *   - The finished product is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The degree of (h, k) is deg_H(h) + deg_K(k).
 *   - The product is connected exactly when both factors are connected.
 *   - |E| = |E_H| · |V_K| + |E_K| · |V_H|.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";

const DEFAULT_LEFT: Record<string, string[]> = { A: ["B"], B: ["A", "C"], C: ["B"] };
const DEFAULT_RIGHT: Record<string, string[]> = { "1": ["2"], "2": ["1"] };

function verticesOf(adjacency: Record<string, string[]>): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function uniqueUndirected(adjacency: Record<string, string[]>): Array<[string, string]> {
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) {
                continue;
            }
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!seen.has(key)) {
                seen.add(key);
                edges.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { left?: Record<string, string[]>; right?: Record<string, string[]> } | null) ??
        {};
    const left = task.left ?? DEFAULT_LEFT;
    const right = task.right ?? DEFAULT_RIGHT;
    const leftVertices = verticesOf(left);
    const rightVertices = verticesOf(right);
    const leftEdges = uniqueUndirected(left);
    const rightEdges = uniqueUndirected(right);

    const nodes = new Map<
        string,
        {
            id: string;
            type: "node";
            label: string;
            value: string;
            state: EntityState;
            x: number;
            y: number;
            width: number;
            height: number;
            metadata: Record<string, number | string | boolean>;
        }
    >();
    const edges: VisualEdge[] = [];

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: [...nodes.values()].map((node) => ({ ...node, metadata: { ...node.metadata } })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap("Reading the two factor graphs.", 0, {
        leftVertices: leftVertices.length,
        rightVertices: rightVertices.length,
    });
    step += 1;

    for (const h of leftVertices) {
        for (const k of rightVertices) {
            const id = `node-${h}|${k}`;
            nodes.set(id, {
                id,
                type: "node",
                label: `${h}${k}`,
                value: `${h}${k}`,
                state: "comparing",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { left: h, right: k },
            });
            yield snap(`Added the product vertex (${h}, ${k}).`, 1, {
                vertices: nodes.size,
            });
            step += 1;
        }
    }

    const addEdge = (a: string, b: string): void => {
        const id = a < b ? `edge-${a}-${b}` : `edge-${b}-${a}`;
        if (edges.some((edge) => edge.id === id)) {
            return;
        }
        edges.push({
            id,
            sourceId: a,
            targetId: b,
            label: "",
            state: "active",
            directed: false,
        });
    };

    for (const [h1, h2] of leftEdges) {
        for (const k of rightVertices) {
            addEdge(`node-${h1}|${k}`, `node-${h2}|${k}`);
            yield snap(`Copied the H edge ${h1}–${h2} into the layer k = ${k}.`, 2, {
                edges: edges.length,
            });
            step += 1;
        }
    }

    for (const [k1, k2] of rightEdges) {
        for (const h of leftVertices) {
            addEdge(`node-${h}|${k1}`, `node-${h}|${k2}`);
            yield snap(`Copied the K edge ${k1}–${k2} into the fiber h = ${h}.`, 3, {
                edges: edges.length,
            });
            step += 1;
        }
    }

    for (const node of nodes.values()) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    yield snap("Done: the Cartesian product H □ K.", 4, {
        vertices: nodes.size,
        edges: edges.length,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Take two graphs and replace every vertex of one by a copy of the other. The result is a grid-like graph whose vertices are ordered pairs and whose edges change exactly one coordinate at a time.",
        invariants: [
            "Every product vertex is an ordered pair of factor vertices.",
            "An edge changes exactly one coordinate and follows an edge of that factor.",
            "The degree of (h, k) is deg_H(h) + deg_K(k).",
        ],
        correctness:
            "The construction enumerates every ordered pair once and adds an edge exactly for the two allowed cases: same K coordinate with an H edge, or same H coordinate with a K edge. This is precisely the definition of the Cartesian product, so the produced vertex and edge sets match it. Connectivity follows because a path in H and a path in K can be lifted coordinate by coordinate.",
        complexityRationale:
            "There are V_H · V_K vertices. For each H edge we add one edge per K vertex and for each K edge one per H vertex, giving the stated edge count. Every operation is constant time with hash sets, so the total is linear in the size of the product.",
        uses: [
            "Modeling grid graphs and interconnection networks",
            "Constructing hypercubes as repeated products with K2",
            "Building bipartite double covers for spectral analysis",
        ],
        references: [
            "Harary, Graph Theory (1969), Chapter 2 on graph operations",
            "Hammack, Imrich, Klavžar, Handbook of Product Graphs (2011)",
        ],
        workedExample:
            "The product of a path A–B–C with a path 1–2 has six vertices A1, A2, B1, B2, C1, C2 and seven edges: four from the H edges in each layer and three from the K edge at each H vertex.",
    },
    id: "cartesian-product-graph",
    name: "Cartesian Product Graph",
    category: "graph",
    complexity: { time: "O(V_H·V_K + E_H·V_K + E_K·V_H)", space: "O(V_H·V_K + E_H·V_K + E_K·V_H)" },
    defaultInput: { left: DEFAULT_LEFT, right: DEFAULT_RIGHT },
    visualType: "graph",
    run,
    pseudocode: [
        "read the vertex sets of H and K",
        "create a product vertex (h, k) for every pair",
        "for each edge h–h′ of H and each k, add (h, k)–(h′, k)",
        "for each edge k–k′ of K and each h, add (h, k)–(h, k′)",
        "done: the Cartesian product H □ K",
    ],
};

export default module;

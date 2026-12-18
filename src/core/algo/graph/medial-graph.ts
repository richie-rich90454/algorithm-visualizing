/**
 * medial-graph.ts – Medial graph of a plane graph.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a plane graph as a rotation system (the neighbors of every vertex in
 * cyclic order), the medial graph M(G) has one vertex for every edge of G.
 * Two medial vertices are joined whenever the corresponding edges of G bound
 * the same angle, that is, whenever they are consecutive around a vertex or,
 * equivalently, consecutive along a face. Walking every face with the dart
 * permutation (u,v) → (v, next after u around v) therefore enumerates all
 * angles exactly once, and each angle becomes one medial edge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Original vertices and edges stay BLUE (highlight / idle).
 *   - Medial vertices are YELLOW (active).
 *   - Medial edges are GREEN (path) as they are discovered.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - M(G) has |E| vertices and 2|E| edges, and it is 4-regular.
 *   - Faces of G become vertices of M(G); vertices of G become faces of M(G).
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MedialInput {
    graph?: Record<string, string[]>;
}

/** Default embedding: K4 drawn as a triangle with the fourth vertex inside. */
const DEFAULT_GRAPH: Record<string, string[]> = {
    "1": ["2", "4", "3"],
    "2": ["3", "4", "1"],
    "3": ["1", "4", "2"],
    "4": ["1", "2", "3"],
};

function edgeKey(a: string, b: string): string {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MedialInput | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;

    const rotation = new Map<string, string[]>();
    for (const [vertex, neighbors] of Object.entries(raw)) {
        rotation.set(vertex, [...new Set(neighbors)]);
    }
    // Complete the rotation system if an undirected edge was listed only once.
    for (const [vertex, neighbors] of [...rotation.entries()]) {
        for (const neighbor of neighbors) {
            if (!rotation.has(neighbor)) {
                rotation.set(neighbor, []);
            }
            const back = rotation.get(neighbor) as string[];
            if (!back.includes(vertex)) {
                back.push(vertex);
            }
        }
    }

    const vertices = [...rotation.keys()].sort();
    const originalNodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { kind: "original", label },
    }));

    const originalEdges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (const [vertex, neighbors] of rotation.entries()) {
        for (const neighbor of neighbors) {
            const key = edgeKey(vertex, neighbor);
            if (!seen.has(key)) {
                seen.add(key);
                originalEdges.push({
                    id: `edge-${key}`,
                    sourceId: `node-${vertex}`,
                    targetId: `node-${neighbor}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const medialNodes: VisualEntity[] = [...seen].sort().map((key) => ({
        id: `medial-${key}`,
        type: "node",
        label: key.replace("-", ""),
        value: key,
        state: "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { kind: "medial", edge: key },
    }));

    const medialEdges: VisualEdge[] = [];

    let step = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...originalNodes, ...medialNodes].map((node) => ({ ...node })),
        edges: [...originalEdges, ...medialEdges].map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(
        `Rotation system read: ${vertices.length} vertices, ${seen.size} edges, each list in cyclic order.`,
        0,
        { vertices: vertices.length, edges: seen.size },
    );

    yield frame(
        `Create one medial vertex for each of the ${seen.size} edges of the input graph.`,
        1,
        { medialVertices: medialNodes.length },
    );

    const darts = new Set<string>();
    for (const [vertex, neighbors] of rotation.entries()) {
        for (const neighbor of neighbors) {
            darts.add(`${vertex}>${neighbor}`);
        }
    }

    const visited = new Set<string>();
    const nextAround = (vertex: string, from: string): string => {
        const ring = rotation.get(vertex) ?? [];
        const position = ring.indexOf(from);
        return ring[(position + 1) % ring.length];
    };

    let faceIndex = 0;
    for (const start of darts) {
        if (visited.has(start)) {
            continue;
        }
        const [u0, v0] = start.split(">");
        const face: Array<[string, string]> = [];
        let current: [string, string] = [u0, v0];
        do {
            visited.add(`${current[0]}>${current[1]}`);
            face.push(current);
            const [u, v] = current;
            current = [v, nextAround(v, u)];
        } while (
            `${current[0]}>${current[1]}` !== start &&
            !visited.has(`${current[0]}>${current[1]}`)
        );

        yield frame(`Walk face ${faceIndex}: ${face.map(([u, v]) => `${u}→${v}`).join(", ")}.`, 2, {
            face: faceIndex,
            length: face.length,
            dartsVisited: visited.size,
        });

        for (let index = 0; index < face.length; index += 1) {
            const [u, v] = face[index];
            const [, w] = face[(index + 1) % face.length];
            const first = edgeKey(u, v);
            const second = edgeKey(v, w);
            medialEdges.push({
                id: `medial-edge-${faceIndex}-${index}`,
                sourceId: `medial-${first}`,
                targetId: `medial-${second}`,
                label: "",
                state: "path",
                directed: false,
            });
        }

        yield frame(
            `Connect consecutive edges of face ${faceIndex}: ${face.length} medial edge(s) added.`,
            3,
            { face: faceIndex, medialEdges: medialEdges.length },
        );

        yield frame(
            `Face ${faceIndex} closed; ${visited.size} of ${darts.size} darts have been visited.`,
            4,
            { face: faceIndex, dartsVisited: visited.size, darts: darts.size },
        );
        faceIndex += 1;
    }

    yield frame(
        `Done: the medial graph is 4-regular with ${medialNodes.length} vertices and ${medialEdges.length} edges.`,
        5,
        { medialVertices: medialNodes.length, medialEdges: medialEdges.length },
    );
}

const module: AlgorithmModule = {
    id: "medial-graph",
    name: "Medial Graph Construction",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the plane graph as a rotation system (neighbors in cyclic order)",
        "create one medial vertex for every edge of the input graph",
        "walk each face: from dart (u,v) go to (v, next neighbor after u around v)",
        "for consecutive darts (u,v),(v,w) on a face, add a medial edge between uv and vw",
        "repeat until every dart belongs to exactly one face",
        "done: the medial graph is 4-regular with |E| vertices and 2|E| edges",
    ],
    education: {
        intuition:
            "Slide your finger along an edge of a drawing. At each end you can turn into the next edge on the left or right, so every edge has four adjacent edges, one per side. Recording those adjacencies gives the medial graph, which encodes the angles of the drawing rather than its vertices.",
        invariants: [
            "Every medial vertex corresponds to exactly one edge of the input graph.",
            "Every angle of the embedding produces exactly one medial edge.",
            "Each face of the embedding is traversed exactly once.",
        ],
        correctness:
            "The dart permutation is a bijection on directed edges, so its orbits partition all darts into faces. Consecutive darts on a face share a vertex, so the corresponding input edges bound the same angle. Conversely every angle lies on exactly one face, so all and only the medial adjacencies are produced.",
        complexityRationale:
            "There are 2|E| darts and each is visited once, and each face step does constant work, so the traversal is O(V + E). The rotation system and the produced medial graph both store O(V + E) entries.",
        uses: [
            "Planar graph duality and knot theory",
            "Computing Tait graphs and face 2-colorings",
            "Mesh processing and quad remeshing",
        ],
        references: [
            "Gross and Tucker, Topological Graph Theory, 1987",
            "Diestel, Graph Theory, Chapter 4",
        ],
        workedExample:
            "For K4 drawn as a triangle with a vertex inside, the four triangular faces produce 12 angles. The medial graph has 6 vertices (one per edge) and 12 edges, forming the octahedron.",
    },
};

export default module;

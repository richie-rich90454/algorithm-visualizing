/**
 * sperner-lemma.ts – Sperner's Lemma by Path Following
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Triangulate a triangle and label its vertices with 0, 1, or 2 so that the
 * boundary respects the corners: vertices on the 0-1 side carry 0 or 1, on the
 * 1-2 side 1 or 2, and on the 2-0 side 2 or 0. Sperner's lemma says some small
 * triangle then carries all three labels, and it guarantees an odd number of
 * them. The constructive proof walks from a boundary 0-1 edge: enter the
 * adjacent triangle, leave through its other 0-1 edge, and repeat. The walk can
 * only end at a fully labeled triangle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) – each triangle is entered at most once
 *   Space: O(T)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the triangle currently being examined are YELLOW
 *     (comparing).
 *   - The edge being crossed is BLUE (active).
 *   - The fully labeled triangle is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The number of fully labeled triangles is odd, so at least one exists.
 *   - The walk pairs up 0-1 edges; only the fully labeled triangles leave an
 *     unpaired edge.
 *   - The same argument proves Brouwer's fixed point theorem in the limit.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Triangulation = {
    labels: Record<string, number>;
    triangles: string[][];
};

/** Stable key for an undirected edge. */
function edgeKey(a: string, b: string): string {
    return [a, b].sort().join("|");
}

/**
 * The Sperner walk generator.
 *
 * @param input `{ labels, triangles }` describing a labeled triangulation.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<Triangulation> | null) ?? {};
    const labels: Record<string, number> = task.labels ?? {
        A: 0,
        B: 1,
        C: 2,
        D: 1,
        E: 2,
        F: 0,
    };
    const triangles: string[][] = task.triangles ?? [
        ["A", "D", "F"],
        ["D", "B", "E"],
        ["F", "E", "C"],
        ["D", "E", "F"],
    ];

    const vertices = [...new Set(triangles.flat())].sort();
    const entities: VisualEntity[] = vertices.map((vertex) => ({
        id: `node-${vertex}`,
        type: "node" as const,
        label: `${vertex}:${labels[vertex] ?? 0}`,
        value: vertex,
        state: "unvisited" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { spernerLabel: labels[vertex] ?? 0 },
    }));
    const entityById = new Map(entities.map((entity) => [entity.id, entity]));

    // Index every edge by its triangles so boundary edges are easy to spot.
    const edgeTriangles = new Map<string, number[]>();
    const edgeEndpoints = new Map<string, [string, string]>();
    triangles.forEach((triangle, index) => {
        for (let a = 0; a < triangle.length; a += 1) {
            for (let b = a + 1; b < triangle.length; b += 1) {
                const u = triangle[a] as string;
                const v = triangle[b] as string;
                const key = edgeKey(u, v);
                const list = edgeTriangles.get(key) ?? [];
                list.push(index);
                edgeTriangles.set(key, list);
                edgeEndpoints.set(key, [u, v]);
            }
        }
    });
    const edges: VisualEdge[] = [...edgeEndpoints.entries()].map(([key, [u, v]]) => ({
        id: `edge-${key}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const edgeByKey = new Map(edges.map((edge) => [edge.id.slice(5), edge]));

    const labelSet = (triangle: string[]): Set<number> =>
        new Set(triangle.map((vertex) => labels[vertex] ?? 0));

    let step = 0;
    const emit = (message: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const resetStates = (): void => {
        for (const entity of entities) entity.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };
    const markTriangle = (triangle: string[], state: VisualEntity["state"]): void => {
        for (const vertex of triangle) {
            const entity = entityById.get(`node-${vertex}`);
            if (entity) entity.state = state;
        }
    };

    yield emit(
        `Label the ${vertices.length} vertices and read the ${triangles.length} triangles.`,
        0,
        {
            vertices: vertices.length,
            triangles: triangles.length,
        },
    );

    // Boundary 0-1 edges are the possible entry points of the walk.
    const boundaryStarts = [...edgeEndpoints.entries()]
        .filter(([key, [u, v]]) => {
            const isBoundary = (edgeTriangles.get(key) ?? []).length === 1;
            const set = new Set([labels[u] ?? 0, labels[v] ?? 0]);
            return isBoundary && set.has(0) && set.has(1);
        })
        .map(([key]) => key)
        .sort();

    if (boundaryStarts.length === 0) {
        yield emit("No boundary 0-1 edge exists – the labeling is not Sperner.", 6, {
            found: false,
            visitedTriangles: 0,
        });
        return;
    }

    const first = boundaryStarts[0] as string;
    const [firstU, firstV] = edgeEndpoints.get(first) ?? ["?", "?"];
    const firstEdge = edgeByKey.get(first);
    if (firstEdge) firstEdge.state = "active";
    for (const vertex of [firstU, firstV]) {
        const entity = entityById.get(`node-${vertex}`);
        if (entity) entity.state = "active";
    }
    yield emit(`Boundary edge ${firstU}-${firstV} is labeled 0-1; start the walk here.`, 1, {
        startEdge: `${firstU}-${firstV}`,
        boundaryStarts: boundaryStarts.length,
    });

    const visitedTriangles = new Set<number>();
    for (const startKey of boundaryStarts) {
        let currentEdge = startKey;
        while (true) {
            const candidates = (edgeTriangles.get(currentEdge) ?? []).filter(
                (index) => !visitedTriangles.has(index),
            );
            const triangleIndex = candidates[0];
            if (triangleIndex === undefined) {
                break;
            }
            visitedTriangles.add(triangleIndex);
            const triangle = triangles[triangleIndex] as string[];

            resetStates();
            const [enterU, enterV] = edgeEndpoints.get(currentEdge) ?? ["?", "?"];
            const enterEdge = edgeByKey.get(currentEdge);
            if (enterEdge) enterEdge.state = "active";
            for (const vertex of [enterU, enterV]) {
                const entity = entityById.get(`node-${vertex}`);
                if (entity) entity.state = "active";
            }
            markTriangle(triangle, "comparing");
            yield emit(`Cross ${enterU}-${enterV} into triangle [${triangle.join(", ")}].`, 2, {
                triangle: triangle.join("-"),
                labels: triangle.map((vertex) => labels[vertex] ?? 0),
            });

            const present = labelSet(triangle);
            if (present.has(0) && present.has(1) && present.has(2)) {
                markTriangle(triangle, "sorted");
                for (const edge of edges) {
                    const [u, v] = edgeEndpoints.get(edge.id.slice(5)) ?? ["?", "?"];
                    if (triangle.includes(u) && triangle.includes(v)) edge.state = "active";
                }
                yield emit(`Triangle [${triangle.join(", ")}] carries 0, 1, and 2 – stop.`, 3, {
                    found: true,
                    triangle: triangle.join("-"),
                });
                yield emit(
                    `Sperner guarantees an odd number of such triangles, so at least one always exists.`,
                    6,
                    {
                        found: true,
                        triangle: triangle.join("-"),
                        visitedTriangles: visitedTriangles.size,
                    },
                );
                return;
            }
            yield emit(`Triangle [${triangle.join(", ")}] is missing a label – keep walking.`, 3, {
                triangle: triangle.join("-"),
                labels: [...present].sort(),
            });

            // The other edge of this triangle labeled 0-1.
            let nextEdge: string | null = null;
            for (let a = 0; a < triangle.length && !nextEdge; a += 1) {
                for (let b = a + 1; b < triangle.length; b += 1) {
                    const u = triangle[a] as string;
                    const v = triangle[b] as string;
                    const key = edgeKey(u, v);
                    if (key === currentEdge) continue;
                    const set = new Set([labels[u] ?? 0, labels[v] ?? 0]);
                    if (set.has(0) && set.has(1)) {
                        nextEdge = key;
                        break;
                    }
                }
            }
            if (!nextEdge) {
                break;
            }
            const [nextU, nextV] = edgeEndpoints.get(nextEdge) ?? ["?", "?"];
            const nextEntity = edgeByKey.get(nextEdge);
            if (nextEntity) nextEntity.state = "highlight";
            yield emit(`The other 0-1 edge is ${nextU}-${nextV}.`, 4, {
                triangle: triangle.join("-"),
                nextEdge: `${nextU}-${nextV}`,
            });
            currentEdge = nextEdge;
            yield emit(`Cross ${nextU}-${nextV} and continue.`, 5, {
                crossing: `${nextU}-${nextV}`,
            });
        }
    }

    yield emit("The walk visited every reachable triangle without finding a full one.", 6, {
        found: false,
        visitedTriangles: visitedTriangles.size,
    });
}

/** The Sperner's lemma module, registered with the engine. */
const module: AlgorithmModule = {
    id: "sperner-lemma",
    name: "Sperner's Lemma",
    category: "graph",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: {
        labels: { A: 0, B: 1, C: 2, D: 1, E: 2, F: 0 },
        triangles: [
            ["A", "D", "F"],
            ["D", "B", "E"],
            ["F", "E", "C"],
            ["D", "E", "F"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the triangulation and the vertex labels",
        "find a boundary edge whose endpoints are labeled 0 and 1",
        "cross that edge into the triangle on its inner side",
        "if the triangle carries all three labels, stop",
        "otherwise take its other edge labeled 0 and 1",
        "cross that edge and continue the walk",
        "done: a fully labeled triangle exists by Sperner's lemma",
    ],
    education: {
        intuition:
            "Think of the 0-1 edges as doors. Every triangle with two labels has exactly two such doors, so the walk enters one and leaves the other. A fully labeled triangle has just one door, so the walk ends there. Since the boundary has an odd number of doors, at least one walk must terminate at a fully labeled triangle.",
        invariants: [
            "Every triangle with exactly two distinct labels has exactly two 0-1 edges.",
            "A fully labeled triangle has exactly one 0-1 edge.",
            "The walk never enters a triangle twice because each crossing consumes an unvisited triangle.",
        ],
        correctness:
            "Model the 0-1 edges as a graph whose nodes are triangles plus an outer face. Every node has even degree except the outer face and the fully labeled triangles, which have odd degree. An odd number of odd-degree nodes exists in each component, so the component containing the outer face contains an odd number of fully labeled triangles. Walking from a boundary edge therefore cannot pair all of them up, and the algorithm stops at one.",
        complexityRationale:
            "Each step marks one triangle visited and triangles are never revisited, so the walk is linear in the number of triangles. Indexing edges and storing the visited set both take O(T) space.",
        uses: [
            "Constructive proof of Brouwer's fixed point theorem",
            "Fair division and cake-cutting arguments",
            "Combinatorial topology and triangulation algorithms",
        ],
        references: [
            "Sperner, E. (1928). Neuer Beweis fur die Invarianz der Dimensionszahl und des Gebietes. Abhandlungen aus dem Mathematischen Seminar der Universitat Hamburg 6, 265-272.",
            "Su, F. E. (1999). Rental harmony: Sperner's lemma in fair division. American Mathematical Monthly 106, 930-942.",
            "Henle, M. (1994). A Combinatorial Introduction to Topology. Dover.",
        ],
        workedExample:
            "Triangulate triangle ABC with midpoints D on AB, E on BC, F on CA. Label A=0, B=1, C=2, D=1, E=2, F=0. The boundary 0-1 edge is A-D. Crossing it enters A-D-F, which misses label 2; its other 0-1 edge is D-F. Crossing D-F enters D-E-F, labeled 1, 2, 0, so the walk stops at a fully labeled triangle.",
    },
};

export default module;

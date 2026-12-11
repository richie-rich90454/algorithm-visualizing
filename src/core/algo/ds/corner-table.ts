/**
 * corner-table.ts – Corner Table
 *
 * A corner table stores a triangle mesh as a flat list of corners, three per
 * triangle. Corner c belongs to triangle floor(c / 3), and the directed edge
 * from corner c to corner c+1 identifies one side of that triangle. Mapping
 * every directed edge to its corner makes the opposite corner a single lookup
 * with the reversed edge, so triangle adjacency is O(1).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:            O(t) for t triangles
 *   Neighbor lookup:  O(1)
 *   Space:            O(t)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are nodes, triangle sides are directed edges.
 *   - The corners of the newest triangle are COMPARING.
 *   - The opposite pair is highlighted when the table links them.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - opposite(opposite(c)) = c whenever c has a neighbor.
 *   - A boundary corner has opposite(c) = -1.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** The Corner Table generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangles?: number[][] } | null) ?? {};
    const triangles = Array.isArray(task.triangles)
        ? task.triangles
        : [
              [0, 1, 2],
              [2, 1, 3],
              [2, 3, 4],
              [4, 3, 5],
          ];
    const vertexCount = Math.max(...triangles.flat(), -1) + 1;
    const cornerCount = triangles.length * 3;

    const opposite: number[] = Array.from({ length: cornerCount }, () => -1);
    const edgeToCorner = new Map<string, number>();
    let shown = 0;
    let step = 0;

    const build = (message: string, line: number, hot: Set<number>): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let v = 0; v < vertexCount; v += 1) {
            const touched = triangles
                .slice(0, shown)
                .some((tri, t) => tri.some((vertex, k) => vertex === v && hot.has(t * 3 + k)));
            entities.push({
                id: `v-${v}`,
                type: "node" as const,
                label: `v${v}`,
                value: v,
                state: touched ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { vertex: v },
            });
        }
        const edges: VisualEdge[] = [];
        triangles.slice(0, shown).forEach((tri, t) => {
            for (let k = 0; k < 3; k += 1) {
                const a = tri[k] ?? 0;
                const b = tri[(k + 1) % 3] ?? 0;
                edges.push({
                    id: `e-${t}-${k}`,
                    sourceId: `v-${a}`,
                    targetId: `v-${b}`,
                    label: `${a}->${b}`,
                    state: hot.has(t * 3 + k) ? "active" : "idle",
                    directed: true,
                });
            }
        });
        return {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: { triangles: shown, corners: shown * 3 },
        };
    };

    yield build("Empty corner table with the mesh vertices and no triangles.", 0, new Set());
    step += 1;

    for (let t = 0; t < triangles.length; t += 1) {
        shown = t + 1;
        yield build(
            `Append triangle ${t} as corners ${t * 3}, ${t * 3 + 1}, ${t * 3 + 2}.`,
            1,
            new Set([t * 3, t * 3 + 1, t * 3 + 2]),
        );
        step += 1;
    }

    for (let t = 0; t < triangles.length; t += 1) {
        const tri = triangles[t] ?? [];
        for (let k = 0; k < 3; k += 1) {
            const c = t * 3 + k;
            const a = tri[k] ?? 0;
            const b = tri[(k + 1) % 3] ?? 0;
            edgeToCorner.set(`${a},${b}`, c);
            yield build(`Record directed edge ${a}->${b} at corner ${c}.`, 2, new Set([c]));
            step += 1;
        }
    }

    for (let t = 0; t < triangles.length; t += 1) {
        const tri = triangles[t] ?? [];
        for (let k = 0; k < 3; k += 1) {
            const c = t * 3 + k;
            const a = tri[k] ?? 0;
            const b = tri[(k + 1) % 3] ?? 0;
            const other = edgeToCorner.get(`${b},${a}`);
            if (other !== undefined) {
                opposite[c] = other;
                opposite[other] = c;
            }
            yield {
                ...build(
                    other === undefined
                        ? `Corner ${c} lies on a boundary; no reverse edge ${b}->${a}.`
                        : `Corner ${c} is opposite corner ${other} across edge ${a}-${b}.`,
                    3,
                    other === undefined ? new Set([c]) : new Set([c, other]),
                ),
                stepNumber: step,
                meta: { corner: c, opposite: opposite[c] ?? -1 },
            };
            step += 1;
        }
    }

    const query = 1;
    const neighbor = opposite[query] ?? -1;
    yield {
        ...build(
            neighbor === -1
                ? `Triangle 0 across corner ${query} is a boundary.`
                : `Triangle 0 reaches triangle ${Math.floor(neighbor / 3)} through opposite corner ${neighbor}.`,
            4,
            neighbor === -1 ? new Set([query]) : new Set([query, neighbor]),
        ),
        stepNumber: step,
        meta: { query, opposite: neighbor },
    };
    step += 1;

    yield {
        ...build("Done: every corner is linked to its opposite or marked as a boundary.", 5, new Set()),
        stepNumber: step,
        meta: {
            linked: opposite.filter((value) => value !== -1).length,
            opposite: [...opposite],
        },
    };
}

/** The Corner Table module, registered with the engine. */
const module: AlgorithmModule = {
    id: "corner-table",
    name: "Corner Table",
    category: "geometry",
    complexity: { time: "O(1) neighbor lookup", space: "O(t)" },
    defaultInput: {
        triangles: [
            [0, 1, 2],
            [2, 1, 3],
            [2, 3, 4],
            [4, 3, 5],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the vertex list and an empty corner table",
        "append three corners per triangle in counterclockwise order",
        "map each directed edge from a corner to its successor",
        "the opposite corner owns the same edge in reverse",
        "a neighboring triangle is reached through an opposite corner",
        "done: the corner table answers adjacency in constant time",
    ],
    education: {
        intuition:
            "A triangle mesh can be described by its corners: each triangle contributes three corners in order, and the edge from one corner to the next is a directed half-edge. If every directed half-edge is stored in a table, the twin of a corner is the corner that owns the reversed edge. That single indirection replaces pointer-heavy adjacency structures.",
        invariants: [
            "Corner c belongs to triangle floor(c / 3) at local index c mod 3.",
            "If corner c has an opposite, the opposite of the opposite is c.",
            "A boundary corner has no opposite because its reversed edge is absent.",
        ],
        correctness:
            "Two triangles share an edge exactly when they contain the same two vertices in opposite order. Recording each directed edge once means the reversed lookup finds precisely the neighbor across that edge, and storing the link symmetrically keeps the opposite relation an involution. Corners without a reversed edge are on the mesh boundary, which is the correct answer for them.",
        complexityRationale:
            "Filling the table visits each of the 3t corners once, O(t). A neighbor query is one hash lookup plus one array read, O(1). The table stores one integer per corner, O(t) space.",
        uses: [
            "Triangle mesh processing in computer graphics",
            "Mesh simplification and edge collapse",
            "Connectivity queries in geometry pipelines",
        ],
        references: [
            "J. Rossignac, \"Edgebreaker: Connectivity Compression for Triangle Meshes\", IEEE TVCG 1999",
            "M. Botsch et al., Polygon Mesh Processing, Chapter 2",
        ],
        workedExample:
            "Triangles [0,1,2] and [2,1,3] share the edge 1-2. Triangle 0 records 1->2 at corner 1, and triangle 1 records 2->1 at corner 3, so opposite(1) = 3 and opposite(3) = 1. Edge 0-1 has no reverse and is a boundary.",
    },
};

export default module;

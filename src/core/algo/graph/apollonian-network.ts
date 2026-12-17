/**
 * apollonian-network.ts - Apollonian Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An Apollonian network starts as a triangle. Each step picks a triangular
 * face, plants a new vertex inside it, and joins that vertex to the three
 * corners of the face. The chosen face disappears and three smaller triangles
 * replace it, so the drawing stays planar and every face stays a triangle.
 *
 * With a first-in first-out queue of faces the growth is deterministic: the
 * oldest face is refined first, which spreads the new vertices over the whole
 * drawing instead of piling them into one corner.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k insertions, plus O(V + E) to emit each frame
 *   Space: O(V + E) for the graph and the face queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The face being refined is YELLOW (comparing).
 *   - The new vertex is PURPLE (highlight).
 *   - New edges are BLUE (active); old edges stay idle.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - After k steps: V = 3 + k, E = 3 + 3k, F = 2 + 2k (counting the outer
 *     face), so E = 3V - 6: every step keeps a maximal planar graph.
 *   - Every bounded face is a triangle, so the drawing is a triangulation.
 *   - Degrees are heavy-tailed: a few vertices collect many triangles.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GenInput {
    steps?: number;
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

const nextLabel = (index: number): string =>
    index < 26 ? String.fromCharCode(65 + index) : `A${Math.floor(index / 26)}`;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GenInput | null) ?? {};
    const rawSteps = Number(task.steps ?? 5);
    const steps = Number.isFinite(rawSteps) ? Math.max(0, Math.min(8, Math.floor(rawSteps))) : 5;

    const vertices: string[] = ["A", "B", "C"];
    const edgeSet = new Set<string>(["A-B", "A-C", "B-C"]);
    const degree = new Map<string, number>([
        ["A", 2],
        ["B", 2],
        ["C", 2],
    ]);
    const faces: Array<[string, string, string]> = [["A", "B", "C"]];

    let stepNumber = 0;

    const buildNodes = (states: Record<string, EntityState> = {}) =>
        makeGraphNodes(vertices).map((node) => {
            const label = String(node.metadata["label"]);
            return { ...node, state: states[label] ?? "unvisited" };
        });

    const buildEdges = (states: Record<string, EntityState> = {}) =>
        [...edgeSet].sort().map((pair) => {
            const [a, b] = pair.split("-") as [string, string];
            return {
                id: `edge-${pair}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: states[pair] ?? "idle",
                directed: false,
            };
        });

    const meta = (extra: Record<string, number | string | boolean> = {}) => {
        const degrees = [...degree.values()];
        return {
            vertices: vertices.length,
            edges: edgeSet.size,
            faces: faces.length,
            maxDegree: degrees.length > 0 ? Math.max(...degrees) : 0,
            averageDegree: vertices.length > 0 ? (2 * edgeSet.size) / vertices.length : 0,
            ...extra,
        };
    };

    const snap = (
        description: string,
        line: number,
        nodeStates: Record<string, EntityState> = {},
        edgeStates: Record<string, EntityState> = {},
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: buildNodes(nodeStates),
        edges: buildEdges(edgeStates),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: meta(extra),
    });

    yield snap("Start with a triangle: three vertices, three edges, one face to refine.", 0);

    for (let s = 0; s < steps; s += 1) {
        const face = faces.shift();
        if (!face) {
            break;
        }
        const [a, b, c] = face;
        const faceEdges: Record<string, EntityState> = {
            [pairKey(a, b)]: "active",
            [pairKey(b, c)]: "active",
            [pairKey(c, a)]: "active",
        };
        yield snap(
            `Step ${s + 1}: refine face ${a}-${b}-${c} at the front of the queue.`,
            1,
            { [a]: "comparing", [b]: "comparing", [c]: "comparing" },
            faceEdges,
            { face: `${a}${b}${c}` },
        );

        const label = nextLabel(vertices.length);
        vertices.push(label);
        degree.set(label, 0);
        yield snap(`Insert vertex ${label} inside the face.`, 2, {
            [a]: "visited",
            [b]: "visited",
            [c]: "visited",
            [label]: "highlight",
        });

        const addedEdges: Record<string, EntityState> = {};
        for (const corner of [a, b, c]) {
            const key = pairKey(label, corner);
            edgeSet.add(key);
            degree.set(label, (degree.get(label) ?? 0) + 1);
            degree.set(corner, (degree.get(corner) ?? 0) + 1);
            addedEdges[key] = "active";
        }
        yield snap(
            `Connect ${label} to the three corners ${a}, ${b}, and ${c}.`,
            3,
            { [label]: "comparing", [a]: "visited", [b]: "visited", [c]: "visited" },
            addedEdges,
        );

        faces.push([a, b, label], [b, c, label], [c, a, label]);
        yield snap(
            `Replace the face with ${a}-${b}-${label}, ${b}-${c}-${label}, and ${c}-${a}-${label}.`,
            4,
            { [label]: "sorted" },
        );

        yield snap(`Step ${s + 1} complete; ${faces.length} face(s) remain in the queue.`, 5);
    }

    yield snap(
        "Done: the Apollonian network is a maximal planar graph with every face a triangle.",
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A triangle is the simplest planar building block. Refining a triangular face by placing a vertex inside it and joining the vertex to the three corners keeps every face triangular, so the result is always a maximal planar graph. Refining faces in queue order spreads the growth evenly and produces the small-world, scale-free structure studied in statistical physics.",
        invariants: [
            "Every bounded face is a triangle after every step.",
            "The graph stays simple and planar: new edges never cross.",
            "After k steps, V - E + F = 2 with V = 3 + k, E = 3 + 3k, and F = 2 + 2k.",
            "The edge count always equals 3V - 6, the maximum for a planar graph.",
        ],
        correctness:
            "Induction on the number of steps. Initially the triangle is a planar triangulation. Inserting a vertex strictly inside a face and joining it to the three corners keeps an embedding on the sphere, removes one triangular face, and creates three triangular faces. Euler's formula is preserved by the update V+1, E+3, F+2, and the final graph is connected and maximal planar.",
        complexityRationale:
            "Each step shifts one face, adds one vertex, and adds three edges, so the construction costs O(k) queue and set operations. Storing the graph takes O(V + E) = O(k) space, and each emitted frame copies the current O(k) entities, which is the dominant cost when all frames are precomputed.",
        uses: [
            "Modeling scale-free planar networks in physics",
            "Building geodesic meshes and hierarchical lattices",
            "Stress-testing planar embedding and planar separator algorithms",
            "Studying diffusion and percolation on self-similar graphs",
        ],
        references: [
            "J. S. Andrade, H. J. Herrmann, R. F. S. Andrade, and L. R. da Silva, Apollonian Networks: Simultaneously Scale-Free, Small World, Euclidean, Space Filling, and with Matching Graphs, Physical Review Letters 94 (2005)",
            "Apollonius of Perga, Conics, Book IV, c. 200 BC",
            "R. Diestel, Graph Theory, Chapter 4 on planar graphs",
        ],
        workedExample:
            "Start with triangle A-B-C. Refining A-B-C with D adds edges D-A, D-B, D-C and leaves faces A-B-D, B-C-D, and C-A-D. Refining A-B-D with E adds E-A, E-B, E-D. Now V = 5, E = 9, and E = 3V - 6 = 9, so the graph is a triangulated maximal planar graph.",
    },
    id: "apollonian-network",
    name: "Apollonian Network",
    category: "graph",
    complexity: { time: "O(k)", space: "O(V + E)" },
    defaultInput: { steps: 5 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a triangle and one triangular face",
        "take the next face from the queue",
        "insert a new vertex inside that face",
        "connect the vertex to the face's three corners",
        "replace the face with the three new triangles",
        "repeat until the requested number of steps is done",
        "done: report a triangulated Apollonian network",
    ],
};

export default module;

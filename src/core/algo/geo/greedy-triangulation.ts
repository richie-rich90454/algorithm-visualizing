/**
 * greedy-triangulation.ts - Greedy Triangulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Triangulate a point set by considering every possible segment in order of
 * increasing length and keeping a segment whenever it does not cross one that
 * was already kept. The result is a maximal planar straight-line graph, which
 * on points in general position is a triangulation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) with the naive crossing check over O(n^2) candidates
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate segment is YELLOW (comparing).
 *   - A rejected segment turns RED (error).
 *   - Accepted segments are GREEN (sorted / path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Accepted segments never cross each other.
 *   - No further segment can be added without crossing an accepted one.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Node entities for the point set. */
function makePoints(points: Array<[number, number]>): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * 40,
        y: -y * 40,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Twice the signed area of triangle (a, b, c). */
function orient(a: [number, number], b: [number, number], c: [number, number]): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** True when the two open segments cross properly. */
function segmentsCross(
    a: [number, number],
    b: [number, number],
    c: [number, number],
    d: [number, number],
): boolean {
    return orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0;
}

/**
 * The Greedy Triangulation generator.
 *
 * @param input `{ points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Array<[number, number]> } | null) ?? {};
    const points: Array<[number, number]> = task.points ?? [
        [0, 0],
        [5, 0],
        [5, 5],
        [0, 5],
        [2, 4],
        [1, 2],
        [4, 1],
    ];

    const entities = makePoints(points);
    const accepted: VisualEdge[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: [],
        description: `Set up ${points.length} points and every candidate segment between them.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { points: points.length },
    };
    step += 1;

    const candidates: Array<{ i: number; j: number; length: number }> = [];
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const a = points[i] ?? [0, 0];
            const b = points[j] ?? [0, 0];
            candidates.push({ i, j, length: Math.hypot(a[0] - b[0], a[1] - b[1]) });
        }
    }
    candidates.sort((a, b) => a.length - b.length || a.i - b.i || a.j - b.j);

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: [],
        description: `Sorted ${candidates.length} candidate segments, shortest first.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { candidates: candidates.length },
    };
    step += 1;

    for (const candidate of candidates) {
        const a = points[candidate.i] ?? [0, 0];
        const b = points[candidate.j] ?? [0, 0];
        const id = `e-${candidate.i}-${candidate.j}`;
        const probe: VisualEdge = {
            id,
            sourceId: `p-${candidate.i}`,
            targetId: `p-${candidate.j}`,
            label: candidate.length.toFixed(2),
            state: "comparing",
            directed: false,
        };

        yield {
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: [...accepted, probe],
            description: `Test segment ${candidate.i}-${candidate.j} of length ${candidate.length.toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { i: candidate.i, j: candidate.j, length: candidate.length },
        };
        step += 1;

        const blocked = accepted.some((edge) => {
            const from = Number(edge.sourceId.slice(2));
            const to = Number(edge.targetId.slice(2));
            const c = points[from] ?? [0, 0];
            const d = points[to] ?? [0, 0];
            return segmentsCross(a, b, c, d);
        });

        if (blocked) {
            yield {
                stepNumber: step,
                entities: entities.map((e) => ({ ...e })),
                edges: [...accepted, { ...probe, state: "error" }],
                description: `Segment ${candidate.i}-${candidate.j} crosses an accepted edge - skip it.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { i: candidate.i, j: candidate.j, rejected: true },
            };
            step += 1;
            continue;
        }

        accepted.push({ ...probe, state: "path" });
        yield {
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: accepted.map((e) => ({ ...e })),
            description: `Accept segment ${candidate.i}-${candidate.j}; ${accepted.length} edges so far.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { i: candidate.i, j: candidate.j, accepted: accepted.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e, state: "sorted" as const })),
        edges: accepted.map((e) => ({ ...e, state: "sorted" as const })),
        description: `Maximal planar straight-line graph with ${accepted.length} edges.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { edges: accepted.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Short edges are unlikely to cross anything, so taking them first packs in many edges. Once a segment would cross an accepted one it can never be added later, because accepted edges never disappear. The process stops only when every remaining segment is blocked, which makes the result maximal.",
        invariants: [
            "Accepted segments are pairwise non-crossing.",
            "Each accepted segment is the shortest still-addable candidate at the time it is taken.",
            "Every rejected segment crosses an accepted segment that stays forever.",
        ],
        correctness:
            "Non-crossing is maintained by construction. When the loop ends, every candidate not accepted was rejected because it crossed an accepted edge, so no edge can be added without breaking planarity. Hence the graph is maximal planar. For points in general position a maximal planar straight-line graph is a triangulation, with 3n - 3 - h edges where h is the hull size.",
        complexityRationale:
            "There are O(n^2) candidate segments, each tested against O(n^2) accepted edges with constant-time orientation tests, giving O(n^4) time in the naive version. Storing candidates and edges uses O(n^2) space.",
        uses: [
            "Fast approximate terrain and point-set meshing",
            "A baseline for comparing Delaunay triangulation",
            "Teaching the greedy heuristic and its planarity invariant",
        ],
        references: [
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 9",
            "O'Rourke, Computational Geometry in C, Chapter 5",
        ],
        workedExample:
            "On a unit square plus its center, the four sides are shortest and accepted. The center-to-corner segments are next and accepted. Each diagonal is longer and crosses a center-to-corner edge, so it is rejected, leaving a fan triangulation with 8 edges.",
    },
    id: "greedy-triangulation",
    name: "Greedy Triangulation",
    category: "geometry",
    complexity: { time: "O(n\u2074)", space: "O(n\u00b2)" },
    defaultInput: {
        points: [
            [0, 0],
            [5, 0],
            [5, 5],
            [0, 5],
            [2, 4],
            [1, 2],
            [4, 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up all candidate segments between every pair of points",
        "sort candidates by length, shortest first",
        "for each candidate edge in that order",
        "if it crosses an already accepted edge, skip it",
        "otherwise accept it into the triangulation",
        "stop when no more edges can be added; result is maximal planar",
    ],
};

export default module;

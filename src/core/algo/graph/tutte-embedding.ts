/**
 * tutte-embedding.ts – Tutte's Barycentric Straight-Line Embedding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a 3-connected planar graph, fix one face on a convex polygon and put
 * every other vertex at the average of its neighbors. The unique solution of
 * this linear system is a crossing-free straight-line embedding (Tutte, 1963).
 * The system is solved here by Gauss-Seidel sweeps until the largest move is
 * tiny.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * E) per sweep, O(V * E * iterations) overall
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Uses the point layout, so the computed coordinates are drawn directly.
 *   - Outer-face vertices are fixed and highlighted; interior vertices move.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame, VisualEntity } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GraphTask {
    adjacency?: Record<string, string[]>;
    outerFace?: string[];
}

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "D", "E"],
    B: ["A", "C", "F"],
    C: ["B", "D", "G"],
    D: ["A", "C", "H"],
    E: ["A", "F", "H"],
    F: ["B", "E", "G"],
    G: ["C", "F", "H"],
    H: ["D", "E", "G"],
};

const DEFAULT_OUTER_FACE = ["A", "B", "C", "D"];

interface Point {
    x: number;
    y: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const raw = task.adjacency ?? DEFAULT_ADJACENCY;
    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const seen = new Set<string>();
    const visualEdges: VisualEdge[] = [];
    for (const [a, list] of Object.entries(raw)) {
        for (const b of list) {
            if (!adjacency.has(a) || !adjacency.has(b) || a === b) continue;
            if (!adjacency.get(a)?.includes(b)) adjacency.get(a)?.push(b);
            if (!adjacency.get(b)?.includes(a)) adjacency.get(b)?.push(a);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            visualEdges.push({
                id: `edge-${key}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    for (const v of vertices) adjacency.get(v)?.sort();

    const provided = Array.isArray(task.outerFace)
        ? task.outerFace.filter((v) => adjacency.has(v))
        : [];
    const outerFace =
        provided.length >= 3
            ? [...new Set(provided)]
            : DEFAULT_OUTER_FACE.filter((v) => adjacency.has(v));
    const outerSet = new Set(outerFace);
    const interior = vertices.filter((v) => !outerSet.has(v));

    const nodes: VisualEntity[] = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const position = new Map<string, Point>();
    outerFace.forEach((v, i) => {
        const angle = (i / outerFace.length) * Math.PI * 2;
        position.set(v, { x: Math.cos(angle), y: Math.sin(angle) });
    });
    for (const v of interior) position.set(v, { x: 0, y: 0 });

    let step = 0;
    let sweep = 0;
    let maxDisplacement = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => {
            const id = String(n.value);
            const p = position.get(id) ?? { x: 0, y: 0 };
            const state: EntityState = outerSet.has(id)
                ? "highlight"
                : maxDisplacement <= 1e-9
                  ? "sorted"
                  : "active";
            return { ...n, x: p.x, y: p.y, state };
        }),
        edges: visualEdges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            sweep,
            maxDisplacement,
            outerFace: outerFace.join(","),
            ...meta,
        },
    });

    yield snap("Fix the outer face on a convex polygon.", 0);
    step += 1;
    yield snap("Initialize every interior vertex at the centroid.", 1);
    step += 1;
    yield snap("Repeat barycentric averaging until the largest move is tiny.", 2);
    step += 1;

    const MAX_SWEEPS = 400;
    const TOLERANCE = 1e-9;
    for (sweep = 1; sweep <= MAX_SWEEPS; sweep += 1) {
        maxDisplacement = 0;
        for (const v of interior) {
            const neighbors = adjacency.get(v) ?? [];
            if (neighbors.length === 0) continue;
            let sx = 0;
            let sy = 0;
            for (const u of neighbors) {
                const p = position.get(u) ?? { x: 0, y: 0 };
                sx += p.x;
                sy += p.y;
            }
            const current = position.get(v) ?? { x: 0, y: 0 };
            const next = { x: sx / neighbors.length, y: sy / neighbors.length };
            maxDisplacement = Math.max(
                maxDisplacement,
                Math.hypot(next.x - current.x, next.y - current.y),
            );
            position.set(v, next);
        }
        if (sweep <= 12 || maxDisplacement <= TOLERANCE) {
            yield snap(
                `Sweep ${sweep}: every interior vertex moved to its neighbors' average (max move ${maxDisplacement.toExponential(2)}).`,
                3,
                { convergence: maxDisplacement },
            );
            step += 1;
        }
        if (maxDisplacement <= TOLERANCE) {
            break;
        }
    }

    yield snap(
        `Largest remaining displacement ${maxDisplacement.toExponential(2)} after ${Math.min(sweep, MAX_SWEEPS)} sweeps.`,
        4,
        { converged: maxDisplacement <= TOLERANCE },
    );
    step += 1;
    yield snap(
        maxDisplacement <= TOLERANCE
            ? "Barycentric equilibrium reached – the interior coordinates form a straight-line planar drawing."
            : `Sweep limit reached with the largest move still ${maxDisplacement.toExponential(2)}; the equilibrium is not established.`,
        5,
        { converged: maxDisplacement <= TOLERANCE },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pin one face on a convex polygon and let every other vertex sit at the average of its neighbors. Like a soap film, the interior settles into the flattest position, and Tutte proved this position never self-intersects for a 3-connected planar graph.",
        invariants: [
            "Outer-face coordinates never change.",
            "Every interior vertex is a convex combination of its neighbors.",
            "Coordinates remain inside the convex hull of the outer face.",
        ],
        correctness:
            "The barycentric equations form a nonsingular linear system when the fixed boundary is a convex polygon and the graph is 3-connected planar. At the solution every interior vertex is the average of its neighbors. Tutte's theorem shows that such an equilibrium is a crossing-free embedding with the prescribed outer face, so the computed coordinates are a valid planar drawing.",
        complexityRationale:
            "One sweep touches every interior vertex and all of its incident edges, costing O(V+E). Convergence is geometric in practice, so the total is O(V+E) per iteration multiplied by the number of sweeps, with O(V+E) space for positions and adjacency.",
        uses: [
            "Constructing planar straight-line drawings from a combinatorial embedding",
            "Mesh parameterization and texture mapping",
            "Producing relaxed layouts for small planar graphs",
        ],
        references: [
            "Tutte, How to draw a graph, Proceedings of the London Mathematical Society, 1963",
            "Di Battista, Eades, Tamassia and Tollis, Graph Drawing",
        ],
        workedExample:
            "On K4 with triangle A, B, C pinned, the interior vertex D solves D = (A + B + C)/3, so it lands exactly at the centroid. On the cube with one square face pinned, the four opposite vertices relax into a smaller square inside it.",
    },

    id: "tutte-embedding",
    name: "Tutte Embedding",
    category: "graph",
    complexity: { time: "O(V * E * iterations)", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY, outerFace: DEFAULT_OUTER_FACE },
    visualType: "point",
    run,
    pseudocode: [
        "fix the outer face on a convex polygon",
        "initialize every interior vertex at the centroid",
        "repeat until the largest displacement is small",
        "for each interior vertex, move it to the average of its neighbors",
        "measure the largest displacement in this sweep",
        "return the final coordinates as the embedding",
    ],
};

export default module;

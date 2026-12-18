/**
 * hyperbolic-tiling-poincare.ts – Hyperbolic {p, q} tiling in the Poincaré disk
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A regular {p, q} tiling has p-gon faces with q of them meeting at every
 * vertex. It is hyperbolic exactly when (p − 2)(q − 2) > 4. Inside the
 * Poincaré disk, geodesics are arcs of circles orthogonal to the unit circle,
 * and reflections in those circles are the hyperbolic isometries. Starting
 * from one triangle with angles π/p, π/q, and π/2 and repeatedly reflecting it
 * across its three sides generates the whole tiling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) – each triangle is reflected and hashed once
 *   Space: O(T) – seen triangles plus the vertex and edge sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tiling vertices are BLUE nodes and tiling edges are GREEN edges.
 *   - The newest layer of triangles is highlighted at each depth.
 *   - The unit circle is implicit in the coordinates (everything lies inside).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Reflections map the disk to itself, so every vertex satisfies |z| < 1.
 *   - Every tiling edge has one of the three fundamental side lengths.
 *   - The edge graph is connected because reflections share their edge.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type P = [number, number];

const DISK_RADIUS_PX = 220;
const DEPTH = 4;
const CAP = 400;
const KEY_DIGITS = 5;

const dot = (u: P, v: P) => u[0] * v[0] + u[1] * v[1];
const norm2 = (u: P) => dot(u, u);

function distance2(u: P, v: P): number {
    const dx = u[0] - v[0];
    const dy = u[1] - v[1];
    return dx * dx + dy * dy;
}

/** Hyperbolic distance in the Poincaré disk. */
function hyperbolicDistance(u: P, v: P): number {
    const argument = 1 + (2 * distance2(u, v)) / ((1 - norm2(u)) * (1 - norm2(v)));
    return Math.acosh(Math.max(1, argument));
}

function vertexKey(p: P): string {
    return `${p[0].toFixed(KEY_DIGITS)},${p[1].toFixed(KEY_DIGITS)}`;
}

function triangleKey(triangle: P[]): string {
    return triangle.map(vertexKey).sort().join("|");
}

/** Circle through A and B that is orthogonal to the unit circle. */
function orthogonalCircle(a: P, b: P): { center: P; radius: number } {
    const det = a[0] * b[1] - a[1] * b[0];
    const ra = (norm2(a) + 1) / 2;
    const rb = (norm2(b) + 1) / 2;
    const cx = (ra * b[1] - rb * a[1]) / det;
    const cy = (a[0] * rb - b[0] * ra) / det;
    return { center: [cx, cy], radius: Math.sqrt(Math.max(0, cx * cx + cy * cy - 1)) };
}

/** Inversion in a circle, the hyperbolic reflection across its arc. */
function invert(z: P, center: P, radius: number): P {
    const dx = z[0] - center[0];
    const dy = z[1] - center[1];
    const den = dx * dx + dy * dy;
    const factor = (radius * radius) / den;
    return [center[0] + factor * dx, center[1] + factor * dy];
}

/** Reflect z across the geodesic through A and B. */
function reflect(z: P, a: P, b: P): P {
    const cross = a[0] * b[1] - a[1] * b[0];
    if (Math.abs(cross) < 1e-12) {
        const length = Math.hypot(a[0], a[1]) || 1;
        const u: P = [a[0] / length, a[1] / length];
        const projection = dot(u, z);
        return [2 * projection * u[0] - z[0], 2 * projection * u[1] - z[1]];
    }
    const { center, radius } = orthogonalCircle(a, b);
    return invert(z, center, radius);
}

/** Reflect the third vertex of a triangle across one of its edges. */
function reflectedTriangle(triangle: P[], edge: number): P[] {
    const i = edge;
    const j = (edge + 1) % 3;
    const k = (edge + 2) % 3;
    const a = triangle[i]!;
    const b = triangle[j]!;
    const c = reflect(triangle[k]!, a, b);
    return [a, b, c];
}

function node(id: string, p: P, state: VisualEntity["state"]): VisualEntity {
    return {
        id,
        type: "node",
        label: "",
        value: [p[0], p[1]],
        state,
        x: p[0] * DISK_RADIUS_PX,
        y: -p[1] * DISK_RADIUS_PX,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number; q?: number; depth?: number } | null) ?? {};
    const p = Math.max(3, Math.round(task.p ?? 5));
    const q = Math.max(3, Math.round(task.q ?? 4));
    const depth = Math.max(1, Math.min(6, Math.round(task.depth ?? DEPTH)));

    if ((p - 2) * (q - 2) <= 4) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: `{${p}, ${q}} is not a hyperbolic tiling – nothing to draw.`,
            codeLineNumber: 0,
            layout: "point",
            meta: { p, q },
        };
        return;
    }

    const angleA = Math.PI / p;
    const angleB = Math.PI / q;

    // Side lengths from the hyperbolic law of cosines for a right triangle.
    const sideA = Math.acosh(Math.cos(angleA) / Math.sin(angleB));
    const sideB = Math.acosh(Math.cos(angleB) / Math.sin(angleA));
    const sideC = Math.acosh(1 / Math.tan(angleA) / Math.tan(angleB));

    const origin: P = [0, 0];
    const vertexA: P = [Math.tanh(sideB / 2), 0];
    const vertexB: P = [0, Math.tanh(sideA / 2)];

    const vertices: P[] = [];
    const vertexIndex = new Map<string, number>();
    const edgeKeys = new Set<string>();
    const edgeList: Array<{ a: number; b: number }> = [];
    const edges: VisualEdge[] = [];

    const ensureVertex = (point: P): number => {
        const key = vertexKey(point);
        const found = vertexIndex.get(key);
        if (found !== undefined) return found;
        const index = vertices.length;
        vertices.push(point);
        vertexIndex.set(key, index);
        return index;
    };

    const addTriangle = (triangle: P[]) => {
        for (let i = 0; i < 3; i += 1) {
            const j = (i + 1) % 3;
            const a = ensureVertex(triangle[i]!);
            const b = ensureVertex(triangle[j]!);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (edgeKeys.has(key)) continue;
            edgeKeys.add(key);
            edgeList.push({ a, b });
            edges.push({
                id: `e-${edgeList.length - 1}`,
                sourceId: `v-${a}`,
                targetId: `v-${b}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
    };

    const snapshot = (extraNodes: VisualEntity[] = []) => ({
        entities: [
            ...vertices.map((point, index) => node(`v-${index}`, point, "visited")),
            ...extraNodes,
        ],
        edges: edges.map((edge) => ({ ...edge })),
    });

    const fundamental: P[] = [origin, vertexA, vertexB];
    addTriangle(fundamental);
    let step = 0;

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Fundamental triangle for the {${p}, ${q}} tiling: angles π/${p}, π/${q}, π/2.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { p, q, depth },
    };
    step += 1;

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Side lengths from the hyperbolic law of cosines: ${sideA.toFixed(3)}, ${sideB.toFixed(3)}, ${sideC.toFixed(3)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { sideA, sideB, sideC },
    };
    step += 1;

    const circle = orthogonalCircle(vertexA, vertexB);

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `The third side is an arc of the circle centered at (${circle.center[0].toFixed(3)}, ${circle.center[1].toFixed(3)}) with radius ${circle.radius.toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { cx: circle.center[0], cy: circle.center[1], radius: circle.radius },
    };
    step += 1;

    const seen = new Set<string>([triangleKey(fundamental)]);
    let frontier: P[][] = [fundamental];
    let triangleCount = 1;

    for (let level = 1; level <= depth; level += 1) {
        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Depth ${level}: reflect ${frontier.length} triangles across their edges.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { level, frontier: frontier.length, candidates: frontier.length * 3 },
        };
        step += 1;

        const next: P[][] = [];
        let duplicates = 0;
        for (const triangle of frontier) {
            for (let edge = 0; edge < 3; edge += 1) {
                const candidate = reflectedTriangle(triangle, edge);
                const key = triangleKey(candidate);
                if (seen.has(key)) {
                    duplicates += 1;
                } else if (triangleCount + next.length < CAP) {
                    seen.add(key);
                    next.push(candidate);
                }
            }
        }

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Depth ${level}: kept ${next.length} new triangles and discarded ${duplicates} already seen.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { level, fresh: next.length, duplicates },
        };
        step += 1;

        for (const triangle of next) addTriangle(triangle);
        triangleCount += next.length;

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Depth ${level}: added them, giving ${vertices.length} vertices and ${edges.length} edges.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { level, vertices: vertices.length, edges: edges.length },
        };
        step += 1;

        frontier = next;

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Depth ${level} complete; continue with the next layer.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { level, next: frontier.length },
        };
        step += 1;

        if (frontier.length === 0) break;
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Done: a {${p}, ${q}} patch with ${vertices.length} vertices and ${edges.length} edges.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { p, q, vertices: vertices.length, edges: edges.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A kaleidoscope makes a pattern by reflecting a wedge of glass in its mirrors. The hyperbolic disk works the same way: choose a small triangle whose angles are exactly the fractions of a half-turn dictated by p and q, then reflect it across its sides. Because the reflections are hyperbolic isometries, the copies fit together perfectly and fill the disk.",
        invariants: [
            "Every generated vertex stays strictly inside the unit disk.",
            "Every edge has one of the three fundamental side lengths.",
            "Each new triangle shares a full edge with the triangle it came from.",
        ],
        correctness:
            "The triangle with angles π/p, π/q, π/2 exists in hyperbolic geometry precisely when (p−2)(q−2) > 4, by the Gauss-Bonnet condition for a hyperbolic triangle. Reflections across its sides are isometries that generate a discrete group acting on the disk. The orbit of the fundamental triangle tiles the disk without overlap, and grouping p triangles around the π/p vertex and q around the π/q vertex yields the regular {p, q} tiling. Deduplicating by vertex coordinates keeps exactly one copy of each triangle.",
        complexityRationale:
            "A BFS visits each reachable triangle once; for each it performs three reflections and hashes the rounded vertex coordinates. With T triangles the total is O(T) time and O(T) space for the seen set, vertices, and edges.",
        uses: [
            "Illustrating hyperbolic geometry and reflection groups",
            "Generating decorative tilings and procedural textures",
            "Studying crystallographic groups in non-Euclidean spaces",
        ],
        references: [
            "Coxeter, Regular Polytopes, Dover (1973)",
            "Magnus, Noneuclidean Tesselations and Their Groups, Academic Press (1974)",
        ],
        workedExample:
            "For {5, 4} the fundamental angles are 36°, 45°, and 90°. The law of cosines gives sides of roughly 0.527, 0.642, and 0.849 hyperbolic units. Reflecting once produces three neighbors; reflecting again produces six more, and the edge graph grows into a fivefold-symmetric flower pattern.",
    },

    id: "hyperbolic-tiling-poincare",
    name: "Hyperbolic Tiling (Poincaré Disk)",
    category: "geometry",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { p: 5, q: 4, depth: DEPTH },
    visualType: "point",
    run,
    pseudocode: [
        "place the fundamental triangle with angles π/p, π/q, π/2",
        "compute the side lengths from the hyperbolic law of cosines",
        "find the circle orthogonal to the disk through two vertices",
        "reflect each triangle across one of its three edges",
        "discard copies whose rounded vertices were already seen",
        "add the new triangles to the tiling",
        "continue to the next layer",
        "done: the reflections tile the Poincaré disk",
    ],
};

export default module;

/**
 * viviani-theorem.ts - Viviani's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In an equilateral triangle, the sum of the perpendicular distances from any
 * interior point P to the three sides is constant and equal to the altitude h.
 * The demo picks several interior points, drops a perpendicular to each side,
 * measures the three distances, and shows that their sum never changes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per point
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The triangle is drawn with three vertex nodes and three side edges.
 *   - P is a BLUE (active) node.
 *   - Each perpendicular is an edge from P to a foot node on its side.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The distances are non-negative for an interior point.
 *   - The sum equals the altitude for every interior point.
 *   - In barycentric coordinates, d_i = lambda_i * h.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function footOfPerpendicular(p: Pt, a: Pt, b: Pt): Pt {
    const d = sub(b, a);
    const len2 = d[0] * d[0] + d[1] * d[1];
    if (len2 < 1e-12) return a;
    const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / len2;
    return [a[0] + t * d[0], a[1] + t * d[1]];
}

function distance(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Viviani's theorem generator.
 *
 * @param input `{ side?: number }` - side length of the equilateral triangle.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { side?: unknown } | null) ?? {};
    const raw = typeof task.side === "number" && Number.isFinite(task.side) ? task.side : 4;
    const side = Math.min(Math.max(raw, 1), 10);
    const height = (side * Math.sqrt(3)) / 2;
    const scale = 45;

    const A: Pt = [0, 0];
    const B: Pt = [side, 0];
    const C: Pt = [side / 2, height];
    const vertices: Pt[] = [A, B, C];

    const vertexNodes: VisualEntity[] = vertices.map((point, index) => ({
        id: `v-${index}`,
        type: "node" as const,
        label: String.fromCharCode(65 + index),
        value: point,
        state: "idle" as const,
        x: point[0] * scale,
        y: -point[1] * scale,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    }));

    const sideEdges: VisualEdge[] = [0, 1, 2].map((index) => ({
        id: `side-${index}`,
        sourceId: `v-${index}`,
        targetId: `v-${(index + 1) % 3}`,
        label: "",
        state: "idle" as const,
        directed: false,
    }));

    const samples: Pt[] = [
        [0.5 * A[0] + 0.3 * B[0] + 0.2 * C[0], 0.5 * A[1] + 0.3 * B[1] + 0.2 * C[1]],
        [0.2 * A[0] + 0.5 * B[0] + 0.3 * C[0], 0.2 * A[1] + 0.5 * B[1] + 0.3 * C[1]],
        [0.3 * A[0] + 0.2 * B[0] + 0.5 * C[0], 0.3 * A[1] + 0.2 * B[1] + 0.5 * C[1]],
    ];

    let p: Pt = samples[0] ?? [0, 0];
    let feet: Pt[] = [A, A, A];
    let distances: number[] = [0, 0, 0];
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            ...vertexNodes.map((node) => ({ ...node })),
            {
                id: "p",
                type: "node",
                label: "P",
                value: p,
                state: "active",
                x: p[0] * scale,
                y: -p[1] * scale,
                width: 0,
                height: 0,
                metadata: { x: Number(p[0].toFixed(6)), y: Number(p[1].toFixed(6)) },
            },
            ...feet.map((point, index) => ({
                id: `f-${index}`,
                type: "node" as const,
                label: `d${index + 1}`,
                value: point,
                state: "visited" as const,
                x: point[0] * scale,
                y: -point[1] * scale,
                width: 0,
                height: 0,
                metadata: {
                    x: Number(point[0].toFixed(6)),
                    y: Number(point[1].toFixed(6)),
                    distance: Number((distances[index] ?? 0).toFixed(6)),
                },
            })),
        ];
        const edges: VisualEdge[] = [
            ...sideEdges.map((edge) => ({ ...edge })),
            ...feet.map((_, index) => ({
                id: `perp-${index}`,
                sourceId: "p",
                targetId: `f-${index}`,
                label: "",
                state: "comparing" as const,
                directed: false,
            })),
        ];
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    yield snapshot(0, `Equilateral triangle with side ${side} and altitude h = ${height.toFixed(4)}.`, {
        side,
        h: Number(height.toFixed(6)),
    });

    for (let index = 0; index < samples.length; index += 1) {
        p = samples[index] ?? [0, 0];
        feet = [footOfPerpendicular(p, B, C), footOfPerpendicular(p, C, A), footOfPerpendicular(p, A, B)];
        distances = feet.map((foot) => distance(p, foot));

        yield snapshot(
            1,
            `Choose interior point P = (${p[0].toFixed(3)}, ${p[1].toFixed(3)}).`,
            { px: Number(p[0].toFixed(6)), py: Number(p[1].toFixed(6)) },
        );
        yield snapshot(
            2,
            "Drop a perpendicular from P to each side.",
            { feet: feet.map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]) },
        );
        yield snapshot(
            3,
            `Distances: d1 = ${distances[0]?.toFixed(4)}, d2 = ${distances[1]?.toFixed(4)}, d3 = ${distances[2]?.toFixed(4)}.`,
            {
                d1: Number((distances[0] ?? 0).toFixed(6)),
                d2: Number((distances[1] ?? 0).toFixed(6)),
                d3: Number((distances[2] ?? 0).toFixed(6)),
            },
        );
        const sum = distances.reduce((total, value) => total + value, 0);
        yield snapshot(
            4,
            `Sum = ${sum.toFixed(4)}, altitude h = ${height.toFixed(4)}; the difference is ${(sum - height).toFixed(8)}.`,
            {
                px: Number(p[0].toFixed(6)),
                py: Number(p[1].toFixed(6)),
                d1: Number((distances[0] ?? 0).toFixed(6)),
                d2: Number((distances[1] ?? 0).toFixed(6)),
                d3: Number((distances[2] ?? 0).toFixed(6)),
                sum: Number(sum.toFixed(6)),
                h: Number(height.toFixed(6)),
                difference: Number((sum - height).toFixed(9)),
            },
        );
        if (index < samples.length - 1) {
            yield snapshot(5, "Move P to a new interior position and repeat.", {
                next: index + 1,
            });
        }
    }

    yield snapshot(6, "Done: the sum of the three distances always equals the altitude.", {
        h: Number(height.toFixed(6)),
    });
}

/** Viviani's theorem module, registered with the engine. */
const module: AlgorithmModule = {
    id: "viviani-theorem",
    name: "Viviani's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { side: 4 },
    visualType: "point",
    run,
    pseudocode: [
        "given an equilateral triangle with altitude h",
        "choose a point P inside the triangle",
        "drop a perpendicular from P to each side and measure d_1, d_2, d_3",
        "sum <- d_1 + d_2 + d_3",
        "compare sum with h",
        "move P to a new position and repeat",
        "done: the sum always equals h (Viviani's theorem)",
    ],
    education: {
        intuition:
            "Inside an equilateral triangle, moving toward one side necessarily moves away from the others. Viviani's theorem says the three losses and gains cancel exactly, so the total distance to the boundary is a conserved quantity, like the total area of three thin triangles that together tile the original.",
        invariants: [
            "Each perpendicular distance is non-negative while P is inside.",
            "The three distances sum to the altitude.",
            "In barycentric coordinates (lambda_1, lambda_2, lambda_3), d_i = lambda_i * h.",
        ],
        correctness:
            "Join P to the three vertices. This splits the triangle into three triangles whose bases are the sides and whose heights are exactly the three perpendicular distances. Because the triangle is equilateral, every side has the same length L, so the three areas add to (L/2)(d_1 + d_2 + d_3). But the total area is also (L/2)h. Dividing by L/2 gives d_1 + d_2 + d_3 = h.",
        complexityRationale:
            "For each sampled point the algorithm computes three projections and three distances, a constant amount of arithmetic, and stores a constant number of values.",
        uses: [
            "A classic geometry proof technique based on area dissections",
            "Teaching barycentric coordinates and distance functions",
            "Fairness-style arguments where a conserved sum constrains a point",
        ],
        references: [
            "Viviani, 'De maximis et minimis' (1659)",
            "Coxeter and Greitzer, Geometry Revisited, Section 2.4 (1967)",
            "Weisstein, MathWorld entry on Viviani's Theorem",
        ],
        workedExample:
            "Take a unit-side equilateral triangle with altitude sqrt(3)/2 = 0.8660. The point P = (0.5, 0.2) has distance 0.2 to the base and 0.3330 to each of the two slanted sides. Their sum is 0.8660, exactly the altitude.",
    },
};

export default module;

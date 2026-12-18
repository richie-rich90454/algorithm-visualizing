/**
 * triangle-incenter.ts - Triangle Incenter and Inradius
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the incenter of a triangle, the point where the three angle
 * bisectors meet and the center of the inscribed circle. Weighting each
 * vertex by the length of the opposite side gives it directly:
 *
 *   I = (a A + b B + c C) / (a + b + c)
 *
 * where a = |B - C|, b = |C - A|, c = |A - B|. The inradius is the triangle
 * area divided by the semiperimeter.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The triangle is drawn as three nodes joined by edges.
 *   - The incenter appears as a node once computed.
 *   - The final frame draws the three angle bisectors in GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The incenter is equidistant from all three sides.
 *   - That common distance is the inradius.
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function dist(p: Pt, q: Pt): number {
    return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

function node(id: string, label: string, p: Pt, state: VisualEntity["state"]): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * 40,
        y: -p[1] * 40,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: [Pt, Pt, Pt] } | null) ?? {};
    const triangle: [Pt, Pt, Pt] = task.triangle ?? [
        [0, 0],
        [6, 0],
        [2, 4],
    ];
    const A: Pt = [triangle[0]?.[0] ?? 0, triangle[0]?.[1] ?? 0];
    const B: Pt = [triangle[1]?.[0] ?? 0, triangle[1]?.[1] ?? 0];
    const C: Pt = [triangle[2]?.[0] ?? 0, triangle[2]?.[1] ?? 0];
    const a = dist(B, C);
    const b = dist(C, A);
    const c = dist(A, B);
    const perimeter = a + b + c || 1;
    const I: Pt = [
        (a * A[0] + b * B[0] + c * C[0]) / perimeter,
        (a * A[1] + b * B[1] + c * C[1]) / perimeter,
    ];
    const area = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) / 2;
    const semiperimeter = perimeter / 2;
    const inradius = area / (semiperimeter || 1);

    const baseNodes = (): VisualEntity[] => [
        node("A", "A", A, "active"),
        node("B", "B", B, "active"),
        node("C", "C", C, "active"),
    ];
    const baseEdges = (state: VisualEntity["state"] = "idle"): VisualEdge[] => [
        { id: "e-AB", sourceId: "A", targetId: "B", label: "", state, directed: false },
        { id: "e-BC", sourceId: "B", targetId: "C", label: "", state, directed: false },
        { id: "e-CA", sourceId: "C", targetId: "A", label: "", state, directed: false },
    ];

    let step = 0;
    yield {
        stepNumber: step,
        entities: baseNodes(),
        edges: baseEdges(),
        description: `Triangle with vertices A, B, C.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { triangle },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: baseNodes(),
        edges: baseEdges("comparing"),
        description: `Sides: a = |BC| = ${a.toFixed(4)}, b = |CA| = ${b.toFixed(4)}, c = |AB| = ${c.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { a, b, c },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...baseNodes(), node("I", "I", I, "comparing")],
        edges: baseEdges(),
        description: `Incenter I = (a A + b B + c C) / ${perimeter.toFixed(4)} = (${I[0].toFixed(4)}, ${I[1].toFixed(4)}).`,
        codeLineNumber: 2,
        layout: "point",
        meta: { incenter: [I[0], I[1]] },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...baseNodes(), node("I", "I", I, "comparing")],
        edges: baseEdges(),
        description: `Area = |cross(B - A, C - A)| / 2 = ${area.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { area },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...baseNodes(), node("I", "I", I, "comparing")],
        edges: baseEdges(),
        description: `Inradius r = area / semiperimeter = ${inradius.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { inradius },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...baseNodes(), node("I", "I", I, "sorted")],
        edges: [
            ...baseEdges(),
            {
                id: "e-IA",
                sourceId: "I",
                targetId: "A",
                label: "",
                state: "sorted",
                directed: false,
            },
            {
                id: "e-IB",
                sourceId: "I",
                targetId: "B",
                label: "",
                state: "sorted",
                directed: false,
            },
            {
                id: "e-IC",
                sourceId: "I",
                targetId: "C",
                label: "",
                state: "sorted",
                directed: false,
            },
        ],
        description: `Done: incenter (${I[0].toFixed(4)}, ${I[1].toFixed(4)}) with inradius ${inradius.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { answer: [I[0], I[1]], inradius },
    };
}

const module: AlgorithmModule = {
    id: "triangle-incenter",
    name: "Triangle Incenter and Inradius",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [0, 0],
            [6, 0],
            [2, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from triangle vertices A, B, C",
        "side a <- |B - C|, b <- |C - A|, c <- |A - B|",
        "incenter <- (a A + b B + c C) / (a + b + c)",
        "area <- |cross(B - A, C - A)| / 2",
        "inradius <- area / semiperimeter",
        "done: center and radius of the incircle",
    ],
    education: {
        intuition:
            "The incenter is the point equally far from all three sides, which is exactly where the angle bisectors cross. Weighting each vertex by the length of the side opposite it balances those distances, so the weighted average lands on the incenter. The common distance is the inradius, and area equals semiperimeter times inradius.",
        invariants: [
            "The incenter lies strictly inside the triangle for a non-degenerate triangle.",
            "Its perpendicular distance to each side equals the inradius.",
            "Each vertex weight equals the opposite side length.",
        ],
        correctness:
            "A point has equal distances to sides AB and AC exactly when it lies on the angle bisector at A, and similarly at B. The three bisectors concur at one point, so the incenter is unique. The barycentric weights proportional to side lengths satisfy the bisector property, because the distance from the weighted average to a side is proportional to the opposite weight. Hence the formula returns the incenter, and area = (1/2)(perimeter)(inradius) gives the radius.",
        complexityRationale:
            "Three distances, a weighted average, one cross product, and a division use a constant number of operations, so time and space are constant.",
        uses: [
            "Computing the largest inscribed circle of a triangle",
            "Mesh generation and triangulation quality checks",
            "Robot path planning around triangular obstacles",
        ],
        references: ["Coxeter and Greitzer, Geometry Revisited", "Weisstein, Incenter, MathWorld"],
        workedExample:
            "For A=(0,0), B=(6,0), C=(2,4) the sides are about 5.657, 4.472, and 6. The weighted average is (2.4078, 1.4884), and area 12 divided by semiperimeter 8.0645 gives inradius about 1.4884, matching the distance to the base.",
    },
};

export default module;

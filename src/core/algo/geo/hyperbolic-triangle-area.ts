/**
 * hyperbolic-triangle-area.ts - Area of a Hyperbolic Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In hyperbolic geometry the angles of a triangle fall short of pi, and the
 * shortfall is exactly its area (Gauss-Bonnet):
 *
 *   area = pi - (A + B + C)
 *
 * Given the three side lengths, each angle follows from the hyperbolic law of
 * cosines, for example
 *
 *   cos A = (cosh b cosh c - cosh a) / (sinh b sinh c)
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
 *   - The three vertices are nodes joined by edges labeled with side lengths.
 *   - The vertex whose angle is being solved is YELLOW (comparing).
 *   - The finished triangle is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A + B + C < pi for every nondegenerate hyperbolic triangle.
 *   - Sides must satisfy the strict triangle inequality.
 *   - As the sides shrink, the area approaches the Euclidean area.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const POSITIONS: Record<string, Pt> = {
    A: [0, 0],
    B: [8, 0],
    C: [3, 5],
};

function clamp(value: number): number {
    return Math.max(-1, Math.min(1, value));
}

function node(id: string, state: EntityState, label: string): VisualEntity {
    const at = POSITIONS[id] ?? [0, 0];
    return {
        id,
        type: "node",
        label,
        value: at,
        state,
        x: at[0] * 35 + 120,
        y: 320 - at[1] * 35,
        width: 0,
        height: 0,
        metadata: { index: id.charCodeAt(0) - 65 },
    };
}

function edge(source: string, target: string, label: string, state: EntityState): VisualEdge {
    return {
        id: `edge-${source}-${target}`,
        sourceId: source,
        targetId: target,
        label,
        state,
        directed: false,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sides?: number[] } | null) ?? {};
    const raw = task.sides && task.sides.length === 3 ? task.sides : [1, 1.2, 1.5];
    const valid =
        raw.every((side) => Number.isFinite(side) && side > 0) &&
        (raw[0] ?? 0) + (raw[1] ?? 0) > (raw[2] ?? 0) &&
        (raw[1] ?? 0) + (raw[2] ?? 0) > (raw[0] ?? 0) &&
        (raw[2] ?? 0) + (raw[0] ?? 0) > (raw[1] ?? 0);
    const [a = 1, b = 1.2, c = 1.5] = valid ? raw : [1, 1.2, 1.5];

    const cosA = (Math.cosh(b) * Math.cosh(c) - Math.cosh(a)) / (Math.sinh(b) * Math.sinh(c));
    const cosB = (Math.cosh(c) * Math.cosh(a) - Math.cosh(b)) / (Math.sinh(c) * Math.sinh(a));
    const cosC = (Math.cosh(a) * Math.cosh(b) - Math.cosh(c)) / (Math.sinh(a) * Math.sinh(b));
    const angleA = Math.acos(clamp(cosA));
    const angleB = Math.acos(clamp(cosB));
    const angleC = Math.acos(clamp(cosC));
    const defect = Math.PI - (angleA + angleB + angleC);

    const nodes = (stage: number): VisualEntity[] => [
        node("A", stage === 1 ? "comparing" : stage >= 6 ? "sorted" : "unvisited", "A"),
        node("B", stage === 2 ? "comparing" : stage >= 6 ? "sorted" : "unvisited", "B"),
        node("C", stage === 3 ? "comparing" : stage >= 6 ? "sorted" : "unvisited", "C"),
    ];
    const edges = (stage: number): VisualEdge[] => [
        edge("A", "B", `c = ${c}`, stage >= 6 ? "sorted" : "idle"),
        edge("B", "C", `a = ${a}`, stage >= 6 ? "sorted" : "idle"),
        edge("C", "A", `b = ${b}`, stage >= 6 ? "sorted" : "idle"),
    ];

    const frames: Array<{ line: number; text: string; meta: Record<string, number> }> = [
        {
            line: 0,
            text: `Hyperbolic triangle with sides a = ${a}, b = ${b}, c = ${c}.`,
            meta: { a, b, c },
        },
        {
            line: 1,
            text: `cos A = (cosh b cosh c - cosh a) / (sinh b sinh c) = ${cosA.toFixed(6)}.`,
            meta: { cosA },
        },
        {
            line: 2,
            text: `cos B = (cosh c cosh a - cosh b) / (sinh c sinh a) = ${cosB.toFixed(6)}.`,
            meta: { cosB },
        },
        {
            line: 3,
            text: `cos C = (cosh a cosh b - cosh c) / (sinh a sinh b) = ${cosC.toFixed(6)}.`,
            meta: { cosC },
        },
        {
            line: 4,
            text: `A = ${angleA.toFixed(4)}, B = ${angleB.toFixed(4)}, C = ${angleC.toFixed(4)} radians.`,
            meta: { angleA, angleB, angleC },
        },
        {
            line: 5,
            text: `Defect = pi - (A + B + C) = ${defect.toFixed(6)}.`,
            meta: { defect },
        },
        {
            line: 6,
            text: "Done: the hyperbolic area equals the angle defect.",
            meta: { area: defect },
        },
    ];

    let step = 0;
    for (const frame of frames) {
        yield {
            stepNumber: step,
            entities: nodes(frame.line),
            edges: edges(frame.line),
            description: frame.text,
            codeLineNumber: frame.line,
            layout: "point",
            meta: frame.meta,
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "hyperbolic-triangle-area",
    name: "Hyperbolic Triangle Area",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { sides: [1, 1.2, 1.5] },
    visualType: "point",
    run,
    pseudocode: [
        "start from the three side lengths a, b, c of a hyperbolic triangle",
        "cos A <- (cosh b cosh c - cosh a) / (sinh b sinh c)",
        "cos B <- (cosh c cosh a - cosh b) / (sinh c sinh a)",
        "cos C <- (cosh a cosh b - cosh c) / (sinh a sinh b)",
        "A, B, C <- arccos of each cosine",
        "defect <- pi - (A + B + C)",
        "done: hyperbolic area equals the defect",
    ],
    education: {
        intuition:
            "In flat geometry the angles of a triangle add to exactly pi. In hyperbolic space there is always a shortfall, and Gauss-Bonnet says the shortfall is the area. So measuring the three angles is the same as measuring the area, no integration required.",
        invariants: [
            "Each cosine is clamped to [-1, 1] before the arccosine.",
            "The three sides satisfy the strict triangle inequality.",
            "A + B + C stays strictly below pi.",
        ],
        correctness:
            "The hyperbolic law of cosines is an identity in the hyperbolic plane, so each computed angle is exact for the given sides. Gauss-Bonnet for a geodesic triangle states that its area equals pi minus the sum of its interior angles. Combining the two gives the defect as the area. For tiny triangles the curvature effect vanishes to second order and the defect matches the Euclidean excess computation.",
        complexityRationale:
            "A fixed number of hyperbolic and inverse trigonometric operations is performed, so time and space are constant.",
        uses: [
            "Computing areas in hyperbolic geometry and tiling groups",
            "A discrete version of the Gauss-Bonnet theorem",
            "Curvature estimates in mesh processing",
        ],
        references: [
            "Bonnet, Mémoire sur la théorie générale des surfaces, 1848",
            "Cannon, Floyd, Kenyon, and Parry, Hyperbolic Geometry",
            "Ratcliffe, Foundations of Hyperbolic Manifolds",
        ],
        workedExample:
            "For an equilateral hyperbolic triangle with sides 1, 1, 1 each angle is about 0.9185 radians, so the area is pi - 3(0.9185) = 0.3861.",
    },
};

export default module;

/**
 * hippocrates-lunes-area.ts - Hippocrates' lunes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Draw semicircles outward on the two legs and on the hypotenuse of a right
 * triangle. The two crescent-shaped lunes between the leg semicircles and the
 * hypotenuse semicircle have total area equal to the area of the triangle.
 *
 *   A_a = (pi / 8) a^2,  A_b = (pi / 8) b^2,  A_c = (pi / 8) c^2
 *   lunes = A_a + A_b - (A_c - triangle)
 *
 * Because c^2 = a^2 + b^2, the semicircle areas satisfy A_c = A_a + A_b, so
 * the lunes reduce to the triangle area a b / 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the arithmetic, plus O(K) to sample the arcs
 *   Space: O(K) for the displayed arc outlines
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The right triangle is drawn with its vertices as nodes.
 *   - The semicircle being added is YELLOW (comparing); earlier arcs are BLUE.
 *   - The final lunes area is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result does not depend on pi: it cancels in the subtraction.
 *   - The identity is a precursor of the arbelos and of circle squaring.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 24;
const ARC_SAMPLES = 24;

function arcPoints(center: Pt, radius: number, start: number, end: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i <= ARC_SAMPLES; i += 1) {
        const angle = start + ((end - start) * i) / ARC_SAMPLES;
        points.push([center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]);
    }
    return points;
}

function pointNode(id: string, p: Pt, state: EntityState, label: string, kind: string): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * SCALE,
        y: -p[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { kind, px: p[0], py: p[1] },
    };
}

function segment(id: string, sourceId: string, targetId: string, state: EntityState): VisualEdge {
    return { id, sourceId, targetId, label: "", state, directed: false };
}

function arcEntities(prefix: string, points: Pt[], state: EntityState): VisualEntity[] {
    return points.map((p, i) => pointNode(`${prefix}-p-${i}`, p, state, "", "arc"));
}

function arcEdges(prefix: string, points: Pt[], state: EntityState): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i + 1 < points.length; i += 1) {
        edges.push(segment(`${prefix}-e-${i}`, `${prefix}-p-${i}`, `${prefix}-p-${i + 1}`, state));
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number } | null) ?? {};
    const a = typeof task.a === "number" && task.a > 0 ? task.a : 3;
    const b = typeof task.b === "number" && task.b > 0 ? task.b : 4;
    const c = Math.hypot(a, b);
    const triangleArea = (a * b) / 2;
    const semiA = (Math.PI * a * a) / 8;
    const semiB = (Math.PI * b * b) / 8;
    const semiC = (Math.PI * c * c) / 8;
    const lunesArea = semiA + semiB - (semiC - triangleArea);
    const phi = Math.atan2(b, a);

    const A: Pt = [0, 0];
    const B: Pt = [a, 0];
    const C: Pt = [0, b];

    const arcs: Array<{ prefix: string; points: Pt[]; label: string }> = [
        { prefix: "arc-a", points: arcPoints([a / 2, 0], a / 2, Math.PI, 2 * Math.PI), label: `A_a = ${semiA.toFixed(4)}` },
        { prefix: "arc-b", points: arcPoints([0, b / 2], b / 2, Math.PI / 2, (3 * Math.PI) / 2), label: `A_b = ${semiB.toFixed(4)}` },
        { prefix: "arc-c", points: arcPoints([a / 2, b / 2], c / 2, -phi, Math.PI - phi), label: `A_c = ${semiC.toFixed(4)}` },
    ];

    let step = 0;
    const emit = (
        description: string,
        line: number,
        visibleArcs: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [
            pointNode("v-A", A, "active", "A", "vertex"),
            pointNode("v-B", B, "active", "B", "vertex"),
            pointNode("v-C", C, "active", "C", "vertex"),
        ];
        const edges: VisualEdge[] = [
            segment("tri-AB", "v-A", "v-B", "active"),
            segment("tri-BC", "v-B", "v-C", "active"),
            segment("tri-CA", "v-C", "v-A", "active"),
        ];
        for (let k = 0; k < visibleArcs; k += 1) {
            const arc = arcs[k];
            if (!arc) continue;
            const state: EntityState = k === visibleArcs - 1 ? "comparing" : "path";
            entities.push(...arcEntities(arc.prefix, arc.points, state));
            edges.push(...arcEdges(arc.prefix, arc.points, state));
        }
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

    yield emit(`Right triangle with legs a = ${a} and b = ${b}; the hypotenuse is c = ${c.toFixed(4)}.`, 0, 0, { a, b, c });

    for (let k = 0; k < arcs.length; k += 1) {
        const arc = arcs[k];
        if (!arc) continue;
        yield emit(
            `Draw the semicircle on ${k === 2 ? "the hypotenuse" : `leg ${k === 0 ? "a" : "b"}`}: ${arc.label}.`,
            k + 1,
            k + 1,
            { a, b, c, semicircle: arc.label },
        );
    }

    yield emit(
        `Pythagoras gives c^2 = a^2 + b^2 = ${(a * a + b * b).toFixed(4)}, so A_c = A_a + A_b = ${(semiA + semiB).toFixed(4)}.`,
        4,
        3,
        { a, b, c, semiA, semiB, semiC },
    );

    yield emit(
        `Lunes area = A_a + A_b - (A_c - triangle) = ${(semiA + semiB).toFixed(4)} - (${semiC.toFixed(4)} - ${triangleArea.toFixed(4)}) = ${lunesArea.toFixed(4)}.`,
        5,
        3,
        { a, b, c, triangleArea, lunesArea },
    );

    yield emit(
        `Answer: the two lunes have total area ${lunesArea.toFixed(4)}, exactly the triangle area ${triangleArea.toFixed(4)}.`,
        6,
        3,
        { answer: lunesArea, triangleArea },
    );
}

const module: AlgorithmModule = {
    id: "hippocrates-lunes-area",
    name: "Hippocrates' Lunes",
    category: "geometry",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: { a: 3, b: 4 },
    visualType: "point",
    run,
    pseudocode: [
        "start from a right triangle with legs a and b",
        "draw the semicircle on leg a with area A_a",
        "draw the semicircle on leg b with area A_b",
        "draw the semicircle on hypotenuse c with area A_c",
        "use c^2 = a^2 + b^2 so A_c = A_a + A_b",
        "lunes area <- A_a + A_b - (A_c - triangle area)",
        "answer: lunes area equals the triangle area",
    ],
    education: {
        intuition:
            "Hippocrates observed that the two crescent moons left over when semicircles on the legs of a right triangle are compared with the semicircle on the hypotenuse have the same area as the triangle itself. The curved pieces look unrelated to the straight triangle, but the Pythagorean relation makes the circular parts cancel exactly.",
        invariants: [
            "The triangle is right-angled, so c^2 = a^2 + b^2.",
            "A semicircle on a side of length s has area (pi / 8) s^2.",
            "The hypotenuse semicircle covers the triangle plus the two circular segments between it and the leg semicircles.",
        ],
        correctness:
            "The two leg semicircles together cover the two lunes plus the two circular segments that lie inside the hypotenuse semicircle. The hypotenuse semicircle covers the same two segments plus the triangle. Subtracting the segments from both descriptions gives lunes area = A_a + A_b - A_c + triangle. Since A_c = A_a + A_b by Pythagoras, the lunes area equals the triangle area.",
        complexityRationale:
            "The areas are a fixed number of arithmetic operations. Sampling K points per arc to draw the outlines costs O(K) time and space, with K fixed at 24 here.",
        uses: [
            "A classical example of area equivalence by dissection",
            "An early step toward the problem of squaring the circle",
            "A geometric argument whose circular terms cancel",
        ],
        references: [
            "Hippocrates of Chios, as reported by Simplicius, fifth century BCE",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
        ],
        workedExample:
            "For legs 3 and 4 the hypotenuse is 5. The semicircle areas are 9pi/8, 2pi, and 25pi/8. The triangle has area 6, so the lunes area is 9pi/8 + 2pi - (25pi/8 - 6) = 6, matching the triangle.",
    },
};

export default module;

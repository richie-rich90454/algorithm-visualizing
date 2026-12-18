/**
 * reuleaux-triangle-constant-width.ts - Reuleaux triangle and Barbier's theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Reuleaux triangle is built from an equilateral triangle of side s by
 * replacing each side with the circular arc centered at the opposite vertex.
 *
 *   perimeter = 3 * (pi / 3) s = pi s
 *   area      = triangle + 3 segments = (pi - sqrt(3)) / 2 * s^2
 *
 * Every pair of parallel supporting lines is s apart, so the shape has
 * constant width s. Barbier's theorem then says any curve of constant width w
 * has perimeter pi w, matching the arc computation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K + D K) for K arc samples and D width directions
 *   Space: O(K)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The equilateral triangle is drawn with vertex nodes.
 *   - The arc being added is YELLOW (comparing); earlier arcs are BLUE.
 *   - The width measurement is GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The three arcs meet at the vertices with matching tangents.
 *   - The width is the same in every direction, unlike a circle-free polygon.
 *   - The area is about 0.7048 s^2, slightly less than a circle of diameter s.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

const SCALE = 20;
const ARC_SAMPLES = 20;
const WIDTH_DIRECTIONS = 12;

function add(a: Pt, b: Pt): Pt {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Pt, k: number): Pt {
    return [a[0] * k, a[1] * k];
}

function arcPoints(center: Pt, radius: number, start: number, end: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i <= ARC_SAMPLES; i += 1) {
        const angle = start + ((end - start) * i) / ARC_SAMPLES;
        points.push(add(center, scale([Math.cos(angle), Math.sin(angle)], radius)));
    }
    return points;
}

function pointNode(
    id: string,
    p: Pt,
    state: EntityState,
    label: string,
    kind: string,
): VisualEntity {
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { side?: number } | null) ?? {};
    const side = typeof task.side === "number" && task.side > 0 ? task.side : 10;
    const height = (side * Math.sqrt(3)) / 2;
    const A: Pt = [0, 0];
    const B: Pt = [side, 0];
    const C: Pt = [side / 2, height];

    const arcs: Array<{ prefix: string; center: Pt; start: number; end: number }> = [
        { prefix: "arc-A", center: A, start: 0, end: Math.PI / 3 },
        { prefix: "arc-B", center: B, start: (2 * Math.PI) / 3, end: Math.PI },
        { prefix: "arc-C", center: C, start: (4 * Math.PI) / 3, end: (5 * Math.PI) / 3 },
    ];
    const samples = arcs.map((arc) => arcPoints(arc.center, side, arc.start, arc.end));
    const boundary = samples.flat();

    const perimeter = Math.PI * side;
    const area = ((Math.PI - Math.sqrt(3)) / 2) * side * side;

    let widthMin = Number.POSITIVE_INFINITY;
    let widthMax = Number.NEGATIVE_INFINITY;
    const widths: number[] = [];
    // Exact support of the arc boundary in a direction: for each arc, the closest
    // admissible angle to the direction gives the farthest point on that arc.
    const support = (ux: number, uy: number): number => {
        const angle = Math.atan2(uy, ux);
        let best = Number.NEGATIVE_INFINITY;
        for (const arc of arcs) {
            const span = arc.end - arc.start;
            const delta = (((angle - arc.start) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            const t = arc.start + Math.min(span, Math.max(0, delta));
            best = Math.max(
                best,
                arc.center[0] * ux + arc.center[1] * uy + side * Math.cos(t - angle),
            );
        }
        return best;
    };
    for (let d = 0; d < WIDTH_DIRECTIONS; d += 1) {
        const angle = (Math.PI * d) / WIDTH_DIRECTIONS;
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const width = support(ux, uy) + support(-ux, -uy);
        widths.push(width);
        widthMin = Math.min(widthMin, width);
        widthMax = Math.max(widthMax, width);
    }
    const widthDeviation = Math.max(Math.abs(widthMax - side), Math.abs(widthMin - side));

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
            const points = samples[k];
            if (!arc || !points) continue;
            const state: EntityState = k === visibleArcs - 1 ? "comparing" : "path";
            points.forEach((p, i) =>
                entities.push(pointNode(`${arc.prefix}-p-${i}`, p, state, "", "arc")),
            );
            for (let i = 0; i + 1 < points.length; i += 1) {
                edges.push(
                    segment(
                        `${arc.prefix}-e-${i}`,
                        `${arc.prefix}-p-${i}`,
                        `${arc.prefix}-p-${i + 1}`,
                        state,
                    ),
                );
            }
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

    yield emit(`Equilateral triangle of side ${side}.`, 0, 0, { side });

    for (let k = 0; k < arcs.length; k += 1) {
        const label = ["A", "B", "C"][k];
        yield emit(
            `Draw the arc centered at ${label} with radius ${side}; it spans 60 degrees.`,
            k + 1,
            k + 1,
            { side, arc: label },
        );
    }

    yield emit(`Perimeter = 3 arcs of length (pi / 3) s = pi s = ${perimeter.toFixed(6)}.`, 4, 3, {
        side,
        perimeter,
    });

    yield emit(
        `Area = triangle + 3 segments = (pi - sqrt(3)) / 2 * s^2 = ${area.toFixed(6)}.`,
        5,
        3,
        { side, area },
    );

    yield emit(
        `Width over ${WIDTH_DIRECTIONS} directions: min ${widthMin.toFixed(6)}, max ${widthMax.toFixed(6)}, deviation ${widthDeviation.toExponential(2)}.`,
        6,
        3,
        { side, widthMin, widthMax, widthDeviation, widths },
    );

    yield emit(
        `Answer: the Reuleaux triangle has constant width ${side}; Barbier gives perimeter pi * ${side} = ${perimeter.toFixed(6)}.`,
        7,
        3,
        { answer: widthDeviation < 1e-9, perimeter, area, widthDeviation },
    );
}

const module: AlgorithmModule = {
    id: "reuleaux-triangle-constant-width",
    name: "Reuleaux Triangle",
    category: "geometry",
    complexity: { time: "O(DK)", space: "O(K)" },
    defaultInput: { side: 10 },
    visualType: "point",
    run,
    pseudocode: [
        "start with an equilateral triangle of side s",
        "draw the arc centered at A from B to C",
        "draw the arc centered at B from C to A",
        "draw the arc centered at C from A to B",
        "perimeter <- pi * s",
        "area <- (pi - sqrt(3)) / 2 * s^2",
        "for sampled directions, width <- max projection - min projection",
        "answer: every width equals s",
    ],
    education: {
        intuition:
            "Start with an equilateral triangle and bulge each side outward into an arc centered at the opposite corner. The resulting shape is the simplest curve of constant width: it can be squeezed between any pair of parallel lines exactly s apart, yet it is not a circle. This is why it makes drills that bore square holes and why it is a favorite counterexample.",
        invariants: [
            "Each arc has radius s and is centered at a triangle vertex.",
            "Adjacent arcs meet at a vertex with a common tangent.",
            "The width in any direction is the distance between two parallel supporting lines.",
        ],
        correctness:
            "Any supporting line of the Reuleaux triangle touches one of the three arcs, and the opposite support is the parallel line through the arc's center. The distance between them is exactly the radius s. Since every direction is handled by one of the three arcs, the width is s in every direction. The perimeter is three times one sixth of a circle of radius s, hence pi s, which is Barbier's theorem for constant width.",
        complexityRationale:
            "Sampling K points on each of three arcs costs O(K), and projecting them onto D directions costs O(DK). The stored outline is O(K). Here K = 20 per arc and D = 12.",
        uses: [
            "Square-hole drilling bits",
            "Manhole covers and coins of constant width",
            "A counterexample to the converse of the diameter-width relation",
        ],
        references: [
            "Barbier, Note sur le perimetre et l'aire d'une courbe quelconque, 1860",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
        ],
        workedExample:
            "For s = 10 the perimeter is 10pi, about 31.4159, and the area is (pi - sqrt(3)) / 2 * 100, about 70.477. The sampled width is 10 in every direction.",
    },
};

export default module;

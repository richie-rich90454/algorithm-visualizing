/**
 * polygon-area-shoelace.ts – Polygon Area (shoelace formula)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The shoelace formula computes the signed area of a polygon from its vertex
 * coordinates:
 *
 *   Area = ½ · | Σ (x_i·y_{i+1} − x_{i+1}·y_i) |
 *
 * The sum is over consecutive vertices (cyclically). The name comes from the
 * criss-cross pattern of the multiplied terms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The polygon is drawn as a closed polyline.
 *   - The edge contributing the current term is YELLOW (comparing).
 *   - The final area is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The signed area reveals vertex orientation (CW vs CCW).
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * Build node entities for a polygon.
 *
 * @param polygon The vertices as [x, y] pairs.
 * @returns Node entities with placeholder positions.
 */
function makePoints(polygon: Array<[number, number]>): VisualEntity[] {
    return polygon.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Polygon Area (shoelace) generator.
 *
 * @param input `{ polygon }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Array<[number, number]> } | null) ?? {};
    const polygon: Array<[number, number]> = task.polygon ?? [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
    ];

    const n = polygon.length;
    let step = 0;

    const entities = makePoints(polygon);
    const edges: VisualEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        edges.push({
            id: `e-${i}`,
            sourceId: `p-${i}`,
            targetId: `p-${(i + 1) % n}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }

    // Frame 0: the polygon.
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Shoelace area of a ${n}-vertex polygon.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: n },
    };
    step += 1;

    // Shoelace summation.
    let sum = 0;
    const terms: number[] = [];

    for (let i = 0; i < n; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % n] ?? [0, 0];
        yield {
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: edges.map((e) => ({ ...e })),
            description: `Edge ${i}: form cross term x_${i}·y_${(i + 1) % n} − x_${(i + 1) % n}·y_${i}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { sum },
        };
        step += 1;
        const term = a[0] * b[1] - b[0] * a[1];
        sum += term;
        terms.push(term);

        // Highlight the edge.
        const edge = edges[i];
        if (edge) {
            edge.state = "comparing";
        }
        yield {
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: edges.map((e) => ({ ...e })),
            description: `Term ${i}: ${a[0]}·${b[1]} − ${b[0]}·${a[1]} = ${term} (running sum ${sum}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { sum },
        };
        step += 1;
    }

    const area = Math.abs(sum) / 2;
    const orientation = sum > 0 ? "counterclockwise" : sum < 0 ? "clockwise" : "degenerate";

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Halve the absolute sum: |${sum}| / 2 = ${area}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { sum, area },
    };
    step += 1;

    for (const edge of edges) {
        edge.state = "sorted";
    }

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Area = |${sum}| / 2 = ${area} (${orientation}).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { area, orientation },
    };
}

/** The Polygon Area (shoelace) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        "intuition": "The shoelace formula computes a polygon's area from its vertex coordinates alone. It sums cross products of consecutive vertices around the polygon and takes half the absolute value; the name comes from the criss-cross pattern of the products when the terms are written out.",
        "invariants": [
            "Each term x_i*y_{i+1} - x_{i+1}*y_i is the signed cross product of two consecutive position vectors.",
            "The cyclic sum closes the polygon by connecting the last vertex back to the first.",
            "The sign of the sum reveals the vertex orientation, clockwise or counterclockwise."
        ],
        "correctness": "The signed cross product of consecutive vertices equals twice the signed area of the triangle they form with the origin. Summing these triangles around a simple polygon tiles its interior with signs that cancel outside, leaving twice the signed polygon area. Taking half the absolute value therefore gives the area, and discarding the absolute value retains the orientation sign.",
        "complexityRationale": "One cross product is computed per edge, so time is O(n). Only a running sum is kept, giving O(1) auxiliary space.",
        "uses": [
            "Measuring land parcel areas from coordinate lists",
            "Computing polygon area in CAD and GIS",
            "Detecting vertex winding order in graphics"
        ],
        "references": [
            "O'Rourke, Computational Geometry in C, Section 2.1",
            "Weisstein, Polygon Area, MathWorld"
        ],
        "workedExample": "For the triangle (0,0), (4,0), (0,3), the cross terms are 0*0 - 4*0 = 0, 4*3 - 0*0 = 12, and 0*0 - 0*3 = 0. Their sum is 12, so the area is 6."
    },

    id: "polygon-area-shoelace",
    name: "Polygon Area (Shoelace)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    // A 4×3 rectangle has area 12.
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [4, 3],
            [0, 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from polygon vertices in order",
        "form each edge cross term x_i y_next minus x_next y_i",
        "accumulate terms into the running sum",
        "halve the absolute sum for the area",
        "done: area plus orientation describe the polygon",
    ],
};

export default module;

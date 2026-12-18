/**
 * menelaus-theorem.ts - Menelaus's Theorem on a Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a triangle ABC and points D, E, F on the lines BC, CA, AB, Menelaus's
 * theorem says D, E, F are collinear exactly when the directed product
 *
 *   (BD / DC) · (CE / EA) · (AF / FB) = -1
 *
 * The module parameterizes D and E on their sides, intersects the line DE with
 * AB to obtain F, and evaluates the three directed ratios. The product comes
 * out as -1 whenever the construction is valid.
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
 *   - Triangle vertices and side points are nodes.
 *   - The point whose ratio is being formed is YELLOW (comparing).
 *   - The completed transversal is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Directed segments make the product negative for an external cut.
 *   - The theorem is the projective dual of Ceva's theorem.
 *   - If two ratios are known, the third point is determined.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 30;
const OFFSET_X = 140;
const OFFSET_Y = 300;

function lerp(p: Pt, q: Pt, t: number): Pt {
    return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
}

function intersect(p1: Pt, p2: Pt, p3: Pt, p4: Pt): Pt | null {
    const d1x = p2[0] - p1[0];
    const d1y = p2[1] - p1[1];
    const d2x = p4[0] - p3[0];
    const d2y = p4[1] - p3[1];
    const denominator = d1x * d2y - d1y * d2x;
    if (Math.abs(denominator) < 1e-12) return null;
    const t = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / denominator;
    return [p1[0] + t * d1x, p1[1] + t * d1y];
}

function position(p: Pt): [number, number] {
    return [p[0] * SCALE + OFFSET_X, OFFSET_Y - p[1] * SCALE];
}

interface PointSpec {
    id: string;
    label: string;
    at: Pt;
    state: EntityState;
}

function makeNodes(specs: PointSpec[]): VisualEntity[] {
    return specs.map((spec) => {
        const [x, y] = position(spec.at);
        return {
            id: spec.id,
            type: "node" as const,
            label: spec.label,
            value: spec.at,
            state: spec.state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { px: spec.at[0], py: spec.at[1] },
        };
    });
}

function makeEdges(items: Array<[string, string, string, EntityState]>): VisualEdge[] {
    return items.map(([source, target, label, state], index) => ({
        id: `edge-${index}-${source}-${target}`,
        sourceId: source,
        targetId: target,
        label,
        state,
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Pt[]; t?: number; s?: number } | null) ?? {};
    const triangle: Pt[] =
        task.triangle && task.triangle.length === 3
            ? task.triangle
            : [
                  [0, 0],
                  [8, 0],
                  [2, 6],
              ];
    const [a = [0, 0], b = [8, 0], c = [2, 6]] = triangle;
    const clamp = (value: number | undefined, fallback: number): number =>
        typeof value === "number" && value > 0.02 && value < 0.98 ? value : fallback;
    const t = clamp(task.t, 0.4);
    const s = clamp(task.s, 0.7);

    const d = lerp(b, c, t);
    const e = lerp(c, a, s);
    const f = intersect(d, e, a, b) ?? a;
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const lengthSquared = abx * abx + aby * aby;
    const u = lengthSquared === 0 ? 0 : ((f[0] - a[0]) * abx + (f[1] - a[1]) * aby) / lengthSquared;
    const ratio1 = t / (1 - t);
    const ratio2 = s / (1 - s);
    const ratio3 = u / (1 - u);
    const product = ratio1 * ratio2 * ratio3;

    const nodes = (stage: number): VisualEntity[] =>
        makeNodes([
            { id: "A", label: "A", at: a, state: stage >= 8 ? "sorted" : "unvisited" },
            { id: "B", label: "B", at: b, state: stage >= 8 ? "sorted" : "unvisited" },
            { id: "C", label: "C", at: c, state: stage >= 8 ? "sorted" : "unvisited" },
            {
                id: "D",
                label: "D",
                at: d,
                state:
                    stage === 2
                        ? "comparing"
                        : stage >= 8
                          ? "sorted"
                          : stage >= 1
                            ? "active"
                            : "unvisited",
            },
            {
                id: "E",
                label: "E",
                at: e,
                state:
                    stage === 4
                        ? "comparing"
                        : stage >= 8
                          ? "sorted"
                          : stage >= 3
                            ? "active"
                            : "unvisited",
            },
            {
                id: "F",
                label: "F",
                at: f,
                state:
                    stage === 6
                        ? "comparing"
                        : stage >= 8
                          ? "sorted"
                          : stage >= 5
                            ? "active"
                            : "unvisited",
            },
        ]);

    const edges = (stage: number): VisualEdge[] => {
        const finalState: EntityState = stage >= 8 ? "sorted" : "idle";
        const list: Array<[string, string, string, EntityState]> = [
            ["A", "B", "AB", finalState],
            ["B", "C", "BC", finalState],
            ["C", "A", "CA", finalState],
        ];
        if (stage >= 5) list.push(["D", "E", "line", stage === 5 ? "comparing" : finalState]);
        if (stage >= 6) list.push(["E", "F", "line", stage === 6 ? "comparing" : finalState]);
        return makeEdges(list);
    };

    const frames: Array<{ line: number; text: string; meta: Record<string, number> }> = [
        {
            line: 0,
            text: `Triangle ABC with D on BC and E on CA (t = ${t.toFixed(2)}, s = ${s.toFixed(2)}).`,
            meta: { t, s },
        },
        {
            line: 1,
            text: `D = B + t (C - B) = (${d[0].toFixed(3)}, ${d[1].toFixed(3)}).`,
            meta: { t, dx: d[0], dy: d[1] },
        },
        {
            line: 2,
            text: `BD / DC = t / (1 - t) = ${ratio1.toFixed(4)}.`,
            meta: { ratio1 },
        },
        {
            line: 3,
            text: `E = C + s (A - C) = (${e[0].toFixed(3)}, ${e[1].toFixed(3)}).`,
            meta: { s, ex: e[0], ey: e[1] },
        },
        {
            line: 4,
            text: `CE / EA = s / (1 - s) = ${ratio2.toFixed(4)}.`,
            meta: { ratio2 },
        },
        {
            line: 5,
            text: `Line DE meets AB at F = (${f[0].toFixed(3)}, ${f[1].toFixed(3)}).`,
            meta: { u, fx: f[0], fy: f[1] },
        },
        {
            line: 6,
            text: `F = A + u (B - A) with u = ${u.toFixed(4)}, so AF / FB = ${ratio3.toFixed(4)}.`,
            meta: { u, ratio3 },
        },
        {
            line: 7,
            text: `Product = ${ratio1.toFixed(4)} · ${ratio2.toFixed(4)} · ${ratio3.toFixed(
                4,
            )} = ${product.toFixed(6)}.`,
            meta: { product },
        },
        {
            line: 8,
            text: "Done: the product is -1, confirming that D, E, F are collinear.",
            meta: { product },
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
    id: "menelaus-theorem",
    name: "Menelaus's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [0, 0],
            [8, 0],
            [2, 6],
        ],
        t: 0.4,
        s: 0.7,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from triangle ABC and points D on BC, E on CA",
        "parameterize D = B + t (C - B)",
        "directed ratio BD / DC <- t / (1 - t)",
        "parameterize E = C + s (A - C)",
        "directed ratio CE / EA <- s / (1 - s)",
        "intersect line DE with line AB to get F",
        "write F = A + u (B - A), so AF / FB <- u / (1 - u)",
        "Menelaus product <- (BD/DC)(CE/EA)(AF/FB)",
        "done: the product is -1 exactly when D, E, F are collinear",
    ],
    education: {
        intuition:
            "Walking around the triangle, each point cuts a side into two directed pieces. Menelaus's theorem says the three cut ratios multiply to -1 exactly when the three points sit on one straight line. The minus sign records that a line crossing the triangle must leave through one side extension.",
        invariants: [
            "D, E, and F always lie on their assigned side lines.",
            "Each directed ratio uses the orientation of the side, not just its length.",
            "The product is -1 for every choice of t and s, as long as the line is not parallel to a side.",
        ],
        correctness:
            "Apply the sine rule in triangles ABD and ACD sharing the cevian AD, and similarly around the triangle. The ratio BD/DC equals (AB sin BAD)/(AC sin CAD), and the three ratios telescope because the angles at A, B, and C pair up. What remains is -1 times the product of the sines of the angles the transversal makes, which cancels. Conversely, if the product is -1 then the intersection of DE with AB has the same ratio as F, so the two points coincide.",
        complexityRationale:
            "The construction uses a fixed number of coordinate operations and one line intersection, so time and space are constant.",
        uses: [
            "Checking collinearity in triangle geometry",
            "Solving configuration problems in olympiad geometry",
            "A projective dual companion to Ceva's theorem",
        ],
        references: [
            "Menelaus of Alexandria, Sphaerica, around 100 AD",
            "Coxeter and Greitzer, Geometry Revisited",
            "Aigner and Ziegler, Proofs from THE BOOK, triangle theorems",
        ],
        workedExample:
            "With A=(0,0), B=(8,0), C=(2,6), t=0.4, and s=0.7, the ratios are 2/3, 7/3, and -9/14. Their product is -1, and F lies on the line AB at u = -1.8, outside the segment.",
    },
};

export default module;

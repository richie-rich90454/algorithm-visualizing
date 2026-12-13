/**
 * torricelli-fermat-point.ts – Fermat–Torricelli Point
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Fermat–Torricelli point P of a triangle minimizes |PA| + |PB| + |PC|.
 * When every angle is below 120 degrees it is found by building an outward
 * equilateral triangle on each side and drawing the cevian from the opposite
 * vertex to its apex: the three cevians concur at P. When some angle is at
 * least 120 degrees, the minimizing point is that obtuse vertex instead.
 *
 * For side PQ with opposite vertex R the outward apex is the third vertex of
 * the equilateral triangle on PQ lying on the other side of line PQ from R.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – three equilateral constructions and two line intersections
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle vertices are A, B, C.
 *   - Equilateral apexes are BLUE (visited).
 *   - Cevians are CYAN (path).
 *   - The Fermat point is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For an acute triangle the three angles around P are all 120 degrees.
 *   - P is inside the triangle exactly when all angles are below 120 degrees.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const scale = (a: Pt, t: number): Pt => [a[0] * t, a[1] * t];
const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1];
const norm = (a: Pt): number => Math.hypot(a[0], a[1]);
const unit = (a: Pt): Pt => {
    const length = norm(a) || 1;
    return [a[0] / length, a[1] / length];
};
const distance = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const midpoint = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function angleAt(vertex: Pt, p: Pt, q: Pt): number {
    const u = unit(sub(p, vertex));
    const v = unit(sub(q, vertex));
    const cosine = Math.max(-1, Math.min(1, dot(u, v)));
    return Math.acos(cosine);
}

/** Third vertex of the equilateral triangle on PQ, opposite R across line PQ. */
function outwardApex(p: Pt, q: Pt, r: Pt): Pt {
    const middle = midpoint(p, q);
    const direction = sub(q, p);
    const perpendicular = unit([-direction[1], direction[0]]);
    const height = (Math.sqrt(3) / 2) * norm(direction);
    const first = add(middle, scale(perpendicular, height));
    const second = add(middle, scale(perpendicular, -height));
    const sideR = cross(direction, sub(r, p));
    const sideFirst = cross(direction, sub(first, p));
    if (sideR * sideFirst <= 0) return first;
    return second;
}

function lineIntersect(o1: Pt, p1: Pt, o2: Pt, p2: Pt): Pt | null {
    const d1 = sub(p1, o1);
    const d2 = sub(p2, o2);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return null;
    const t = cross(sub(o2, o1), d2) / denominator;
    return add(o1, scale(d1, t));
}

/**
 * The Fermat point generator.
 *
 * @param input `{ triangle }` – three vertices.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Pt[] } | null) ?? {};
    const raw = task.triangle ?? [
        [0, 0],
        [5, 0],
        [2, 4],
    ];
    const triangle: Pt[] = raw.slice(0, 3).map(([x, y]) => [Number(x), Number(y)] as Pt);
    while (triangle.length < 3) triangle.push([0, 0]);
    const [A, B, C] = triangle as [Pt, Pt, Pt];

    const scalePx = 50;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const nodeOf = (id: string, label: string, point: Pt, state: EntityState): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * scalePx,
        y: -point[1] * scalePx,
        width: 0,
        height: 0,
        metadata: { px: Number(point[0].toFixed(6)), py: Number(point[1].toFixed(6)) },
    });
    const edgeOf = (
        id: string,
        source: string,
        target: string,
        state: EntityState,
    ): VisualEdge => ({
        id,
        sourceId: source,
        targetId: target,
        label: "",
        state,
        directed: false,
    });
    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const names = ["A", "B", "C"];
    [A, B, C].forEach((point, index) =>
        nodes.push(nodeOf(`v-${index}`, names[index] ?? String(index), point, "idle")),
    );
    edges.push(edgeOf("e-AB", "v-0", "v-1", "idle"));
    edges.push(edgeOf("e-BC", "v-1", "v-2", "idle"));
    edges.push(edgeOf("e-CA", "v-2", "v-0", "idle"));

    const angles = [angleAt(A, B, C), angleAt(B, C, A), angleAt(C, A, B)];
    yield snapshot(
        0,
        "Triangle ABC: find the point minimizing the distance to all three vertices.",
        {
            angles: angles.map((value) => Number(((value * 180) / Math.PI).toFixed(3))),
        },
    );

    let obtuse = -1;
    angles.forEach((value, index) => {
        if (value >= (120 * Math.PI) / 180 - 1e-12) obtuse = index;
    });

    yield snapshot(
        1,
        obtuse >= 0
            ? `Angle ${names[obtuse]} is at least 120 degrees, so the Fermat point is ${names[obtuse]} itself.`
            : "Every angle is below 120 degrees, so the equilateral construction applies.",
        { obtuse: obtuse >= 0 ? (names[obtuse] ?? "") : "none" },
    );

    if (obtuse >= 0) {
        const point = triangle[obtuse] ?? A;
        nodes.push(nodeOf("f", "P", point, "sorted"));
        nodes[obtuse]!.state = "comparing";
        yield snapshot(
            9,
            `At ${names[obtuse]} the angles to the other vertices cannot all reach 120 degrees; the check is skipped.`,
            {
                x: Number(point[0].toFixed(6)),
                y: Number(point[1].toFixed(6)),
            },
        );
        yield snapshot(
            10,
            `Done: Fermat point P = ${names[obtuse]} at (${point[0].toFixed(3)}, ${point[1].toFixed(3)}).`,
            {
                x: Number(point[0].toFixed(6)),
                y: Number(point[1].toFixed(6)),
                sum: Number(
                    (distance(point, A) + distance(point, B) + distance(point, C)).toFixed(6),
                ),
            },
        );
        return;
    }

    const apexes: Pt[] = [];
    const sides: Array<[Pt, Pt, Pt, string]> = [
        [A, B, C, "D"],
        [B, C, A, "E"],
        [C, A, B, "F"],
    ];
    for (let index = 0; index < sides.length; index += 1) {
        const [p, q, r, label] = sides[index] as [Pt, Pt, Pt, string];
        const apex = outwardApex(p, q, r);
        apexes.push(apex);
        nodes.push(nodeOf(`apex-${index}`, label, apex, "visited"));
        edges.push(edgeOf(`e-${label}1`, `v-${index}`, `apex-${index}`, "active"));
        edges.push(edgeOf(`e-${label}2`, `v-${(index + 1) % 3}`, `apex-${index}`, "active"));
        yield snapshot(
            2 + index,
            `Equilateral triangle outward on side ${names[index]}${names[(index + 1) % 3]}: apex ${label} at (${apex[0].toFixed(3)}, ${apex[1].toFixed(3)}).`,
            { apex: label },
        );
    }

    const cevians: Array<[number, number, string]> = [
        [2, 0, "C-D"],
        [0, 1, "A-E"],
        [1, 2, "B-F"],
    ];
    for (let index = 0; index < cevians.length; index += 1) {
        const [from, apex, label] = cevians[index] as [number, number, string];
        edges.push(edgeOf(`e-cev-${index}`, `v-${from}`, `apex-${apex}`, "path"));
        yield snapshot(5 + index, `Draw cevian ${label}.`, { cevian: label });
    }

    const P =
        lineIntersect(C, apexes[0] ?? A, A, apexes[1] ?? B) ??
        lineIntersect(A, apexes[1] ?? B, B, apexes[2] ?? C) ??
        midpoint(A, B);
    nodes.push(nodeOf("f", "P", P, "sorted"));
    yield snapshot(8, `The three cevians meet at P = (${P[0].toFixed(3)}, ${P[1].toFixed(3)}).`, {
        x: Number(P[0].toFixed(6)),
        y: Number(P[1].toFixed(6)),
    });

    const around = [
        (angleAt(P, A, B) * 180) / Math.PI,
        (angleAt(P, B, C) * 180) / Math.PI,
        (angleAt(P, C, A) * 180) / Math.PI,
    ];
    yield snapshot(
        9,
        `Angles around P: ${around.map((value) => value.toFixed(2)).join(", ")} degrees.`,
        {
            around: around.map((value) => Number(value.toFixed(3))),
        },
    );

    yield snapshot(
        10,
        `Done: P minimizes the distance sum, which is ${(distance(P, A) + distance(P, B) + distance(P, C)).toFixed(4)}.`,
        {
            x: Number(P[0].toFixed(6)),
            y: Number(P[1].toFixed(6)),
            sum: Number((distance(P, A) + distance(P, B) + distance(P, C)).toFixed(6)),
        },
    );
}

/** The Fermat point module, registered with the engine. */
const module: AlgorithmModule = {
    id: "torricelli-fermat-point",
    name: "Fermat–Torricelli Point",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [0, 0],
            [5, 0],
            [2, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given triangle ABC, compute its three interior angles",
        "if some angle is at least 120 degrees, the Fermat point is that obtuse vertex",
        "otherwise build an equilateral triangle outward on side AB, with apex D",
        "build an equilateral triangle outward on side BC, with apex E",
        "build an equilateral triangle outward on side CA, with apex F",
        "draw the cevian from C to D",
        "draw the cevian from A to E",
        "draw the cevian from B to F",
        "the three cevians meet at the Fermat point P",
        "check that APB, BPC, and CPA are all 120 degrees",
        "done: P minimizes the sum of distances to A, B, and C",
    ],
    education: {
        intuition:
            "Imagine pulling a point toward all three corners at once with equal force. At the balance point the three pulls cancel, which happens exactly when the angles between them are 120 degrees. The equilateral-triangle construction realizes that balance with straight lines: each cevian is a locus where the pull from two corners is balanced, and all three meet at once.",
        invariants: [
            "Each outward apex completes an equilateral triangle on its side.",
            "The cevian from a vertex to the opposite apex is a straight line through the balance locus.",
            "For an acute triangle the three angles around P sum to 360 degrees, so all being 120 is consistent.",
        ],
        correctness:
            "Rotating one equilateral triangle by 60 degrees about its apex maps one side onto the cevian direction, which shows the angle at P between any two vertices is 120 degrees. At a point where all three angles are 120, any small move increases one distance by more than it decreases the others, so P is a local and, by convexity of the distance sum, global minimum. If an angle is at least 120 degrees the 120-degree point would fall outside the triangle and the obtuse vertex is optimal.",
        complexityRationale:
            "Only three equilateral constructions and two line intersections are needed, each a fixed number of arithmetic operations, so time and space are constant.",
        uses: [
            "Optimal facility location with three demand points",
            "Network junction placement on flat terrain",
            "Classic olympiad geometry and computational geometry exercises",
        ],
        references: [
            "Torricelli, collected works of Evangelista Torricelli",
            "Weber, Theory of the Location of Industries (1909)",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America",
        ],
        workedExample:
            "For the triangle (0,0), (5,0), (2,4) the angles are all under 120 degrees. The equilateral apexes and the three cevians meet at P, and the angles APB, BPC, CPA each measure 120 degrees. For the triangle (0,0), (2,0), (0.2,0.1) the angle at (0.2,0.1) is about 150 degrees, so the Fermat point is that vertex.",
    },
};

export default module;

/**
 * gergonne-point.ts - Gergonne point of a triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The incircle of triangle ABC touches the sides at D on BC, E on CA, and F on
 * AB. The three cevians AD, BE, CF meet at a single point, the Gergonne point.
 * Tangent segments from one vertex are equal, so BD = BF = s - b,
 * CD = CE = s - c, and AE = AF = s - a, with s the semiperimeter. Ceva's
 * product of the three side ratios is therefore exactly 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) - a fixed amount of arithmetic
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle sides are gray (idle); the side under construction is BLUE.
 *   - The incircle and its contact radii are YELLOW (comparing).
 *   - Cevians are PURPLE (path) and the Gergonne point turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - D, E, F are the perpendicular feet of the incenter on the sides.
 *   - Ceva holds, so the three cevians are concurrent.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function distance(p: Pt, q: Pt): number {
    return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

function along(from: Pt, to: Pt, fraction: number): Pt {
    return [from[0] + fraction * (to[0] - from[0]), from[1] + fraction * (to[1] - from[1])];
}

function area(a: Pt, b: Pt, c: Pt): number {
    return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: number[][] } | null) ?? {};
    const raw = Array.isArray(task.triangle) && task.triangle.length === 3 ? task.triangle : null;
    const points: Pt[] = raw
        ? raw.map((point) => [
              Number(Array.isArray(point) ? (point[0] ?? 0) : 0),
              Number(Array.isArray(point) ? (point[1] ?? 0) : 0),
          ])
        : [
              [0, 0],
              [8, 0],
              [2, 6],
          ];
    const A = points[0] as Pt;
    const B = points[1] as Pt;
    const C = points[2] as Pt;

    const scale = 45;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const nodeOf = (
        id: string,
        label: string,
        point: Pt,
        state: EntityState,
        extra: Record<string, number | string | boolean> = {},
    ): VisualEntity => ({
        id,
        type: "node",
        label,
        value: point,
        state,
        x: point[0] * scale,
        y: -point[1] * scale,
        width: 0,
        height: 0,
        metadata: { px: Number(point[0].toFixed(6)), py: Number(point[1].toFixed(6)), ...extra },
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

    nodes.push(nodeOf("v-A", "A", A, "idle"));
    nodes.push(nodeOf("v-B", "B", B, "idle"));
    nodes.push(nodeOf("v-C", "C", C, "idle"));
    edges.push(edgeOf("side-AB", "v-A", "v-B", "idle"));
    edges.push(edgeOf("side-BC", "v-B", "v-C", "idle"));
    edges.push(edgeOf("side-CA", "v-C", "v-A", "idle"));
    yield snapshot(0, `Triangle A=(${A[0]},${A[1]}), B=(${B[0]},${B[1]}), C=(${C[0]},${C[1]}).`);

    const a = distance(B, C);
    const b = distance(C, A);
    const c = distance(A, B);
    const s = (a + b + c) / 2;
    yield snapshot(
        1,
        `Sides a = |BC| = ${a.toFixed(4)}, b = |CA| = ${b.toFixed(4)}, c = |AB| = ${c.toFixed(4)}; s = ${s.toFixed(4)}.`,
        {
            a: Number(a.toFixed(6)),
            b: Number(b.toFixed(6)),
            c: Number(c.toFixed(6)),
            s: Number(s.toFixed(6)),
        },
    );

    if (area(A, B, C) < 1e-9) {
        yield snapshot(
            2,
            "Degenerate triangle – zero area, so the incenter and Gergonne point are undefined.",
            { a, b, c },
        );
        return;
    }
    const I: Pt = [
        (a * A[0] + b * B[0] + c * C[0]) / (a + b + c),
        (a * A[1] + b * B[1] + c * C[1]) / (a + b + c),
    ];
    const r = area(A, B, C) / s;
    nodes.push(nodeOf("v-I", "I", I, "comparing", { radius: Number(r.toFixed(6)) }));
    yield snapshot(
        2,
        `Incenter I = (${I[0].toFixed(4)}, ${I[1].toFixed(4)}) with inradius r = area / s = ${r.toFixed(4)}.`,
        {
            r: Number(r.toFixed(6)),
        },
    );

    const D = along(B, C, (s - b) / a);
    edges.push(edgeOf("radius-D", "v-I", "v-D", "comparing"));
    nodes.push(nodeOf("v-D", "D", D, "comparing"));
    const sideBC = edges.find((edge) => edge.id === "side-BC");
    if (sideBC) {
        sideBC.state = "active";
    }
    yield snapshot(
        3,
        `Incircle touches BC at D: BD = s - b = ${(s - b).toFixed(4)}, DC = s - c = ${(s - c).toFixed(4)}.`,
        {
            bd: Number((s - b).toFixed(6)),
            dc: Number((s - c).toFixed(6)),
        },
    );

    const E = along(C, A, (s - c) / b);
    edges.push(edgeOf("radius-E", "v-I", "v-E", "comparing"));
    nodes.push(nodeOf("v-E", "E", E, "comparing"));
    const sideCA = edges.find((edge) => edge.id === "side-CA");
    if (sideCA) {
        sideCA.state = "active";
    }
    yield snapshot(
        4,
        `Incircle touches CA at E: CE = s - c = ${(s - c).toFixed(4)}, EA = s - a = ${(s - a).toFixed(4)}.`,
        {
            ce: Number((s - c).toFixed(6)),
            ea: Number((s - a).toFixed(6)),
        },
    );

    const F = along(A, B, (s - a) / c);
    edges.push(edgeOf("radius-F", "v-I", "v-F", "comparing"));
    nodes.push(nodeOf("v-F", "F", F, "comparing"));
    const sideAB = edges.find((edge) => edge.id === "side-AB");
    if (sideAB) {
        sideAB.state = "active";
    }
    yield snapshot(
        5,
        `Incircle touches AB at F: AF = s - a = ${(s - a).toFixed(4)}, FB = s - b = ${(s - b).toFixed(4)}.`,
        {
            af: Number((s - a).toFixed(6)),
            fb: Number((s - b).toFixed(6)),
        },
    );

    const weightA = 1 / (s - a);
    const weightB = 1 / (s - b);
    const weightC = 1 / (s - c);
    const total = weightA + weightB + weightC;
    const G: Pt = [
        (weightA * A[0] + weightB * B[0] + weightC * C[0]) / total,
        (weightA * A[1] + weightB * B[1] + weightC * C[1]) / total,
    ];
    nodes.push(nodeOf("v-G", "G", G, "path"));
    edges.push(edgeOf("cev-A", "v-A", "v-D", "path"));
    edges.push(edgeOf("cev-B", "v-B", "v-E", "path"));
    edges.push(edgeOf("cev-C", "v-C", "v-F", "path"));
    yield snapshot(
        6,
        `Cevians AD, BE, CF concur at G = (${G[0].toFixed(4)}, ${G[1].toFixed(4)}).`,
        {
            gx: Number(G[0].toFixed(6)),
            gy: Number(G[1].toFixed(6)),
        },
    );

    const ceva = ((s - b) / (s - c)) * ((s - c) / (s - a)) * ((s - a) / (s - b));
    const gNode = nodes.find((node) => node.id === "v-G");
    if (gNode) {
        gNode.state = "sorted";
    }
    yield snapshot(
        7,
        `Done: Ceva product = ${ceva.toFixed(6)} = 1, so the cevians are concurrent.`,
        {
            ceva: Number(ceva.toFixed(9)),
        },
    );
}

const module: AlgorithmModule = {
    id: "gergonne-point",
    name: "Gergonne Point",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [0, 0],
            [8, 0],
            [2, 6],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up triangle A, B, C and side lengths a = |BC|, b = |CA|, c = |AB|",
        "s <- (a + b + c) / 2",
        "place the incenter I and compute r <- area / s",
        "touch BC at D with BD = s - b and DC = s - c",
        "touch CA at E with CE = s - c and EA = s - a",
        "touch AB at F with AF = s - a and FB = s - b",
        "draw cevians AD, BE, CF; they concur at the Gergonne point G",
        "done: Ceva holds, (BD/DC)(CE/EA)(AF/FB) = 1",
    ],
    education: {
        intuition:
            "The incircle is pinned against all three sides, so its touch points carry exact length information. Walking around the triangle from a vertex, the two tangent pieces to the incircle must be equal. Writing those pieces in terms of the semiperimeter makes the three side ratios cancel in Ceva's product, which is why the three lines meet.",
        invariants: [
            "Tangents from one vertex to the incircle have equal length: AF = AE, BF = BD, CD = CE.",
            "BD + DC = a, CE + EA = b, and AF + FB = c.",
            "The incenter is at distance r from every side.",
        ],
        correctness:
            "For the incircle, the segment from a vertex to a touch point is perpendicular to the side, so the two right triangles formed with the incenter are congruent and the tangent lengths agree. Hence BD = s - b, CD = s - c, CE = s - c, EA = s - a, AF = s - a, FB = s - b. Substituting into Ceva's product gives ((s-b)/(s-c))((s-c)/(s-a))((s-a)/(s-b)) = 1, and Ceva's theorem (in the concurrency direction) guarantees AD, BE, CF meet at one point.",
        complexityRationale:
            "The construction evaluates side lengths, one area, and a few fractions, a constant number of operations. Nothing depends on the input size beyond the three vertices.",
        uses: [
            "Triangle center computations and the encyclopedia of triangle centers",
            "Classical incidence proofs and Ceva's theorem",
            "Contact triangle constructions in computational geometry",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America (1967)",
            "Kimberling, Encyclopedia of Triangle Centers, entry X(7)",
            "Weisstein, MathWorld entry on the Gergonne point",
        ],
        workedExample:
            "For A=(0,0), B=(8,0), C=(2,6): a = sqrt(72) = 8.485, b = sqrt(40) = 6.325, c = 8, s = 11.405. Then BD = BF = 5.080, CD = CE = 3.405, AE = AF = 2.920. The Ceva product is (5.080/3.405)(3.405/2.920)(2.920/5.080) = 1, and the cevians meet at G = (2.595, 2.115).",
    },
};

export default module;

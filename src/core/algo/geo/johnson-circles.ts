/**
 * johnson-circles.ts - Johnson's Circles Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Three circles of the same radius r all pass through a common point H. Draw
 * them, and look at the three other pairwise intersections. Johnson's theorem
 * says those three points lie on a fourth circle, and that circle has the same
 * radius r.
 *
 * With H at the origin and centers C_1, C_2, C_3, the other intersection of
 * circles i and j is simply C_i + C_j - H, because both centers are distance r
 * from H. The fourth circle is centered at
 *
 *   S = C_1 + C_2 + C_3 - 2H
 *
 * and each of the three points is exactly r from S.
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
 *   - Each circle is a node whose size is the circle diameter.
 *   - H is a BLUE (active) node shared by all three circles.
 *   - The fourth circle and its three radius spokes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every circle passes through H.
 *   - The three intersection points form an orthocentric system with H.
 *   - The fourth circle is congruent to the first three.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseInput(input: unknown): { radius: number; angles: number[] } {
    const task = (input as { radius?: unknown; angles?: unknown } | null) ?? {};
    const radius = Math.min(Math.max(toNumber(task.radius) || 3, 1), 6);
    const rawAngles = Array.isArray(task.angles) ? task.angles : [];
    const angles = [0, 1, 2].map((index) => {
        const value = toNumber(rawAngles[index]);
        return index === 0 && rawAngles.length === 0 ? 0 : value;
    });
    if (rawAngles.length === 0) return { radius, angles: [0, 100, 230] };
    return { radius, angles };
}

/**
 * Johnson circles generator.
 *
 * @param input `{ radius?: number, angles?: number[] }` - angles in degrees.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { radius, angles } = parseInput(input);
    const scale = 42;
    const H: Pt = [0, 0];
    const centers: Pt[] = angles.map((degrees) => {
        const radians = (degrees * Math.PI) / 180;
        return [radius * Math.cos(radians), radius * Math.sin(radians)];
    });
    const [c0 = [0, 0], c1 = [0, 0], c2 = [0, 0]] = centers;
    const pairs: Array<{ id: string; label: string; point: Pt }> = [
        { id: "x-12", label: "A'", point: [c1[0] + c2[0] - H[0], c1[1] + c2[1] - H[1]] },
        { id: "x-20", label: "B'", point: [c2[0] + c0[0] - H[0], c2[1] + c0[1] - H[1]] },
        { id: "x-01", label: "C'", point: [c0[0] + c1[0] - H[0], c0[1] + c1[1] - H[1]] },
    ];
    const S: Pt = [
        c0[0] + c1[0] + c2[0] - 2 * H[0],
        c0[1] + c1[1] + c2[1] - 2 * H[1],
    ];

    const node = (id: string, label: string, point: Pt, state: VisualEntity["state"], size = 0): VisualEntity => ({
        id,
        type: "node",
        label,
        value: point,
        state,
        x: point[0] * scale,
        y: -point[1] * scale,
        width: size,
        height: size,
        metadata: {
            x: Number(point[0].toFixed(6)),
            y: Number(point[1].toFixed(6)),
        },
    });

    const circleSize = 2 * radius * scale;
    const entities: VisualEntity[] = [
        node("h", "H", H, "active"),
        ...centers.map((center, index) => node(`c-${index}`, `C${index + 1}`, center, "idle", circleSize)),
    ];
    const edges: VisualEdge[] = [];
    const intersectionNodes: VisualEntity[] = [];
    let SNode: VisualEntity | null = null;
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            ...entities.map((entry) => ({ ...entry })),
            ...intersectionNodes.map((entry) => ({ ...entry })),
            ...(SNode ? [{ ...SNode }] : []),
        ],
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(0, "Given a common point H and three circles of radius r through H.", {
        radius,
        hx: H[0],
        hy: H[1],
    });
    yield snapshot(
        1,
        `Place centers C1, C2, C3 at distance r = ${radius} from H.`,
        {
            c1x: Number(c0[0].toFixed(6)),
            c1y: Number(c0[1].toFixed(6)),
            c2x: Number(c1[0].toFixed(6)),
            c2y: Number(c1[1].toFixed(6)),
            c3x: Number(c2[0].toFixed(6)),
            c3y: Number(c2[1].toFixed(6)),
        },
    );

    for (const pair of pairs) {
        intersectionNodes.push(node(pair.id, pair.label, pair.point, "comparing"));
        yield snapshot(
            2,
            `The other intersection of two of the circles is ${pair.label} = (${pair.point[0].toFixed(4)}, ${pair.point[1].toFixed(4)}).`,
            {
                id: pair.id,
                x: Number(pair.point[0].toFixed(6)),
                y: Number(pair.point[1].toFixed(6)),
            },
        );
    }

    yield snapshot(
        3,
        "Name the three intersections A', B', C'.",
        {
            a: [Number((pairs[0]?.point[0] ?? 0).toFixed(6)), Number((pairs[0]?.point[1] ?? 0).toFixed(6))],
            b: [Number((pairs[1]?.point[0] ?? 0).toFixed(6)), Number((pairs[1]?.point[1] ?? 0).toFixed(6))],
            c: [Number((pairs[2]?.point[0] ?? 0).toFixed(6)), Number((pairs[2]?.point[1] ?? 0).toFixed(6))],
        },
    );

    SNode = node("s", "S", S, "pivot");
    yield snapshot(
        4,
        `Let S = C1 + C2 + C3 - 2H = (${S[0].toFixed(4)}, ${S[1].toFixed(4)}).`,
        { sx: Number(S[0].toFixed(6)), sy: Number(S[1].toFixed(6)) },
    );

    SNode = node("s", "S", S, "sorted", circleSize);
    for (const pair of pairs) {
        edges.push({
            id: `spoke-${pair.id}`,
            sourceId: "s",
            targetId: pair.id,
            label: "",
            state: "sorted",
            directed: false,
        });
    }
    yield snapshot(
        5,
        `Each of A', B', C' is at distance r = ${radius} from S, so they lie on a fourth circle of the same radius.`,
        { radius },
    );

    entities.forEach((entry) => {
        entry.state = "sorted";
    });
    intersectionNodes.forEach((entry) => {
        entry.state = "sorted";
    });
    yield snapshot(6, "Done: four congruent circles, the last one through the three pairwise intersections.", {
        radius,
        sx: Number(S[0].toFixed(6)),
        sy: Number(S[1].toFixed(6)),
    });
}

/** Johnson circles module, registered with the engine. */
const module: AlgorithmModule = {
    id: "johnson-circles",
    name: "Johnson Circles Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { radius: 3, angles: [0, 100, 230] },
    visualType: "point",
    run,
    pseudocode: [
        "given a common point H and three circles of radius r through H",
        "place centers C_1, C_2, C_3 at distance r from H",
        "the other intersection of circles i and j is C_i + C_j - H",
        "compute A' = C_2 + C_3 - H, B' = C_3 + C_1 - H, C' = C_1 + C_2 - H",
        "let S = C_1 + C_2 + C_3 - 2H",
        "each of A', B', C' is at distance r from S",
        "done: the three points lie on a fourth circle of the same radius",
    ],
    education: {
        intuition:
            "Three equal circles through one point are tightly constrained: their centers sit on a circle of radius r around that point. Moving from one pairwise intersection to the next is just adding center vectors, and the sum of all three centers lands exactly r away from each intersection. The fourth circle appears without any search.",
        invariants: [
            "Every one of the first three circles passes through H.",
            "The three centers lie on a circle of radius r around H.",
            "The fourth center S is the reflection of H across the circumcenter of the triangle A'B'C'.",
        ],
        correctness:
            "For equal-radius circles centered at C_i and C_j, the two intersection points are symmetric about the midpoint of the centers. If H is one of them, the other is C_i + C_j - H, since that point is distance |C_j| = r from C_i and |C_i| = r from C_j. Now let S = C_1 + C_2 + C_3 - 2H. The distance from S to A' = C_2 + C_3 - H is |C_1 - H| = r, and the same holds for B' and C' by symmetry. Hence all three lie on the circle centered at S with radius r.",
        complexityRationale:
            "The construction evaluates a fixed number of vector additions and one square root per center, so it runs in constant time and stores a constant amount of data.",
        uses: [
            "Classical triangle geometry and orthocentric systems",
            "Teaching the algebra of equal-radius circle intersections",
            "Circle-packing and linkage configurations with shared points",
        ],
        references: [
            "Johnson, Advanced Euclidean Geometry, Section 165 (1929)",
            "Coxeter and Greitzer, Geometry Revisited, Section 1.4 (1967)",
            "Weisstein, MathWorld entry on Johnson Circles",
        ],
        workedExample:
            "Take r = 1, H = (0,0), and centers at angles 0, 90, and 225 degrees: C1 = (1,0), C2 = (0,1), C3 = (-0.7071,-0.7071). Then A' = C2 + C3 = (-0.7071,0.2929), B' = C3 + C1 = (0.2929,-0.7071), and C' = C1 + C2 = (1,1). Here S = (0.2929,0.2929), and each point is exactly 1 from S.",
    },
};

export default module;

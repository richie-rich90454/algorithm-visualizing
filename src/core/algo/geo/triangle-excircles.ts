/**
 * triangle-excircles.ts - The Three Excircles of a Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every triangle has four circles tangent to its three side lines: the
 * incircle plus one excircle opposite each vertex. The excircle opposite A
 * touches the side BC directly and the extensions of AB and AC. Its center
 * I_a is the meeting point of the internal bisector at A and the external
 * bisectors at B and C, and its radius is
 *
 *   r_a = K / (s - a)
 *
 * where K is the area and s = (a + b + c)/2 is the semiperimeter. Using
 * barycentric weights, the center is
 *
 *   I_a = (-a*A + b*B + c*C) / (-a + b + c).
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
 *   - The triangle vertices are nodes joined by the three sides.
 *   - Each excenter is a node whose size is the excircle diameter.
 *   - The three tangency feet are joined to the excenter by radius spokes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each excenter is equidistant from all three side lines.
 *   - The three excenters and the incenter form an orthocentric system.
 *   - r_a = K / (s - a) is symmetric under relabeling.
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

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parsePoint(value: unknown, fallback: Pt): Pt {
    if (!Array.isArray(value) || value.length < 2) return fallback;
    return [toNumber(value[0]), toNumber(value[1])];
}

function parseTriangle(input: unknown): [Pt, Pt, Pt] {
    const task = (input as { vertices?: unknown } | null) ?? {};
    const raw = Array.isArray(task.vertices) ? task.vertices : [];
    return [
        parsePoint(raw[0], [0, 0]),
        parsePoint(raw[1], [5, 0]),
        parsePoint(raw[2], [2, 4]),
    ];
}

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function length(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function footOfPerpendicular(p: Pt, a: Pt, b: Pt): Pt {
    const d = sub(b, a);
    const len2 = d[0] * d[0] + d[1] * d[1];
    if (len2 < 1e-12) return a;
    const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / len2;
    return [a[0] + t * d[0], a[1] + t * d[1]];
}

/**
 * Excircle generator.
 *
 * @param input `{ vertices: [[x, y], [x, y], [x, y]] }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const [A, B, C] = parseTriangle(input);
    const scale = 32;
    const a = length(B, C);
    const b = length(C, A);
    const c = length(A, B);
    const s = (a + b + c) / 2;
    const K = Math.abs(cross(sub(B, A), sub(C, A))) / 2;
    const centroid: Pt = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];

    const vertices: VisualEntity[] = [A, B, C].map((point, index) => ({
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

    const sideEdges = (states: EntityState[], labels: string[]): VisualEdge[] =>
        [0, 1, 2].map((index) => ({
            id: `side-${index}`,
            sourceId: `v-${index}`,
            targetId: `v-${(index + 1) % 3}`,
            label: labels[index] ?? "",
            state: states[index] ?? "idle",
            directed: false,
        }));

    const extraNodes: VisualEntity[] = [];
    const extraEdges: VisualEdge[] = [];
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        sideStates: EntityState[] = ["idle", "idle", "idle"],
        labels: string[] = ["", "", ""],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...vertices.map((node) => ({ ...node })), ...extraNodes.map((node) => ({ ...node }))],
        edges: [...sideEdges(sideStates, labels), ...extraEdges.map((edge) => ({ ...edge }))],
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(0, "Given triangle A, B, C.", {
        ax: A[0],
        ay: A[1],
        bx: B[0],
        by: B[1],
        cx: C[0],
        cy: C[1],
    });
    yield snapshot(
        1,
        `Side lengths: a = |BC| = ${a.toFixed(4)}, b = |CA| = ${b.toFixed(4)}, c = |AB| = ${c.toFixed(4)}.`,
        { a: Number(a.toFixed(6)), b: Number(b.toFixed(6)), c: Number(c.toFixed(6)) },
        ["comparing", "comparing", "comparing"],
        [a.toFixed(2), b.toFixed(2), c.toFixed(2)],
    );
    yield snapshot(2, `Semiperimeter s = (a + b + c) / 2 = ${s.toFixed(4)}.`, {
        s: Number(s.toFixed(6)),
    });
    yield snapshot(3, `Area K = |(B - A) x (C - A)| / 2 = ${K.toFixed(4)}.`, {
        area: Number(K.toFixed(6)),
    });

    const excenters: Pt[] = [];
    const exradii: number[] = [];
    for (let index = 0; index < 3; index += 1) {
        const opposite = [a, b, c][index] ?? 0;
        const left = [b, c, a][index] ?? 0;
        const right = [c, a, b][index] ?? 0;
        const denominator = -opposite + left + right;
        const vertex = [A, B, C][index] ?? centroid;
        const other1 = [B, C, A][index] ?? centroid;
        const other2 = [C, A, B][index] ?? centroid;
        const center: Pt =
            Math.abs(denominator) > 1e-9
                ? [
                      (-opposite * vertex[0] + left * other1[0] + right * other2[0]) / denominator,
                      (-opposite * vertex[1] + left * other1[1] + right * other2[1]) / denominator,
                  ]
                : centroid;
        const sp = s - opposite;
        const radius = sp > 1e-9 ? K / sp : 0;
        excenters.push(center);
        exradii.push(radius);

        const label = `I${String.fromCharCode(97 + index)}`;
        extraNodes.push({
            id: `ex-${index}`,
            type: "node",
            label,
            value: center,
            state: "active",
            x: center[0] * scale,
            y: -center[1] * scale,
            width: 2 * radius * scale,
            height: 2 * radius * scale,
            metadata: {
                x: Number(center[0].toFixed(6)),
                y: Number(center[1].toFixed(6)),
                radius: Number(radius.toFixed(6)),
            },
        });

        const sides: Array<[Pt, Pt, string]> = [
            [B, C, "BC"],
            [C, A, "CA"],
            [A, B, "AB"],
        ];
        for (const [p, q, name] of sides) {
            const foot = footOfPerpendicular(center, p, q);
            const id = `foot-${index}-${name}`;
            extraNodes.push({
                id,
                type: "node",
                label: "",
                value: foot,
                state: "visited",
                x: foot[0] * scale,
                y: -foot[1] * scale,
                width: 0,
                height: 0,
                metadata: { x: Number(foot[0].toFixed(6)), y: Number(foot[1].toFixed(6)) },
            });
            extraEdges.push({
                id: `radius-${index}-${name}`,
                sourceId: `ex-${index}`,
                targetId: id,
                label: "",
                state: "comparing",
                directed: false,
            });
        }

        yield snapshot(
            4,
            `Excenter ${label} = (${center[0].toFixed(4)}, ${center[1].toFixed(4)}) with exradius r${String.fromCharCode(97 + index)} = K / (s - ${String.fromCharCode(97 + index)}) = ${radius.toFixed(4)}.`,
            {
                index,
                ex: Number(center[0].toFixed(6)),
                ey: Number(center[1].toFixed(6)),
                exradius: Number(radius.toFixed(6)),
            },
            ["idle", "idle", "idle"],
            [a.toFixed(2), b.toFixed(2), c.toFixed(2)],
        );
    }

    yield snapshot(
        5,
        "Each excircle touches one side and the extensions of the other two; every center is equidistant from all three side lines.",
        {
            r1: Number((exradii[0] ?? 0).toFixed(6)),
            r2: Number((exradii[1] ?? 0).toFixed(6)),
            r3: Number((exradii[2] ?? 0).toFixed(6)),
        },
        ["sorted", "sorted", "sorted"],
        [a.toFixed(2), b.toFixed(2), c.toFixed(2)],
    );

    extraNodes.forEach((node) => {
        node.state = "sorted";
    });
    extraEdges.forEach((edge) => {
        edge.state = "sorted";
    });

    yield snapshot(
        6,
        `Done: three excircles with radii ${exradii.map((r) => r.toFixed(3)).join(", ")}.`,
        { done: true },
        ["sorted", "sorted", "sorted"],
    );
}

/** The triangle excircles module, registered with the engine. */
const module: AlgorithmModule = {
    id: "triangle-excircles",
    name: "Triangle Excircles",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { vertices: [[0, 0], [5, 0], [2, 4]] },
    visualType: "point",
    run,
    pseudocode: [
        "given triangle vertices A, B, C",
        "a <- |BC|, b <- |CA|, c <- |AB|",
        "s <- (a + b + c) / 2",
        "area K <- |(B - A) x (C - A)| / 2",
        "excenter I_a <- (-a*A + b*B + c*C) / (-a + b + c); exradius r_a <- K / (s - a)",
        "repeat for I_b and I_c; each excircle is tangent to one side and the extensions of the other two",
        "done: three excircles around the triangle",
    ],
    education: {
        intuition:
            "A triangle has four natural circles tangent to its side lines: one tucked inside and one sitting beyond each vertex. The outer ones are the excircles. Their centers are where one internal angle bisector meets two external ones, which is why they are still equidistant from all three lines even though they lie outside the triangle.",
        invariants: [
            "Each excenter is at the same distance from all three side lines.",
            "The tangency point on the opposite side lies between that side's endpoints, while the other two feet lie on extensions.",
            "r_a * (s - a) equals the area K for every vertex.",
        ],
        correctness:
            "The excenter I_a is the intersection of the bisectors, so its perpendicular distance to each side line is a single value r_a. The triangle is the union of three smaller triangles with bases the sides and heights r_a, except that signs alternate, and the signed-area identity reduces to K = r_a (s - a). Solving gives r_a = K/(s - a). The barycentric formula is the same statement written in coordinates: the weights (-a, b, c) sum to 2(s - a) and place I_a at the correct bisector intersection.",
        complexityRationale:
            "The construction uses a fixed number of square roots, cross products, and divisions, independent of any input size, so both time and space are constant.",
        uses: [
            "Triangle geometry and the study of the four tangent circles",
            "Computing the excentral triangle and its orthocentric relations",
            "Robotics and offset curves that need tangent circles to line segments",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Chapter 1 (1967)",
            "Johnson, Advanced Euclidean Geometry, Section 109 (1929)",
            "Kimberling, 'Encyclopedia of Triangle Centers'",
        ],
        workedExample:
            "For A = (0,0), B = (5,0), C = (2,4): a = 5, b = sqrt(20) = 4.4721, c = 5, s = 7.2361 and K = 10. Opposite A, s - a = 2.2361, so r_a = 4.4721 and I_a = (7.2361, 4.4721). The other two exradii are K/(s - b) = 3.6180 and K/(s - c) = 4.4721.",
    },
};

export default module;

/**
 * nine-point-circle-euler-line.ts – Nine-point circle and the Euler line.
 *
 * For any triangle the three side midpoints, the three altitude feet, and the
 * three midpoints from each vertex to the orthocenter all lie on one circle.
 * Its center N is the midpoint of the circumcenter O and the orthocenter H,
 * and its radius is half the circumradius. O, the centroid G, and H are
 * collinear on the Euler line.
 *
 * Complexity: time O(1), space O(1).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 38;

const DEFAULT_TRIANGLE: Pt[] = [
    [0, 0],
    [6, 0],
    [2, 5],
];

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

function circumcenter(a: Pt, b: Pt, c: Pt): Pt | null {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-9) return null;
    const aa = a[0] * a[0] + a[1] * a[1];
    const bb = b[0] * b[0] + b[1] * b[1];
    const cc = c[0] * c[0] + c[1] * c[1];
    return [
        (aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d,
        (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d,
    ];
}

function foot(p: Pt, a: Pt, b: Pt): Pt {
    const d = sub(b, a);
    const len2 = d[0] * d[0] + d[1] * d[1];
    if (len2 < 1e-12) return [...a] as Pt;
    const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / len2;
    return [a[0] + t * d[0], a[1] + t * d[1]];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Pt[] } | null) ?? {};
    const triangle =
        Array.isArray(task.triangle) && task.triangle.length === 3
            ? task.triangle
            : DEFAULT_TRIANGLE;
    const [a, b, c] = triangle as [Pt, Pt, Pt];
    const o = circumcenter(a, b, c);

    let step = 0;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    const node = (id: string, p: Pt, label: string, state: EntityState): VisualEntity => ({
        id,
        type: "node",
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * SCALE,
        y: -p[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    });

    const frame = (
        line: number,
        description: string,
        meta: Record<string, unknown> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: meta as Record<string, never>,
    });

    nodes.push(
        node("v0", a, "A", "active"),
        node("v1", b, "B", "active"),
        node("v2", c, "C", "active"),
    );
    for (let i = 0; i < 3; i += 1) {
        edges.push({
            id: `side-${i}`,
            sourceId: `v${i}`,
            targetId: `v${(i + 1) % 3}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }

    yield frame(0, "Read the three vertices of the triangle.");
    step += 1;

    if (!o) {
        nodes.forEach((n) => {
            n.state = "error";
        });
        yield frame(1, "The three vertices are collinear – there is no nine-point circle.", {
            degenerate: true,
        });
        return;
    }

    const mids: Pt[] = [mid(b, c), mid(c, a), mid(a, b)];
    mids.forEach((p, i) => nodes.push(node(`m-${i}`, p, "M", "highlight")));
    yield frame(1, "Mark the midpoints of the three sides.", { midpoints: mids.flat() });
    step += 1;

    const feet: Pt[] = [foot(a, b, c), foot(b, c, a), foot(c, a, b)];
    feet.forEach((p, i) => {
        nodes.push(node(`f-${i}`, p, "F", "comparing"));
        edges.push({
            id: `altitude-${i}`,
            sourceId: `v${i}`,
            targetId: `f-${i}`,
            label: "",
            state: "comparing",
            directed: false,
        });
    });
    yield frame(2, "Drop the altitudes and mark their feet.", { feet: feet.flat() });
    step += 1;

    nodes.push(node("O", o, "O", "pivot"));
    yield frame(3, "Two perpendicular bisectors meet at the circumcenter O.", { O: [o[0], o[1]] });
    step += 1;

    const h: Pt = [a[0] + b[0] + c[0] - 2 * o[0], a[1] + b[1] + c[1] - 2 * o[1]];
    nodes.push(node("H", h, "H", "pivot"));
    yield frame(4, "The altitudes meet at the orthocenter H.", { H: [h[0], h[1]] });
    step += 1;

    const n: Pt = mid(o, h);
    const g: Pt = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
    nodes.push(node("N", n, "N", "active"));
    yield frame(5, "The nine-point center N is the midpoint of O and H.", { N: [n[0], n[1]] });
    step += 1;

    const r9 = dist(o, a) / 2;
    const ring: Pt[] = [];
    for (let k = 0; k < 36; k += 1) {
        const th = (2 * Math.PI * k) / 36;
        ring.push([n[0] + r9 * Math.cos(th), n[1] + r9 * Math.sin(th)]);
    }
    ring.forEach((p, k) => nodes.push(node(`ring-${k}`, p, "", "idle")));
    for (let k = 0; k < ring.length; k += 1) {
        edges.push({
            id: `ring-e-${k}`,
            sourceId: `ring-${k}`,
            targetId: `ring-${(k + 1) % ring.length}`,
            label: "",
            state: "path",
            directed: false,
        });
    }
    yield frame(6, "The nine-point circle has radius half the circumradius.", {
        radius: r9,
        circumradius: 2 * r9,
    });
    step += 1;

    nodes.push(node("G", g, "G", "active"));
    edges.push({
        id: "euler",
        sourceId: "O",
        targetId: "H",
        label: "Euler",
        state: "highlight",
        directed: false,
    });
    yield frame(7, "O, G, and H are collinear on the Euler line.", {
        O: [o[0], o[1]],
        G: [g[0], g[1]],
        H: [h[0], h[1]],
    });
    step += 1;

    const nine: Pt[] = [...mids, ...feet, mid(a, h), mid(b, h), mid(c, h)];
    const ninePoints = nine.flat();
    yield frame(8, "Done: all nine points lie on the circle centered at N.", {
        O: [o[0], o[1]],
        H: [h[0], h[1]],
        N: [n[0], n[1]],
        G: [g[0], g[1]],
        radius: r9,
        ninePoints,
    });
}

const module: AlgorithmModule = {
    id: "nine-point-circle-euler-line",
    name: "Nine-Point Circle and Euler Line",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: DEFAULT_TRIANGLE },
    visualType: "point",
    run,
    pseudocode: [
        "start: read the three vertices of the triangle",
        "compute the midpoints of the three sides",
        "drop the three altitudes and mark their feet",
        "intersect two perpendicular bisectors at the circumcenter O",
        "the altitudes meet at the orthocenter H",
        "the nine-point center N is the midpoint of O and H",
        "the nine-point circle has radius half the circumradius",
        "O, G, and H are collinear on the Euler line",
        "done: draw the nine-point circle through all nine points",
    ],
    education: {
        intuition:
            "Three different families of points – side midpoints, altitude feet, and midpoints from each vertex to the orthocenter – mysteriously share one circle. The reason is a homothety: shrinking the triangle by half about the orthocenter maps the circumcircle onto the nine-point circle, which is why its center is halfway between O and H and its radius is half as large.",
        invariants: [
            "N is the midpoint of O and H.",
            "The nine-point radius is exactly half the circumradius.",
            "The centroid G divides the segment O-H in ratio 1 to 2.",
        ],
        correctness:
            "A homothety with center H and ratio 1/2 sends each vertex to the midpoint of the segment from it to H, the orthocenter of the image is H, and the circumcircle of the original maps to a circle through the three side midpoints. Altitude feet lie on it because the angle from a foot to a diameter is right. Hence one circle carries all nine points, its center is the image of O under the homothety, and its radius is half of R.",
        complexityRationale:
            "Every quantity is a fixed-size combination of arithmetic on three points, so time and space are constant.",
        uses: [
            "Teaching classical triangle geometry",
            "Deriving the Feuerbach tangency with the incircle",
            "Stable reference constructions in CAD sketches",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Chapter 1",
            "Weisstein, Nine-Point Circle, MathWorld",
        ],
        workedExample:
            "For the triangle (0,0), (6,0), (2,5): O = (3, 1.7), H = (2, 1.6), so N = (2.5, 1.65) and r9 = R/2 ≈ 1.724. The nine points listed all sit at distance r9 from N.",
    },
};

export default module;

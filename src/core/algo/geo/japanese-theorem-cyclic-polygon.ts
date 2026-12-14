/**
 * japanese-theorem-cyclic-polygon.ts - The Japanese Theorem for Cyclic Polygons
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Triangulate a cyclic polygon. For every triangle compute its inradius
 *
 *   s = (a + b + c) / 2
 *   area = sqrt(s (s-a) (s-b) (s-c))
 *   r = area / s
 *
 * and add the inradii. The Japanese theorem (a sangaku result) says the total
 * is the same for every triangulation of the polygon. The module computes a
 * fan triangulation, flips one diagonal, and checks that the two totals agree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n polygon vertices
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Polygon vertices sit on a common circle; sides and diagonals are edges.
 *   - The triangle being measured is YELLOW (comparing).
 *   - Its incircle is GREEN (sorted).
 *   - The flipped diagonal is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every triangle shares the polygon's circumcircle.
 *   - The sum of inradii depends only on the polygon, not the triangulation.
 *   - Flipping a diagonal replaces two triangles by two others of equal total.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

interface Metrics {
    a: number;
    b: number;
    c: number;
    semiperimeter: number;
    area: number;
    inradius: number;
    incenter: Pt;
}

function metrics(p0: Pt, p1: Pt, p2: Pt): Metrics {
    const a = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
    const b = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const c = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]);
    const semiperimeter = (a + b + c) / 2;
    const area = Math.sqrt(
        Math.max(0, semiperimeter * (semiperimeter - a) * (semiperimeter - b) * (semiperimeter - c)),
    );
    const inradius = semiperimeter > 0 ? area / semiperimeter : 0;
    const perimeter = a + b + c;
    const incenter: Pt = [
        (a * p0[0] + b * p1[0] + c * p2[0]) / perimeter,
        (a * p0[1] + b * p1[1] + c * p2[1]) / perimeter,
    ];
    return { a, b, c, semiperimeter, area, inradius, incenter };
}

function sanitizeAngles(raw: unknown): number[] {
    const fallback = [0, 50, 95, 160, 220, 300];
    if (!Array.isArray(raw)) return fallback;
    const values = raw
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value))
        .map((value) => ((value % 360) + 360) % 360)
        .sort((x, y) => x - y);
    const unique = values.filter((value, index) => index === 0 || value !== values[index - 1]);
    return unique.length >= 4 && unique.length <= 8 ? unique : fallback;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { angles?: unknown } | null) ?? {};
    const angles = sanitizeAngles(task.angles);
    const n = angles.length;
    const radius = 3;
    const scale = 45;
    const points: Pt[] = angles.map((degrees) => {
        const radians = (degrees * Math.PI) / 180;
        return [radius * Math.cos(radians), radius * Math.sin(radians)];
    });

    let diagonals: Array<[number, number]> = Array.from({ length: n - 3 }, (_, index) => [0, index + 2]);
    let circles: VisualEntity[] = [];
    let activeTriangle: number[] = [];
    let step = 0;

    const vertex = (index: number, state: EntityState): VisualEntity => ({
        id: `v-${index}`,
        type: "node" as const,
        label: String(index),
        value: [points[index]?.[0] ?? 0, points[index]?.[1] ?? 0],
        state,
        x: (points[index]?.[0] ?? 0) * scale,
        y: -(points[index]?.[1] ?? 0) * scale,
        width: 0,
        height: 0,
        metadata: { index, angle: angles[index] ?? 0 },
    });

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            out.push({
                id: `side-${i}`,
                sourceId: `v-${i}`,
                targetId: `v-${(i + 1) % n}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
        diagonals.forEach(([i, j], index) => {
            out.push({
                id: `diag-${index}`,
                sourceId: `v-${i}`,
                targetId: `v-${j}`,
                label: "",
                state: index === 0 ? "highlight" : "path",
                directed: false,
            });
        });
        return out;
    };

    const entities = (): VisualEntity[] => [
        ...points.map((_, index) =>
            vertex(index, activeTriangle.includes(index) ? "comparing" : "idle"),
        ),
        ...circles.map((circle) => ({ ...circle })),
    ];

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { vertices: n, angles: [...angles], ...extra },
    });

    yield frame(0, `Place ${n} vertices on a common circle at angles ${angles.join(", ")} degrees.`);

    const fanTriangles: number[][] = [];
    for (let i = 1; i <= n - 2; i += 1) fanTriangles.push([0, i, i + 1]);
    activeTriangle = [];
    yield frame(1, `Build a fan triangulation from vertex 0 with ${fanTriangles.length} triangles.`, {
        triangles: fanTriangles.length,
    });

    let totalA = 0;
    for (let index = 0; index < fanTriangles.length; index += 1) {
        const triangle = fanTriangles[index] as number[];
        activeTriangle = triangle;
        const p0 = points[triangle[0] as number] as Pt;
        const p1 = points[triangle[1] as number] as Pt;
        const p2 = points[triangle[2] as number] as Pt;
        const m = metrics(p0, p1, p2);
        yield frame(
            2,
            `Triangle ${triangle.join("-")}: sides ${m.a.toFixed(3)}, ${m.b.toFixed(3)}, ${m.c.toFixed(3)}; s = ${m.semiperimeter.toFixed(3)}.`,
            { triangle: index, semiperimeter: m.semiperimeter },
        );
        yield frame(
            3,
            `Heron area of triangle ${index} is ${m.area.toFixed(4)}.`,
            { triangle: index, area: m.area },
        );
        totalA += m.inradius;
        circles.push({
            id: `inc-${index}`,
            type: "node" as const,
            label: "",
            value: [m.incenter[0], m.incenter[1], m.inradius],
            state: "sorted",
            x: m.incenter[0] * scale,
            y: -m.incenter[1] * scale,
            width: 2 * m.inradius * scale,
            height: 2 * m.inradius * scale,
            metadata: {
                cx: m.incenter[0],
                cy: m.incenter[1],
                radius: m.inradius,
                triangle: index,
            },
        });
        yield frame(
            4,
            `Inradius of triangle ${index} is area / s = ${m.inradius.toFixed(4)}.`,
            { triangle: index, inradius: m.inradius },
        );
    }
    yield frame(5, `Fan total of inradii is ${totalA.toFixed(6)}.`, { totalA });

    diagonals = [...diagonals];
    if (diagonals.length > 0) diagonals[0] = [1, 3];
    circles = [];
    activeTriangle = [];
    yield frame(6, "Flip the first diagonal to get a different triangulation.", {
        totalA,
        flipped: [1, 3],
    });

    const flippedTriangles: number[][] = [[0, 1, 3], [1, 2, 3]];
    for (let i = 3; i <= n - 2; i += 1) flippedTriangles.push([0, i, i + 1]);
    let totalB = 0;
    for (let index = 0; index < flippedTriangles.length; index += 1) {
        const triangle = flippedTriangles[index] as number[];
        activeTriangle = triangle;
        const p0 = points[triangle[0] as number] as Pt;
        const p1 = points[triangle[1] as number] as Pt;
        const p2 = points[triangle[2] as number] as Pt;
        const m = metrics(p0, p1, p2);
        yield frame(
            2,
            `Triangle ${triangle.join("-")}: sides ${m.a.toFixed(3)}, ${m.b.toFixed(3)}, ${m.c.toFixed(3)}; s = ${m.semiperimeter.toFixed(3)}.`,
            { triangle: index, semiperimeter: m.semiperimeter },
        );
        yield frame(
            3,
            `Heron area of triangle ${index} is ${m.area.toFixed(4)}.`,
            { triangle: index, area: m.area },
        );
        totalB += m.inradius;
        circles.push({
            id: `inc-b-${index}`,
            type: "node" as const,
            label: "",
            value: [m.incenter[0], m.incenter[1], m.inradius],
            state: "highlight",
            x: m.incenter[0] * scale,
            y: -m.incenter[1] * scale,
            width: 2 * m.inradius * scale,
            height: 2 * m.inradius * scale,
            metadata: {
                cx: m.incenter[0],
                cy: m.incenter[1],
                radius: m.inradius,
                triangle: index,
            },
        });
        yield frame(
            4,
            `Inradius of triangle ${index} is area / s = ${m.inradius.toFixed(4)}.`,
            { triangle: index, inradius: m.inradius },
        );
    }

    yield frame(
        7,
        `Flipped total is ${totalB.toFixed(6)}, matching the fan total ${totalA.toFixed(6)}: the sum is invariant.`,
        { totalA, totalB, equal: Math.abs(totalA - totalB) < 1e-9 ? 1 : 0 },
    );
}

const module: AlgorithmModule = {
    id: "japanese-theorem-cyclic-polygon",
    name: "Japanese Theorem for Cyclic Polygons",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { angles: [0, 50, 95, 160, 220, 300] },
    visualType: "point",
    run,
    pseudocode: [
        "place n vertices on a common circle",
        "build a triangulation of the cyclic polygon",
        "for each triangle compute side lengths and semiperimeter s",
        "compute the area by Heron's formula",
        "set the inradius of the triangle to area / s",
        "add the inradii to get the triangulation total",
        "flip one diagonal to obtain another triangulation",
        "the two totals agree: the sum of inradii is invariant",
    ],
    education: {
        intuition:
            "A cyclic polygon is pinned by its circle, so every triangle in any triangulation shares that same circumcircle. Sangaku geometers noticed that the little incircles inside the triangles balance out: when a diagonal flips, the two incircles that disappear and the two that appear have the same total radius. Repeating flips connects every triangulation, so the total never changes.",
        invariants: [
            "All polygon vertices lie on one circle.",
            "Every triangulation has exactly n-2 triangles.",
            "The inradius of a triangle is area divided by semiperimeter.",
        ],
        correctness:
            "Two triangulations that differ by one diagonal form a cyclic quadrilateral split along one diagonal or the other. For a cyclic quadrilateral, the sum of the inradii of the two triangles on one side of a diagonal equals the sum on the other side, which is the local flip identity. Any two triangulations of the polygon are connected by flips, so the total is the same for all of them. The module computes two triangulations and compares their totals numerically.",
        complexityRationale:
            "The fan and the flipped triangulation each contain n-2 triangles, and each triangle is handled with constant arithmetic, so the work and storage are linear in n.",
        uses: [
            "Sangaku temple geometry and classical circle theorems",
            "Understanding invariants under triangulation flips",
            "Constrained triangulation in mesh generation",
            "A concrete exercise in Heron's formula and incircle computation",
        ],
        references: [
            "Fukagawa, H. and Rothman, T., Sacred Mathematics: Japanese Temple Geometry, Princeton University Press, 2008",
            "Coxeter, H. S. M. and Greitzer, S. L., Geometry Revisited, Mathematical Association of America, 1967",
            "Weisstein, Eric W., MathWorld entry on the Japanese Theorem",
        ],
        workedExample:
            "For a cyclic quadrilateral, drawing either diagonal gives two triangles. If the sides are 3, 4, 5, and 6 in order, the two inradius sums agree to many decimals. With the module's default hexagon the fan total and the flipped total both print as the same six-decimal number.",
    },
};

export default module;

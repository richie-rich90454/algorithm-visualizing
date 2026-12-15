/**
 * stewart-theorem.ts - Stewart's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Places a cevian AD from vertex A to a point D on side BC and checks the
 * identity that relates the cevian length to the three triangle sides:
 *
 *   b^2 * m + c^2 * n = a * (d^2 + m * n)
 *
 * where a = BC, b = CA, c = AB, m = BD, n = DC, and d = AD.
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
 *   - The three vertices and D are nodes.
 *   - Triangle sides and the cevian are edges, labeled with their lengths.
 *   - The term being accumulated is YELLOW (comparing); the verified identity
 *     is BLUE (path) and the finished figure is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | string[] | number[]>;

const TRIANGLE: [Point, Point, Point] = [
    [0, 0],
    [8, 0],
    [2, 5],
];
const DEFAULT_T = 0.35;

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function length(a: Point): number {
    return Math.hypot(a[0], a[1]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Point[]; t?: number } | null) ?? {};
    const triangle =
        Array.isArray(task.triangle) && task.triangle.length === 3
            ? (task.triangle.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point) as [
                  Point,
                  Point,
                  Point,
              ])
            : TRIANGLE;
    const t =
        typeof task.t === "number" && task.t > 0 && task.t < 1 ? task.t : DEFAULT_T;
    const [a, b, c] = triangle;
    const d: Point = [
        b[0] + t * (c[0] - b[0]),
        b[1] + t * (c[1] - b[1]),
    ];

    const sideA = length(sub(c, b));
    const sideB = length(sub(a, c));
    const sideC = length(sub(a, b));
    const m = length(sub(d, b));
    const n = length(sub(c, d));
    const cevian = length(sub(d, a));
    const left = sideB * sideB * m + sideC * sideC * n;
    const right = sideA * (cevian * cevian + m * n);
    const equal = Math.abs(left - right) < 1e-6;

    let step = 0;
    const definitions: Array<{ id: string; point: Point; label: string }> = [
        { id: "a", point: a, label: "A" },
        { id: "b", point: b, label: "B" },
        { id: "c", point: c, label: "C" },
        { id: "d", point: d, label: "D" },
    ];

    const entity = (id: string, point: Point, label: string, state: EntityState): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * 60,
        y: -point[1] * 60,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    });

    const edge = (id: string, sourceId: string, targetId: string, label: string, state: EntityState): VisualEdge => ({
        id,
        sourceId,
        targetId,
        label,
        state,
        directed: false,
    });

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        edges: VisualEdge[] = [],
        meta: Meta = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: definitions.map((entry) =>
            entity(entry.id, entry.point, entry.label, states.get(entry.id) ?? "unvisited"),
        ),
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const sides = (state: EntityState): VisualEdge[] => [
        edge("ab", "a", "b", sideC.toFixed(3), state),
        edge("bc", "b", "c", sideA.toFixed(3), state),
        edge("ca", "c", "a", sideB.toFixed(3), state),
    ];

    yield frame(
        0,
        `Triangle ABC.`,
        new Map([
            ["a", "active"],
            ["b", "active"],
            ["c", "active"],
        ]),
        sides("idle"),
    );

    yield frame(
        1,
        `D splits BC into m = BD = ${m.toFixed(3)} and n = DC = ${n.toFixed(3)}.`,
        new Map([
            ["d", "comparing"],
            ["b", "comparing"],
            ["c", "comparing"],
        ]),
        [edge("bc", "b", "c", `${m.toFixed(2)} | ${n.toFixed(2)}`, "comparing"), edge("ab", "a", "b", "", "idle"), edge("ca", "c", "a", "", "idle")],
        { m, n },
    );

    yield frame(
        2,
        `Side a = BC = m + n = ${sideA.toFixed(3)}.`,
        new Map([
            ["b", "comparing"],
            ["c", "comparing"],
        ]),
        sides("comparing"),
        { a: sideA },
    );

    yield frame(
        3,
        `Cevian d = AD = ${cevian.toFixed(3)}.`,
        new Map([
            ["a", "comparing"],
            ["d", "comparing"],
        ]),
        [...sides("idle"), edge("ad", "a", "d", cevian.toFixed(3), "comparing")],
        { d: cevian },
    );

    yield frame(
        4,
        `Other sides: b = CA = ${sideB.toFixed(3)}, c = AB = ${sideC.toFixed(3)}.`,
        new Map([
            ["a", "comparing"],
            ["b", "comparing"],
            ["c", "comparing"],
        ]),
        sides("comparing"),
        { b: sideB, c: sideC },
    );

    yield frame(
        5,
        `Left side: b²m + c²n = ${left.toFixed(4)}.`,
        new Map([
            ["a", "comparing"],
            ["b", "comparing"],
            ["c", "comparing"],
        ]),
        [...sides("idle"), edge("ad", "a", "d", "", "idle")],
        { left },
    );

    yield frame(
        6,
        `Right side: a(d² + mn) = ${right.toFixed(4)}.`,
        new Map([
            ["a", "comparing"],
            ["d", "comparing"],
        ]),
        [...sides("idle"), edge("ad", "a", "d", "", "comparing")],
        { right },
    );

    yield frame(
        7,
        `Compare ${left.toFixed(4)} with ${right.toFixed(4)}: ${equal ? "equal" : "not equal"}.`,
        new Map([
            ["a", "path"],
            ["b", "path"],
            ["c", "path"],
            ["d", "path"],
        ]),
        [...sides("path"), edge("ad", "a", "d", "", "path")],
        { left, right, equal },
    );

    yield frame(
        8,
        `Done: Stewart's identity holds for every cevian.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [...sides("sorted"), edge("ad", "a", "d", "", "sorted")],
        { left, right, equal },
    );
}

const module: AlgorithmModule = {
    id: "stewart-theorem",
    name: "Stewart Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: TRIANGLE, t: DEFAULT_T },
    visualType: "point",
    run,
    pseudocode: [
        "read the triangle ABC and the point D on BC",
        "measure m = BD and n = DC",
        "a ← BC = m + n",
        "measure the cevian d = AD",
        "measure b = CA and c = AB",
        "left ← b²m + c²n",
        "right ← a(d² + mn)",
        "check that left = right",
        "done: Stewart's identity holds for the cevian",
    ],
    education: {
        intuition:
            "A cevian cuts a triangle into two smaller triangles that share the cevian. Writing the law of cosines in each small triangle and eliminating the angle at D, which is supplementary and therefore has opposite cosine, leaves one relation among the six lengths. Stewart's theorem is that relation.",
        invariants: [
            "m + n equals the whole side a.",
            "D lies between B and C when 0 < t < 1.",
            "The identity is independent of the coordinate system.",
        ],
        correctness:
            "Let theta be the angle ADC. In triangle ADC, b² = d² + n² − 2dn cos(theta). In triangle ADB, c² = d² + m² + 2dm cos(theta) because the angle at D is 180 − theta. Multiply the first equation by m, the second by n, and add: the cosine terms cancel since 2dmn cos(theta) appears with both signs. The result is b²m + c²n = d²(m+n) + mn(m+n) = a(d² + mn), which is exactly Stewart's identity.",
        complexityRationale:
            "Only a fixed number of coordinate differences, square roots, and products is evaluated, so time and space are constant.",
        uses: [
            "Computing cevian and median lengths in surveying",
            "Triangle geometry proofs and olympiad problems",
            "Distance calculations in meshes and CAD models",
        ],
        references: [
            "Stewart, Some General Theorems of Considerable Use in the Higher Parts of Mathematics, 1746",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America",
            "Altshiller-Court, College Geometry, Barnes and Noble",
        ],
        workedExample:
            "For a triangle with a = 6, b = 5, c = 4 and D the midpoint of BC, m = n = 3. Stewart gives 25·3 + 16·3 = 6(d² + 9), so 123 = 6d² + 54, d² = 11.5, and d ≈ 3.391.",
    },
};

export default module;

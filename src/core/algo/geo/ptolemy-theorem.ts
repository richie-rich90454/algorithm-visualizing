/**
 * ptolemy-theorem.ts - Ptolemy's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For four points A, B, C, D in cyclic order on a circle, the product of the
 * diagonals equals the sum of the products of the opposite sides:
 *
 *   AC * BD = AB * CD + BC * DA
 *
 * Equivalently, the cross ratio of the four points has modulus one. The
 * identity characterizes cyclic quadrilaterals: for any four points the left
 * side is at most the right side, with equality exactly on a circle.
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
 *   - Four labeled points sit on a circle drawn as a polyline.
 *   - The quadrilateral sides are BLUE (active); the diagonals are PINK
 *     (highlight).
 *   - The final frame is GREEN (sorted) and reports both products.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | number[] | string[]>;

const DEFAULT_ANGLES = [20, 110, 200, 300];

function distance(p: Point, q: Point): number {
    return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

function normalizeAngles(input: unknown): number[] {
    if (!Array.isArray(input) || input.length !== 4) return DEFAULT_ANGLES;
    const values = input.map((value) => Number(value));
    if (!values.every((value) => Number.isFinite(value))) return DEFAULT_ANGLES;
    const normalized = values
        .map((value) => ((value % 360) + 360) % 360)
        .sort((a, b) => a - b);
    for (let index = 0; index < 4; index += 1) {
        const current = normalized[index] as number;
        const next = index === 3 ? (normalized[0] as number) + 360 : (normalized[index + 1] as number);
        if (next - current < 1e-3) return DEFAULT_ANGLES;
    }
    return normalized;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { radius?: number; angles?: number[] } | null) ?? {};
    const radiusValue = Number(task.radius);
    const radius = Number.isFinite(radiusValue) ? Math.max(1, Math.min(10, radiusValue)) : 5;
    const angles = normalizeAngles(task.angles);

    const points: Point[] = angles.map((angle) => {
        const radians = (angle * Math.PI) / 180;
        return [radius * Math.cos(radians), radius * Math.sin(radians)];
    });
    const [a, b, c, d] = points as [Point, Point, Point, Point];

    const ab = distance(a, b);
    const bc = distance(b, c);
    const cd = distance(c, d);
    const da = distance(d, a);
    const ac = distance(a, c);
    const bd = distance(b, d);
    const left = ac * bd;
    const right = ab * cd + bc * da;
    const error = Math.abs(left - right);

    let step = 0;
    const circleNodes: VisualEntity[] = [];
    const circleEdges: VisualEdge[] = [];
    const segments = 48;
    for (let index = 0; index < segments; index += 1) {
        const angle = (2 * Math.PI * index) / segments;
        circleNodes.push({
            id: `circ-${index}`,
            type: "node" as const,
            label: "",
            value: [radius * Math.cos(angle), radius * Math.sin(angle)],
            state: "idle",
            x: radius * Math.cos(angle) * 40,
            y: -radius * Math.sin(angle) * 40,
            width: 0,
            height: 0,
            metadata: { k: index },
        });
        circleEdges.push({
            id: `circ-edge-${index}`,
            sourceId: `circ-${index}`,
            targetId: `circ-${(index + 1) % segments}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }

    const labels = ["A", "B", "C", "D"];
    const pointNodes = (states: EntityState[]): VisualEntity[] =>
        points.map((point, index) => ({
            id: `pt-${index}`,
            type: "node" as const,
            label: labels[index] as string,
            value: point,
            state: states[index] ?? "unvisited",
            x: point[0] * 40,
            y: -point[1] * 40,
            width: 0,
            height: 0,
            metadata: { index, x: point[0], y: point[1] },
        }));

    const sideEdges = (state: EntityState): VisualEdge[] => [
        { id: "ab", sourceId: "pt-0", targetId: "pt-1", label: ab.toFixed(3), state, directed: false },
        { id: "bc", sourceId: "pt-1", targetId: "pt-2", label: bc.toFixed(3), state, directed: false },
        { id: "cd", sourceId: "pt-2", targetId: "pt-3", label: cd.toFixed(3), state, directed: false },
        { id: "da", sourceId: "pt-3", targetId: "pt-0", label: da.toFixed(3), state, directed: false },
    ];

    const diagonalEdges = (state: EntityState): VisualEdge[] => [
        { id: "ac", sourceId: "pt-0", targetId: "pt-2", label: ac.toFixed(3), state, directed: false },
        { id: "bd", sourceId: "pt-1", targetId: "pt-3", label: bd.toFixed(3), state, directed: false },
    ];

    const frame = (
        line: number,
        description: string,
        states: EntityState[],
        edges: VisualEdge[],
        meta: Meta = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...pointNodes(states), ...circleNodes],
        edges: [...edges, ...circleEdges],
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            radius,
            angles: [...angles],
            ab,
            bc,
            cd,
            da,
            ac,
            bd,
            left,
            right,
            error,
            ...meta,
        },
    });

    yield frame(
        0,
        `Four points A, B, C, D in cyclic order on a circle of radius ${radius}.`,
        ["active", "active", "active", "active"],
        [],
    );
    yield frame(
        1,
        `Sides: AB = ${ab.toFixed(4)}, BC = ${bc.toFixed(4)}, CD = ${cd.toFixed(4)}, DA = ${da.toFixed(4)}.`,
        ["comparing", "comparing", "comparing", "comparing"],
        sideEdges("active"),
        { ab, bc, cd, da },
    );
    yield frame(
        2,
        `Diagonals: AC = ${ac.toFixed(4)} and BD = ${bd.toFixed(4)}.`,
        ["highlight", "highlight", "highlight", "highlight"],
        [...sideEdges("idle"), ...diagonalEdges("highlight")],
        { ac, bd },
    );
    yield frame(
        3,
        `left <- AC * BD = ${left.toFixed(6)}.`,
        ["comparing", "unvisited", "comparing", "unvisited"],
        [...sideEdges("idle"), ...diagonalEdges("highlight")],
        { left },
    );
    yield frame(
        4,
        `right <- AB * CD + BC * DA = ${right.toFixed(6)}.`,
        ["comparing", "comparing", "comparing", "comparing"],
        sideEdges("comparing"),
        { right },
    );
    yield frame(
        5,
        `Compare left and right: difference ${error.toExponential(3)}.`,
        ["highlight", "highlight", "highlight", "highlight"],
        [...sideEdges("active"), ...diagonalEdges("active")],
        { left, right, error },
    );
    yield frame(
        6,
        "Ptolemy's identity holds for every cyclic quadrilateral: AC * BD = AB * CD + BC * DA.",
        ["visited", "visited", "visited", "visited"],
        [...sideEdges("visited"), ...diagonalEdges("visited")],
        { left, right },
    );
    yield frame(
        7,
        `Done: the error is ${error.toExponential(3)}, zero up to rounding.`,
        ["sorted", "sorted", "sorted", "sorted"],
        [...sideEdges("sorted"), ...diagonalEdges("sorted")],
        { left, right, error },
    );
}

const module: AlgorithmModule = {
    id: "ptolemy-theorem",
    name: "Ptolemy's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { radius: 5, angles: DEFAULT_ANGLES },
    visualType: "point",
    run,
    pseudocode: [
        "read four distinct points A, B, C, D in cyclic order on a circle",
        "compute the side lengths AB, BC, CD, DA",
        "compute the diagonal lengths AC and BD",
        "left <- AC * BD",
        "right <- AB * CD + BC * DA",
        "compare left and right (they must be equal)",
        "report the identity AC * BD = AB * CD + BC * DA",
        "the error |left - right| is zero up to rounding",
    ],
    education: {
        intuition:
            "A cyclic quadrilateral is rigid enough that its four sides and two diagonals cannot vary independently. Ptolemy's theorem is the exact bookkeeping relation between them: the rectangle of the diagonals balances the sum of the rectangles of opposite sides. It is the metric signature of being concyclic.",
        invariants: [
            "All four points stay on the same circle.",
            "The identity uses opposite side pairs AB with CD and BC with DA.",
            "The left side never exceeds the right side for any four points, with equality exactly when they are concyclic.",
        ],
        correctness:
            "Inscribe the quadrilateral in a circle and mark a point K on diagonal AC with angle ABK equal to angle DBC. The triangles ABK and DBC are similar, and so are KBC and ABD. Comparing the corresponding sides gives AB * CD = AK * BD and BC * DA = KC * BD. Adding the two equalities yields AB * CD + BC * DA = (AK + KC) * BD = AC * BD. The construction uses only equal inscribed angles subtending the same arcs, so the proof needs nothing beyond the circle.",
        complexityRationale:
            "The construction evaluates six distances with the Pythagorean formula and combines them with a few products, all constant-time operations on eight coordinates.",
        uses: [
            "Proving cyclic-quadrilateral identities in olympiad geometry",
            "Bounding distances when testing whether four points are concyclic",
            "Deriving chord relations in astronomy and navigation",
        ],
        references: [
            "Ptolemy, C., Almagest, Book I, chord table construction",
            "Coxeter, H. S. M., and Greitzer, S. L., Geometry Revisited, MAA, 1967",
            "Pedoe, D., Geometry: A Comprehensive Course, Dover",
        ],
        workedExample:
            "For a square of side s inscribed in a circle, both diagonals equal s*sqrt(2). The left side is 2s^2, and the right side is s^2 + s^2 = 2s^2, as the theorem predicts.",
    },
};

export default module;

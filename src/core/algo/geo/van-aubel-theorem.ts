/**
 * van-aubel-theorem.ts – Van Aubel's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * On each side of a quadrilateral, erect a square outward. Join the centers of
 * the squares on opposite sides. Van Aubel's theorem says the two joining
 * segments are always perpendicular and of equal length, for every
 * quadrilateral.
 *
 * For a directed side P → Q with unit direction d and length L, the outward
 * normal n is the right normal when the polygon is counterclockwise and the
 * left normal otherwise. The square has corners P, Q, Q + L·n, P + L·n and
 * center (P + Q)/2 + (L/2)·n.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – four squares and two segment comparisons
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The quadrilateral is the base outline.
 *   - Square centers are BLUE (visited).
 *   - The two center-joining segments are CYAN (path).
 *   - The final perpendicular check is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For a square the four centers form a larger square.
 *   - The result holds for non-convex quadrilaterals too, with a consistent
 *     outward orientation.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const scale = (a: Pt, t: number): Pt => [a[0] * t, a[1] * t];
const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1];
const norm = (a: Pt): number => Math.hypot(a[0], a[1]);
const midpoint = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function signedArea(polygon: Pt[]): number {
    let total = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] as Pt;
        const b = polygon[(i + 1) % polygon.length] as Pt;
        total += cross(a, b);
    }
    return total / 2;
}

/**
 * The Van Aubel generator.
 *
 * @param input `{ quadrilateral }` – four vertices in order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { quadrilateral?: Pt[] } | null) ?? {};
    const raw = task.quadrilateral ?? [
        [0, 0],
        [4, 0],
        [5, 3],
        [1, 4],
    ];
    const polygon: Pt[] = raw.slice(0, 4).map(([x, y]) => [Number(x), Number(y)] as Pt);
    while (polygon.length < 4) polygon.push([0, 0]);

    const scalePx = 45;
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

    const names = ["A", "B", "C", "D"];
    polygon.forEach((point, index) =>
        nodes.push(nodeOf(`v-${index}`, names[index] ?? String(index), point, "idle")),
    );
    for (let index = 0; index < 4; index += 1) {
        edges.push(edgeOf(`e-side-${index}`, `v-${index}`, `v-${(index + 1) % 4}`, "idle"));
    }

    const area = signedArea(polygon);
    yield snapshot(
        0,
        `Quadrilateral ABCD is ${area >= 0 ? "counterclockwise" : "clockwise"} (signed area ${area.toFixed(3)}).`,
        {
            area: Number(area.toFixed(6)),
        },
    );

    const centers: Pt[] = [];
    for (let index = 0; index < 4; index += 1) {
        const p = polygon[index] as Pt;
        const q = polygon[(index + 1) % 4] as Pt;
        const direction = sub(q, p);
        const length = norm(direction);
        const outward: Pt =
            area >= 0
                ? [direction[1] / (length || 1), -direction[0] / (length || 1)]
                : [-direction[1] / (length || 1), direction[0] / (length || 1)];
        const corner1 = add(q, scale(outward, length));
        const corner2 = add(p, scale(outward, length));
        const center = add(midpoint(p, q), scale(outward, length / 2));
        centers.push(center);

        nodes.push(nodeOf(`sq-${index}-1`, "", corner1, "visited"));
        nodes.push(nodeOf(`sq-${index}-2`, "", corner2, "visited"));
        nodes.push(nodeOf(`o-${index}`, `O${index + 1}`, center, "visited"));
        edges.push(edgeOf(`e-sq-${index}-a`, `v-${(index + 1) % 4}`, `sq-${index}-1`, "active"));
        edges.push(edgeOf(`e-sq-${index}-b`, `sq-${index}-1`, `sq-${index}-2`, "active"));
        edges.push(edgeOf(`e-sq-${index}-c`, `sq-${index}-2`, `v-${index}`, "active"));

        yield snapshot(
            1 + index,
            `Square on side ${names[index]}${names[(index + 1) % 4]} outward; center O${index + 1} = (${center[0].toFixed(3)}, ${center[1].toFixed(3)}).`,
            {
                center: `O${index + 1}`,
            },
        );
    }

    const o1 = centers[0] as Pt;
    const o2 = centers[1] as Pt;
    const o3 = centers[2] as Pt;
    const o4 = centers[3] as Pt;

    edges.push(edgeOf("e-diag-13", "o-0", "o-2", "path"));
    yield snapshot(
        5,
        `Draw O1 O3 from (${o1[0].toFixed(2)}, ${o1[1].toFixed(2)}) to (${o3[0].toFixed(2)}, ${o3[1].toFixed(2)}).`,
        {
            length13: Number(norm(sub(o3, o1)).toFixed(6)),
        },
    );

    edges.push(edgeOf("e-diag-24", "o-1", "o-3", "path"));
    yield snapshot(
        6,
        `Draw O2 O4 from (${o2[0].toFixed(2)}, ${o2[1].toFixed(2)}) to (${o4[0].toFixed(2)}, ${o4[1].toFixed(2)}).`,
        {
            length24: Number(norm(sub(o4, o2)).toFixed(6)),
        },
    );

    const first = sub(o3, o1);
    const second = sub(o4, o2);
    const lengths = [norm(first), norm(second)] as const;
    const perpendicular = Math.abs(dot(first, second)) < 1e-9;

    for (const node of nodes) node.state = "sorted";
    yield snapshot(
        7,
        `Check: lengths ${lengths[0].toFixed(4)} and ${lengths[1].toFixed(4)}, dot product ${dot(first, second).toFixed(6)}.`,
        {
            length13: Number(lengths[0].toFixed(6)),
            length24: Number(lengths[1].toFixed(6)),
            dot: Number(dot(first, second).toFixed(6)),
            perpendicular: perpendicular ? 1 : 0,
        },
    );

    yield snapshot(
        8,
        `Done: the two segments are ${perpendicular ? "perpendicular" : "not perpendicular"} and ${Math.abs(lengths[0] - lengths[1]) < 1e-9 ? "equal" : "unequal"} in length.`,
        { equal: Math.abs(lengths[0] - lengths[1]) < 1e-9 ? 1 : 0 },
    );
}

/** The Van Aubel module, registered with the engine. */
const module: AlgorithmModule = {
    id: "van-aubel-theorem",
    name: "Van Aubel's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        quadrilateral: [
            [0, 0],
            [4, 0],
            [5, 3],
            [1, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given quadrilateral ABCD in order, compute its signed area to find the orientation",
        "on side AB build the outward square and mark its center O1",
        "on side BC build the outward square and mark its center O2",
        "on side CD build the outward square and mark its center O3",
        "on side DA build the outward square and mark its center O4",
        "draw the segment O1 O3",
        "draw the segment O2 O4",
        "check that the two segments are perpendicular and have equal length",
        "done: Van Aubel's theorem holds for every quadrilateral",
    ],
    education: {
        intuition:
            "Squares on the four sides turn a wobbly quadrilateral into a very rigid configuration. The centers of the squares encode each side as a rotated, scaled copy, and composing those rotations around the quadrilateral cancels in a way that forces the two opposite-center segments to be a 90-degree rotation of each other.",
        invariants: [
            "Each square center is the midpoint of its side plus half the outward normal.",
            "All four squares use the same orientation convention.",
            "Rotating a side by 90 degrees and scaling by one turns it into the square's other side.",
        ],
        correctness:
            "Represent each side as a complex number. The center offset for a side is its midpoint plus i times half the side, with a consistent sign. Summing the four offsets around the closed quadrilateral telescopes the midpoints, and the remaining side terms combine so that O1O3 equals i times O2O4. Multiplication by i is exactly a quarter turn, which proves both perpendicularity and equal length.",
        complexityRationale:
            "Four squares and two vector comparisons need a constant number of arithmetic operations, so time and space are constant.",
        uses: [
            "Olympiad and recreational geometry",
            "Deriving other square-on-side theorems",
            "Exercising orientation handling in polygon code",
        ],
        references: [
            "Van Aubel, 'Note sur les centres de gravite', Mathesis (1878)",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America",
        ],
        workedExample:
            "For the unit square (0,0), (1,0), (1,1), (0,1) the outward squares have centers at (0.5,-0.5), (1.5,0.5), (0.5,1.5), and (-0.5,0.5). O1O3 runs from (0.5,-0.5) to (0.5,1.5) with length 2, and O2O4 runs from (1.5,0.5) to (-0.5,0.5) with length 2; their dot product is zero.",
    },
};

export default module;

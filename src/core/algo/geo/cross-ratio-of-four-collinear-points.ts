/**
 * cross-ratio-of-four-collinear-points.ts - Cross Ratio of Four Collinear Points
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The cross ratio of four collinear points A, B, C, D is the projective
 * invariant
 *
 *   (A, B; C, D) = (AC / BC) / (AD / BD)
 *
 * using directed lengths along the line. Unlike ordinary distances, it is
 * unchanged by any projective transformation, which is why it is the basic
 * measurement of projective geometry.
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
 *   - The four points are nodes on a line.
 *   - The segment whose directed length is being measured is YELLOW
 *     (comparing).
 *   - The final configuration is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Swapping the two pairs inverts the cross ratio.
 *   - A projective map of the line leaves the value unchanged.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const PAIRS: Array<[number, number, string]> = [
    [0, 2, "AC"],
    [1, 2, "BC"],
    [0, 3, "AD"],
    [1, 3, "BD"],
];

function makeNodes(
    points: Array<[number, number]>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String.fromCharCode(65 + index),
        value: [x, y],
        state: states.get(index) ?? "unvisited",
        x: x * 40,
        y: -y * 40,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function makeEdges(states: Map<number, EntityState> = new Map()): VisualEdge[] {
    return PAIRS.map(([from, to, label], index) => ({
        id: `e-${label}`,
        sourceId: `p-${from}`,
        targetId: `p-${to}`,
        label,
        state: states.get(index) ?? "idle",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Array<[number, number]> } | null) ?? {};
    const points: Array<[number, number]> =
        task.points && task.points.length === 4
            ? task.points
            : [
                  [0, 0],
                  [1, 0],
                  [3, 0],
                  [6, 0],
              ];
    // Use the coordinate the points actually vary in, so vertical lines work too.
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const axis = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys) ? 0 : 1;
    const x = points.map((p) => p[axis]);
    const xa = x[0] ?? 0;
    const xb = x[1] ?? 0;
    const xc = x[2] ?? 0;
    const xd = x[3] ?? 0;
    const lengths = [xc - xa, xc - xb, xd - xa, xd - xb];
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(points),
        edges: makeEdges(),
        description: "Four collinear points A, B, C, D.",
        codeLineNumber: 0,
        layout: "point",
        meta: { points },
    };
    step += 1;
    for (let i = 0; i < PAIRS.length; i += 1) {
        const pair = PAIRS[i];
        const label = pair?.[2] ?? "";
        yield {
            stepNumber: step,
            entities: makeNodes(points),
            edges: makeEdges(new Map([[i, "comparing"]])),
            description: `Directed length ${label} = ${(lengths[i] ?? 0).toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { label, length: lengths[i] ?? 0 },
        };
        step += 1;
    }
    const left = (lengths[0] ?? 0) / ((lengths[1] ?? 0) || NaN);
    yield {
        stepNumber: step,
        entities: makeNodes(points),
        edges: makeEdges(
            new Map([
                [0, "comparing"],
                [1, "comparing"],
            ]),
        ),
        description: `Left ratio AC / BC = ${left.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { left },
    };
    step += 1;
    const right = (lengths[2] ?? 0) / ((lengths[3] ?? 0) || NaN);
    yield {
        stepNumber: step,
        entities: makeNodes(points),
        edges: makeEdges(
            new Map([
                [2, "comparing"],
                [3, "comparing"],
            ]),
        ),
        description: `Right ratio AD / BD = ${right.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { right },
    };
    step += 1;
    const crossRatio = left / right;
    yield {
        stepNumber: step,
        entities: makeNodes(points),
        edges: makeEdges(),
        description: `Cross ratio = (${left.toFixed(4)}) / (${right.toFixed(4)}) = ${crossRatio.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { crossRatio },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeNodes(points, new Map(points.map((_, i) => [i, "sorted" as EntityState]))),
        edges: makeEdges(
            new Map<number, EntityState>(PAIRS.map((_, i) => [i, "sorted" as EntityState])),
        ),
        description: `Done: (A, B; C, D) = ${crossRatio.toFixed(4)} is projectively invariant.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { answer: crossRatio },
    };
}

const module: AlgorithmModule = {
    id: "cross-ratio-of-four-collinear-points",
    name: "Cross Ratio of Four Collinear Points",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 0],
            [3, 0],
            [6, 0],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from four collinear points A, B, C, D",
        "measure directed lengths AC, BC, AD, BD along the line",
        "left <- AC / BC",
        "right <- AD / BD",
        "cross ratio <- left / right",
        "done: the projective invariant",
    ],
    education: {
        intuition:
            "Ordinary distances and ratios change under perspective, but one combination of four distances does not: the ratio of the ratios. It compares how C splits segment AB with how D splits the same segment, and that comparison survives any projection of the line.",
        invariants: [
            "Directed lengths are used, so the order of the points matters.",
            "The value is unchanged by any invertible projective map of the line.",
            "Swapping the pairs C and D reciprocates the result.",
        ],
        correctness:
            "A projective map of the line is a fractional linear transformation x -> (px + q) / (rx + s). For such a map, the difference between images of two points equals the original difference times a common factor divided by the two denominators. These factors cancel pairwise in (AC/BC)/(AD/BD), leaving the cross ratio invariant. Direct substitution confirms the identity.",
        complexityRationale:
            "Four directed lengths, two divisions, and one final division give constant time and space.",
        uses: [
            "Camera calibration and projective reconstruction",
            "Describing a point's position relative to a segment",
            "Classifying configurations in projective geometry",
        ],
        references: ["Coxeter, Projective Geometry", "Hartshorne, Geometry: Euclid and Beyond"],
        workedExample:
            "For A=0, B=1, C=3, D=6 the lengths are AC=3, BC=2, AD=6, BD=5, so the cross ratio is (3/2)/(6/5) = 1.25.",
    },
};

export default module;

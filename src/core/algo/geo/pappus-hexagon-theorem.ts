/**
 * pappus-hexagon-theorem.ts - Pappus's Hexagon Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Points A, B, C lie on one line and A', B', C' on another. Pappus's theorem
 * says the three cross intersections
 *
 *   X = AB' ∩ A'B,   Y = AC' ∩ A'C,   Z = BC' ∩ B'C
 *
 * are collinear. The module builds the six points, intersects the three pairs
 * of lines, and measures the area of triangle XYZ, which must vanish.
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
 *   - The six given points and the three intersection points are nodes.
 *   - The pair of lines producing the current intersection is YELLOW.
 *   - The final collinearity line through X, Y, Z is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The theorem is projective: it survives any projective transformation.
 *   - Degenerate choices where a pair of lines is parallel are excluded.
 *   - Pascal's theorem for a degenerate conic reduces to Pappus.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 26;
const OFFSET_X = 160;
const OFFSET_Y = 120;

function intersect(p1: Pt, p2: Pt, p3: Pt, p4: Pt): Pt {
    const d1x = p2[0] - p1[0];
    const d1y = p2[1] - p1[1];
    const d2x = p4[0] - p3[0];
    const d2y = p4[1] - p3[1];
    const denominator = d1x * d2y - d1y * d2x;
    if (Math.abs(denominator) < 1e-12) return [0, 0];
    const t = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / denominator;
    return [p1[0] + t * d1x, p1[1] + t * d1y];
}

function position(p: Pt): [number, number] {
    return [p[0] * SCALE + OFFSET_X, OFFSET_Y + p[1] * SCALE];
}

function makeNodes(points: Record<string, Pt>, states: Record<string, EntityState>): VisualEntity[] {
    return Object.entries(points).map(([id, at]) => {
        const [x, y] = position(at);
        return {
            id,
            type: "node" as const,
            label: id.replace("2", "'"),
            value: at,
            state: states[id] ?? "unvisited",
            x,
            y,
            width: 0,
            height: 0,
            metadata: { px: at[0], py: at[1] },
        };
    });
}

function makeEdges(items: Array<[string, string, EntityState]>): VisualEdge[] {
    return items.map(([source, target, state], index) => ({
        id: `edge-${index}-${source}-${target}`,
        sourceId: source,
        targetId: target,
        label: "",
        state,
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { first?: Pt[]; second?: Pt[] } | null) ?? {};
    const first: Pt[] = task.first && task.first.length === 3 ? task.first : [
        [0, 0],
        [4, 0],
        [9, 0],
    ];
    const second: Pt[] = task.second && task.second.length === 3 ? task.second : [
        [1, 5],
        [5, 5],
        [8, 5],
    ];
    const [a = [0, 0], b = [4, 0], c = [9, 0]] = first;
    const [a2 = [1, 5], b2 = [5, 5], c2 = [8, 5]] = second;

    const x = intersect(a, b2, a2, b);
    const y = intersect(a, c2, a2, c);
    const z = intersect(b, c2, b2, c);
    const area = Math.abs((y[0] - x[0]) * (z[1] - x[1]) - (y[1] - x[1]) * (z[0] - x[0])) / 2;

    const points: Record<string, Pt> = { A: a, B: b, C: c, A2: a2, B2: b2, C2: c2, X: x, Y: y, Z: z };

    const nodeStates = (stage: number): Record<string, EntityState> => {
        const final = stage >= 5 ? "sorted" : "unvisited";
        return {
            A: final,
            B: final,
            C: final,
            A2: final,
            B2: final,
            C2: final,
            X: stage === 1 ? "comparing" : stage >= 1 ? "active" : "unvisited",
            Y: stage === 2 ? "comparing" : stage >= 2 ? "active" : "unvisited",
            Z: stage === 3 ? "comparing" : stage >= 3 ? "active" : "unvisited",
        };
    };

    const edgeList = (stage: number): Array<[string, string, EntityState]> => {
        const final: EntityState = stage >= 5 ? "sorted" : "idle";
        const list: Array<[string, string, EntityState]> = [
            ["A", "B", final],
            ["B", "C", final],
            ["A2", "B2", final],
            ["B2", "C2", final],
        ];
        list.push(["A", "B2", stage === 1 ? "comparing" : final]);
        list.push(["A2", "B", stage === 1 ? "comparing" : final]);
        list.push(["A", "C2", stage === 2 ? "comparing" : final]);
        list.push(["A2", "C", stage === 2 ? "comparing" : final]);
        list.push(["B", "C2", stage === 3 ? "comparing" : final]);
        list.push(["B2", "C", stage === 3 ? "comparing" : final]);
        if (stage >= 4) {
            list.push(["X", "Y", stage === 4 ? "comparing" : final]);
            list.push(["Y", "Z", stage === 4 ? "comparing" : final]);
        }
        return list;
    };

    const frames: Array<{ line: number; text: string; meta: Record<string, number> }> = [
        {
            line: 0,
            text: "Six points: A, B, C on one line and A', B', C' on another.",
            meta: {},
        },
        {
            line: 1,
            text: `X = AB' ∩ A'B = (${x[0].toFixed(3)}, ${x[1].toFixed(3)}).`,
            meta: { xx: x[0], xy: x[1] },
        },
        {
            line: 2,
            text: `Y = AC' ∩ A'C = (${y[0].toFixed(3)}, ${y[1].toFixed(3)}).`,
            meta: { yx: y[0], yy: y[1] },
        },
        {
            line: 3,
            text: `Z = BC' ∩ B'C = (${z[0].toFixed(3)}, ${z[1].toFixed(3)}).`,
            meta: { zx: z[0], zy: z[1] },
        },
        {
            line: 4,
            text: `Area of XYZ = ${area.toExponential(3)}.`,
            meta: { area },
        },
        {
            line: 5,
            text: "Done: Pappus says X, Y, Z are collinear, so the area is zero.",
            meta: { area },
        },
    ];

    let step = 0;
    for (const frame of frames) {
        yield {
            stepNumber: step,
            entities: makeNodes(points, nodeStates(frame.line)),
            edges: makeEdges(edgeList(frame.line)),
            description: frame.text,
            codeLineNumber: frame.line,
            layout: "point",
            meta: frame.meta,
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "pappus-hexagon-theorem",
    name: "Pappus's Hexagon Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        first: [[0, 0], [4, 0], [9, 0]],
        second: [[1, 5], [5, 5], [8, 5]],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from three points A, B, C on one line and A', B', C' on another",
        "X <- intersection of AB' and A'B",
        "Y <- intersection of AC' and A'C",
        "Z <- intersection of BC' and B'C",
        "area of triangle XYZ <- 1/2 |(Y-X) x (Z-X)|",
        "done: Pappus says X, Y, Z are collinear, so the area is zero",
    ],
    education: {
        intuition:
            "Two lines, three points on each, and the cross connections between them. Pappus noticed that the three meeting points of opposite sides of the resulting hexagon always line up. It is a pure incidence statement: only which points lie on which lines matters, not distances or angles.",
        invariants: [
            "A, B, C stay on the first line and A', B', C' on the second.",
            "X, Y, Z are the pairwise intersections of opposite hexagon sides.",
            "The area of XYZ is zero exactly when the three points are collinear.",
        ],
        correctness:
            "Project the configuration so the two given lines meet at the origin and send one point to infinity. The remaining intersections become simple combinations along the axes, and a direct coordinate computation gives zero area for XYZ. Since collinearity and incidence are preserved by projective maps, the result holds for the original configuration.",
        complexityRationale:
            "Six line intersections and one determinant use a constant number of arithmetic operations, so time and space are constant.",
        uses: [
            "A foundational theorem of projective geometry",
            "Proving incidence identities in computer-aided geometry",
            "The degenerate-conic case of Pascal's theorem",
        ],
        references: [
            "Pappus of Alexandria, Collection, Book VII, around 340 AD",
            "Coxeter, Projective Geometry",
            "Richter-Gebert, Perspectives on Projective Geometry",
        ],
        workedExample:
            "With A=(0,0), B=(4,0), C=(9,0) and A'=(1,5), B'=(5,5), C'=(8,5), the intersections are X=(2.5,2.5), Y=(4.5,2.8125), Z=(6.5,3.125). All three lie on the line with slope 5/32.",
    },
};

export default module;

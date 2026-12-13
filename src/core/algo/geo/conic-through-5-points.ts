/**
 * conic-through-5-points.ts – The conic through five points.
 *
 * A general conic is A x^2 + B x y + C y^2 + D x + E y + F = 0. Requiring it to
 * pass through five points gives five homogeneous linear equations in the six
 * coefficients; the null vector of that 5 by 6 matrix is the conic. Its
 * discriminant B^2 - 4 A C classifies it as ellipse, parabola, or hyperbola.
 *
 * Complexity: time O(1) for five points, space O(1).
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 26;

const DEFAULT_POINTS: Pt[] = [
    [5, 0],
    [4, 3],
    [0, 5],
    [-4, 3],
    [-3, -4],
];

/** Null vector of a small matrix via Gauss-Jordan elimination. */
function nullVector(rows: number[][]): { vector: number[]; rank: number } | null {
    const m = rows.map((r) => [...r]);
    const nRows = m.length;
    const nCols = m[0]?.length ?? 0;
    const pivots: number[] = [];
    let rank = 0;

    for (let c = 0; c < nCols && rank < nRows; c += 1) {
        let pivot = -1;
        for (let r = rank; r < nRows; r += 1) {
            if (Math.abs(m[r]?.[c] ?? 0) > 1e-10) {
                pivot = r;
                break;
            }
        }
        if (pivot < 0) continue;
        const tmp = m[rank];
        m[rank] = m[pivot]!;
        m[pivot] = tmp!;
        const pv = m[rank]?.[c] ?? 0;
        for (let k = c; k < nCols; k += 1) {
            m[rank]![k] = (m[rank]?.[k] ?? 0) / pv;
        }
        for (let r = 0; r < nRows; r += 1) {
            if (r === rank) continue;
            const factor = m[r]?.[c] ?? 0;
            if (Math.abs(factor) < 1e-14) continue;
            for (let k = c; k < nCols; k += 1) {
                m[r]![k] = (m[r]?.[k] ?? 0) - factor * (m[rank]?.[k] ?? 0);
            }
        }
        pivots.push(c);
        rank += 1;
    }

    const free = Array.from({ length: nCols }, (_, i) => i).find((i) => !pivots.includes(i));
    if (free === undefined) return null;
    const vector = new Array(nCols).fill(0);
    vector[free] = 1;
    for (let r = 0; r < rank; r += 1) {
        const pc = pivots[r];
        if (pc === undefined) continue;
        vector[pc] = -(m[r]?.[free] ?? 0);
    }
    return { vector, rank };
}

function evaluate(coeff: number[], p: Pt): number {
    const [a, b, c, d, e, f] = coeff;
    return (
        (a ?? 0) * p[0] * p[0] +
        (b ?? 0) * p[0] * p[1] +
        (c ?? 0) * p[1] * p[1] +
        (d ?? 0) * p[0] +
        (e ?? 0) * p[1] +
        (f ?? 0)
    );
}

function classify(coeff: number[]): { kind: string; discriminant: number; det3: number } {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = coeff;
    const discriminant = b * b - 4 * a * c;
    const det3 =
        a * (c * f - (e / 2) * (e / 2)) -
        (b / 2) * ((b / 2) * f - (e / 2) * (d / 2)) +
        (d / 2) * ((b / 2) * (e / 2) - c * (d / 2));
    const eps = 1e-9;
    let kind: string;
    if (Math.abs(discriminant) < eps) kind = "parabola";
    else if (discriminant < 0) kind = "ellipse";
    else kind = "hyperbola";
    if (Math.abs(det3) < eps) kind = `degenerate ${kind}`;
    return { kind, discriminant, det3 };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] =
        Array.isArray(task.points) && task.points.length >= 5 ? task.points.slice(0, 5) : DEFAULT_POINTS;

    let step = 0;
    const pointEntities = (state: VisualEntity["state"] = "active"): VisualEntity[] =>
        points.map(([x, y], i) => ({
            id: `p-${i}`,
            type: "node",
            label: String(i),
            value: [x, y],
            state,
            x: x * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { index: i, x, y },
        }));

    const rows = points.map(([x, y]) => [x * x, x * y, y * y, x, y, 1]);
    const solved = nullVector(rows);
    if (!solved) {
        yield {
            stepNumber: step,
            entities: pointEntities("comparing"),
            edges: [],
            description: "The five points are degenerate – no unique conic.",
            codeLineNumber: 0,
            layout: "point",
            meta: { points: points.length },
        };
        return;
    }

    let coeff = solved.vector;
    const scale = Math.max(...coeff.map((v) => Math.abs(v)), 1e-12);
    coeff = coeff.map((v) => v / scale);
    const cls = classify(coeff);

    const baseMeta = () => ({
        points: points.length,
        rank: solved.rank,
        coefficients: coeff.map((v) => Number(v.toFixed(9))),
        discriminant: Number(cls.discriminant.toFixed(9)),
        det3: Number(cls.det3.toFixed(9)),
        kind: cls.kind,
    });

    yield {
        stepNumber: step,
        entities: pointEntities(),
        edges: [],
        description: `Read the five points; any conic through them must satisfy all five equations.`,
        codeLineNumber: 0,
        layout: "point",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointEntities(),
        edges: [],
        description: "Each point contributes one row [x^2, xy, y^2, x, y, 1].",
        codeLineNumber: 1,
        layout: "point",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointEntities(),
        edges: [],
        description: `Gauss-Jordan elimination leaves rank ${solved.rank}; the null vector is the conic.`,
        codeLineNumber: 2,
        layout: "point",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointEntities(),
        edges: [],
        description: `Coefficients (A..F) = (${coeff.map((v) => v.toFixed(3)).join(", ")}).`,
        codeLineNumber: 3,
        layout: "point",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointEntities(),
        edges: [],
        description: `Discriminant B^2 - 4AC = ${cls.discriminant.toFixed(3)} → ${cls.kind}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: baseMeta(),
    };
    step += 1;

    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = coeff;
    const minX = Math.min(...points.map((p) => p[0])) - 2;
    const maxX = Math.max(...points.map((p) => p[0])) + 2;
    const sampleEntities: VisualEntity[] = [];
    const sampleEdges: VisualEdge[] = [];
    const branches: Array<Array<Pt | null>> = [[], []];
    for (let k = 0; k <= 64; k += 1) {
        const x = minX + ((maxX - minX) * k) / 64;
        if (Math.abs(c) > 1e-9) {
            const disc = (b * x + e) * (b * x + e) - 4 * c * (a * x * x + d * x + f);
            if (disc >= 0) {
                const root = Math.sqrt(disc);
                branches[0]!.push([x, (-(b * x + e) - root) / (2 * c)]);
                branches[1]!.push([x, (-(b * x + e) + root) / (2 * c)]);
            } else {
                branches[0]!.push(null);
                branches[1]!.push(null);
            }
        } else if (Math.abs(b * x + e) > 1e-9) {
            branches[0]!.push([x, -(a * x * x + d * x + f) / (b * x + e)]);
            branches[1]!.push(null);
        } else {
            branches[0]!.push(null);
            branches[1]!.push(null);
        }
    }

    branches.forEach((branch, bi) => {
        let previous: string | null = null;
        branch.forEach((p, k) => {
            if (!p) {
                previous = null;
                return;
            }
            const id = `s-${bi}-${k}`;
            sampleEntities.push({
                id,
                type: "node",
                label: "",
                value: [Number(p[0].toFixed(4)), Number(p[1].toFixed(4))],
                state: "highlight",
                x: p[0] * SCALE,
                y: -p[1] * SCALE,
                width: 0,
                height: 0,
                metadata: { branch: bi, x: Number(p[0].toFixed(4)), y: Number(p[1].toFixed(4)) },
            });
            if (previous) {
                sampleEdges.push({
                    id: `se-${bi}-${k}`,
                    sourceId: previous,
                    targetId: id,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
            previous = id;
        });
    });

    yield {
        stepNumber: step,
        entities: [...pointEntities(), ...sampleEntities],
        edges: sampleEdges,
        description: `Solve for y at each x and draw the ${cls.kind}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [...pointEntities("sorted"), ...sampleEntities],
        edges: sampleEdges,
        description: `Done: the ${cls.kind} passes through all five points.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...baseMeta(), samples: sampleEntities.length },
    };
}

const module: AlgorithmModule = {
    id: "conic-through-5-points",
    name: "Conic Through Five Points",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "point",
    run,
    pseudocode: [
        "start: read five points in general position",
        "write one linear equation A x^2 + B x y + C y^2 + D x + E y + F = 0 per point",
        "eliminate variables to find the null vector of the 5 by 6 matrix",
        "normalize the coefficients (A, B, C, D, E, F)",
        "classify the conic from B^2 - 4 A C and its determinant",
        "sample the conic by solving for y at each x",
        "done: draw the conic through all five points",
    ],
    education: {
        intuition:
            "A circle needs three points, and a general conic needs five because it has five essential parameters after the overall scale is fixed. Each point is one linear constraint on the six coefficients, so the conic is exactly the one-dimensional null space of a 5 by 6 matrix. The discriminant then says which member of the ellipse, parabola, hyperbola family appeared.",
        invariants: [
            "Every one of the five input points satisfies the conic equation.",
            "The coefficient vector spans the null space of the constraint matrix.",
            "Scaling all six coefficients does not change the curve.",
        ],
        correctness:
            "The conic through the points is precisely the solution set of the homogeneous system, and for five points in general position that system has rank five, leaving a one-dimensional solution space. Any nonzero vector in that space defines the same curve up to scale, so the computed coefficients are the unique conic and the classification follows from the standard discriminant test.",
        complexityRationale:
            "The matrix has a fixed five rows and six columns, so elimination, classification, and sampling of a bounded range all take constant time and constant space.",
        uses: [
            "Camera calibration from projected circles",
            "Fitting orbits and optical surfaces",
            "Teaching projective geometry and the conic family",
        ],
        references: [
            "Richter-Gebert, Perspectives on Projective Geometry, Chapter 9",
            "Hartmann, Geometry and Algorithms for Computer Aided Design, conic sections",
        ],
        workedExample:
            "The five points (5,0), (4,3), (0,5), (-4,3), (-3,-4) all lie on x^2 + y^2 = 25. Elimination returns (1, 0, 1, 0, 0, -25) up to scale, the discriminant is negative, and the curve is classified as an ellipse.",
    },
};

export default module;

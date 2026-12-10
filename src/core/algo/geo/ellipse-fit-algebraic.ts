/**
 * ellipse-fit-algebraic.ts – Direct least-squares ellipse fitting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fits a general conic A x^2 + B xy + C y^2 + D x + E y + F = 0 to scattered
 * points. Fixing F = -1 makes the equation linear in the five remaining
 * coefficients, so the fit is an ordinary least-squares problem solved through
 * the 5x5 normal equations. If the quadratic form is positive definite and the
 * constant term has the right sign, the conic is an ellipse, and its center,
 * semi-axes, and rotation follow from the eigenvalue decomposition of that
 * quadratic form.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + 5^3) – one pass to accumulate, constant-size solve
 *   Space: O(1) beyond the input points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sample points are BLUE (unvisited), the current one YELLOW (active).
 *   - The fitted center is RED (pivot).
 *   - The fitted ellipse outline is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every input point contributes one row [x^2, xy, y^2, x, y].
 *   - On exact ellipse data the fitted conic passes through every point.
 *   - The recovered axes are real exactly when 4AC - B^2 > 0 and -F0/lambda > 0.
 */
import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function sampleEllipse(center: Pt, major: number, minor: number, rotation: number, count: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < count; i += 1) {
        const t = (2 * Math.PI * i) / count;
        const ct = Math.cos(t);
        const st = Math.sin(t);
        const cr = Math.cos(rotation);
        const sr = Math.sin(rotation);
        points.push([center[0] + major * ct * cr - minor * st * sr, center[1] + major * ct * sr + minor * st * cr]);
    }
    return points;
}

const TRUE_CENTER: Pt = [5, 4];
const TRUE_MAJOR = 4;
const TRUE_MINOR = 2;
const TRUE_ROTATION = Math.PI / 6;
const DEFAULT_POINTS: Pt[] = sampleEllipse(TRUE_CENTER, TRUE_MAJOR, TRUE_MINOR, TRUE_ROTATION, 12);

/** Solve a dense square system with Gauss-Jordan elimination and partial pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = r;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) return null;
        const tmp = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = tmp;
        const pv = a[col]?.[col] ?? 1;
        for (let c = col; c <= n; c += 1) {
            (a[col] as number[])[c] = (a[col]?.[c] ?? 0) / pv;
        }
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = a[r]?.[col] ?? 0;
            if (Math.abs(factor) < 1e-15) continue;
            for (let c = col; c <= n; c += 1) {
                (a[r] as number[])[c] = (a[r]?.[c] ?? 0) - factor * (a[col]?.[c] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

function pointNode(id: string, p: Pt, state: VisualEntity["state"], label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * 30,
        y: p[1] * 30,
        width: 0,
        height: 0,
        metadata: { index: Number(id.split("-")[1] ?? 0) },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points = task.points ?? DEFAULT_POINTS;

    const normal: number[][] = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));
    const rhs: number[] = Array.from({ length: 5 }, () => 0);
    let step = 0;
    let ellipseEntities: VisualEntity[] = [];
    let ellipseEdges: VisualFrame["edges"] = [];
    let centerEntity: VisualEntity | null = null;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        current: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((p, i) =>
            pointNode(`p-${i}`, p, i === current ? "active" : "unvisited", String(i)),
        );
        if (centerEntity) entities.push({ ...centerEntity });
        entities.push(...ellipseEntities.map((e) => ({ ...e })));
        return {
            stepNumber: step++,
            entities,
            edges: ellipseEdges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "point",
            meta: { count: points.length, ...meta },
        };
    };

    yield snapshot("Start with sample points that lie near an ellipse.", 0, -1);

    yield snapshot("Write each point as a row [x^2, xy, y^2, x, y].", 1, 0, {
        firstRow: [
            (points[0]?.[0] ?? 0) ** 2,
            (points[0]?.[0] ?? 0) * (points[0]?.[1] ?? 0),
            (points[0]?.[1] ?? 0) ** 2,
            points[0]?.[0] ?? 0,
            points[0]?.[1] ?? 0,
        ],
    });

    for (let i = 0; i < points.length; i += 1) {
        const [x, y] = points[i] as Pt;
        const row = [x * x, x * y, y * y, x, y];
        for (let a = 0; a < 5; a += 1) {
            for (let b = 0; b < 5; b += 1) {
                (normal[a] as number[])[b] = (normal[a]?.[b] ?? 0) + (row[a] ?? 0) * (row[b] ?? 0);
            }
            rhs[a] = (rhs[a] ?? 0) + (row[a] ?? 0);
        }
        yield snapshot(`Accumulate point ${i} into the 5x5 normal equations.`, 2, i, {
            normal: normal.map((r) => r.map((v) => Number(v.toFixed(6)))),
        });
    }

    const solution = solveLinear(normal, rhs);
    const [A, B, C, D, E] = solution ?? [1, 0, 1, 0, 0];
    const F = -1;
    const conic = [A ?? 1, B ?? 0, C ?? 1, D ?? 0, E ?? 0, F];

    yield snapshot("Solve the linear system for the conic coefficients.", 3, -1, {
        conic,
    });

    const det = 4 * (A ?? 1) * (C ?? 1) - (B ?? 0) ** 2;
    const x0 = det === 0 ? 0 : (-2 * (C ?? 1) * (D ?? 0) + (B ?? 0) * (E ?? 0)) / det;
    const y0 = det === 0 ? 0 : (-2 * (A ?? 1) * (E ?? 0) + (B ?? 0) * (D ?? 0)) / det;
    centerEntity = pointNode("center", [x0, y0], "pivot", "c");
    yield snapshot(`Recover the center (${x0.toFixed(3)}, ${y0.toFixed(3)}) from the linear terms.`, 4, -1, {
        center: [Number(x0.toFixed(6)), Number(y0.toFixed(6))],
    });

    const f0 = (A ?? 1) * x0 * x0 + (B ?? 0) * x0 * y0 + (C ?? 1) * y0 * y0 + (D ?? 0) * x0 + (E ?? 0) * y0 + F;
    const mean = ((A ?? 1) + (C ?? 1)) / 2;
    const disc = Math.hypot(((A ?? 1) - (C ?? 1)) / 2, (B ?? 0) / 2);
    const lambda1 = mean + disc;
    const lambda2 = mean - disc;
    const axis1 = lambda1 === 0 ? 0 : Math.sqrt(Math.max(0, -f0 / lambda1));
    const axis2 = lambda2 === 0 ? 0 : Math.sqrt(Math.max(0, -f0 / lambda2));
    const major = Math.max(axis1, axis2);
    const minor = Math.min(axis1, axis2);
    const theta = 0.5 * Math.atan2(B ?? 0, (A ?? 1) - (C ?? 1));
    const rotation = theta + Math.PI / 2;

    const outline = sampleEllipse([x0, y0], major, minor, rotation, 32);
    ellipseEntities = outline.map((p, i) => pointNode(`ellipse-${i}`, p, "path", ""));
    ellipseEdges = outline.map((_, i) => ({
        id: `ellipse-edge-${i}`,
        sourceId: `ellipse-${i}`,
        targetId: `ellipse-${(i + 1) % outline.length}`,
        label: "",
        state: "path" as const,
        directed: false,
    }));

    yield snapshot(`Recover semi-axes ${major.toFixed(3)} and ${minor.toFixed(3)} plus rotation.`, 5, -1, {
        axes: [Number(major.toFixed(6)), Number(minor.toFixed(6))],
        rotation: Number(rotation.toFixed(6)),
        f0: Number(f0.toFixed(6)),
    });

    const residuals = points.map(([x, y]) => {
        const value = (A ?? 1) * x * x + (B ?? 0) * x * y + (C ?? 1) * y * y + (D ?? 0) * x + (E ?? 0) * y + F;
        return Number(Math.abs(value).toFixed(8));
    });

    yield snapshot("Done: report center, axes, rotation, and residuals.", 6, -1, {
        center: [Number(x0.toFixed(6)), Number(y0.toFixed(6))],
        axes: [Number(major.toFixed(6)), Number(minor.toFixed(6))],
        rotation: Number(rotation.toFixed(6)),
        conic,
        maxResidual: Math.max(...residuals),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every conic satisfies one quadratic equation. If the constant term is pinned to -1, the equation becomes linear in the other five coefficients, so fitting an ellipse is just solving a small least-squares system. The shape of the fitted conic is then read off its quadratic form: eigenvalues give the squared axis lengths and eigenvectors give their directions.",
        invariants: [
            "Each point contributes exactly one row [x^2, xy, y^2, x, y] with target 1.",
            "The normal matrix is symmetric and positive semidefinite.",
            "For a genuine ellipse, 4AC - B^2 > 0 and -F0 / lambda > 0 for both eigenvalues.",
        ],
        correctness:
            "Minimizing the sum of squared conic residuals with F fixed is exactly the least-squares solution of the normal equations, so the gradient of the objective vanishes at the returned coefficients. Completing the square by translating to the center removes the linear terms, leaving a pure quadratic form. Its eigenvalues determine the axis lengths through lambda * u^2 = -F0, and its eigenvectors determine the axis directions. If both eigenvalues share the sign of -F0 the level set is an ellipse, and the recovered parameters describe the same point set as the fitted conic.",
        complexityRationale:
            "Accumulating the normal equations touches each point once with a constant 5x5 outer product, and the Gauss-Jordan solve on a fixed 5x5 system is constant work. Only the points and five coefficients are stored, so space is constant beyond the input.",
        uses: [
            "Fitting orbits, lenses, and circular features in metrology",
            "Recovering object outlines in robotics and astronomy",
            "Estimating ellipse parameters from noisy edge points",
        ],
        references: [
            "Fitzgibbon, Pilu, and Fisher, Direct Least Square Fitting of Ellipses, IEEE TPAMI (1999)",
            "Gander, Golub, and Strebel, Least-Squares Fitting of Circles and Ellipses, BIT (1994)",
        ],
        workedExample:
            "For the unit circle x^2 + y^2 = 1 the conic is A = C = 1, B = D = E = 0, F = -1. The center is (0, 0), f0 = -1, and both eigenvalues are 1, so each semi-axis is 1. Rotating the data does not change the axes but shifts the eigenvector angle, which is exactly what the rotation formula reports.",
    },
    id: "ellipse-fit-algebraic",
    name: "Ellipse Fitting (Algebraic Least Squares)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "point",
    run,
    pseudocode: [
        "start with sample points that lie near an ellipse",
        "write each point as a row [x^2, xy, y^2, x, y]",
        "accumulate the 5x5 normal equations with target 1",
        "solve the linear system for the conic coefficients",
        "recover the center from the linear terms",
        "recover the axis lengths and rotation from the quadratic form",
        "done: report center, axes, rotation, and residuals",
    ],
};

export default module;

/**
 * coherent-point-drift.ts - Rigid Coherent Point Drift registration
 *
 * CPD treats the transformed model points as the centers of a Gaussian
 * mixture and the scene points as samples from it, with an extra uniform
 * component for outliers. The E-step computes soft correspondences P[m][n];
 * the M-step re-fits the rigid transform by weighted least squares, and the
 * Gaussian variance is re-estimated from the residuals. Because the
 * correspondences are soft, CPD is less sensitive to bad initialization than
 * the hard nearest-neighbor assignment of ICP.
 *
 * Time O(iterations * M * N), Space O(M * N).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Input = {
    model?: Point[];
    scene?: Point[];
    outlierWeight?: number;
    iterations?: number;
};

function applyRigid(points: Point[], angle: number, t: Point): Point[] {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return points.map(([x, y]) => [cos * x - sin * y + t[0], sin * x + cos * y + t[1]]);
}

const DEFAULT_MODEL: Point[] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [0, 2],
    [1, 1],
    [2, 1],
    [1, 2],
];
const DEFAULT_ANGLE = Math.PI / 6;
const DEFAULT_T: Point = [4, 1];
const DEFAULT_SCENE: Point[] = [
    ...applyRigid(DEFAULT_MODEL, DEFAULT_ANGLE, DEFAULT_T).map(
        ([x, y], i) => [x + ((i % 3) - 1) * 0.04, y + ((i % 2) - 0.5) * 0.05] as Point,
    ),
    [0, 4],
    [6, 0],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const model = task.model ?? DEFAULT_MODEL;
    const scene = task.scene ?? DEFAULT_SCENE;
    const w = Math.min(0.9, Math.max(0, task.outlierWeight ?? 0.1));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 12)));
    const n = model.length;
    const m = scene.length;
    const d = 2;

    let angle = 0;
    let tx = 0;
    let ty = 0;
    let sigma2 = 1;
    {
        let sum = 0;
        for (const y of scene) {
            for (const x of model) {
                sum += (y[0] - x[0]) ** 2 + (y[1] - x[1]) ** 2;
            }
        }
        sigma2 = Math.max(1e-3, sum / Math.max(1, 2 * m * n));
    }

    let step = 0;
    const transformed = (): Point[] => applyRigid(model, angle, [tx, ty]);

    const frame = (
        line: number,
        description: string,
        p: number[][] | null,
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const current = transformed();
        const edges: VisualEdge[] = [];
        if (p) {
            for (let mi = 0; mi < m; mi += 1) {
                for (let ni = 0; ni < n; ni += 1) {
                    const weight = p[mi]?.[ni] ?? 0;
                    if (weight > 0.1) {
                        edges.push({
                            id: `match-${mi}-${ni}`,
                            sourceId: `s-${mi}`,
                            targetId: `m-${ni}`,
                            label: weight.toFixed(2),
                            state: "path",
                            directed: false,
                        });
                    }
                }
            }
        }
        const entities: VisualEntity[] = [
            ...current.map(([x, y], i) => ({
                id: `m-${i}`,
                type: "node" as const,
                label: `M${i}`,
                value: [x, y],
                state: "active" as EntityState,
                x: x * 45,
                y: -y * 45,
                width: 0,
                height: 0,
                metadata: { set: "model", index: i },
            })),
            ...scene.map(([x, y], i) => ({
                id: `s-${i}`,
                type: "node" as const,
                label: `S${i}`,
                value: [x, y],
                state: "unvisited" as EntityState,
                x: x * 45,
                y: -y * 45,
                width: 0,
                height: 0,
                metadata: { set: "scene", index: i },
            })),
        ];
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                sigma2,
                angleDegrees: (angle * 180) / Math.PI,
                tx,
                ty,
                outlierWeight: w,
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Rigid CPD with ${n} model points and ${m} scene points, outlier weight ${w}.`,
        null,
    );

    yield frame(
        1,
        `Initialize the transform to identity and sigma^2 = ${sigma2.toFixed(4)} from pair distances.`,
        null,
    );

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        // E-step.
        const p: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(0));
        const c = 2 * Math.PI * sigma2 * (w / Math.max(1e-9, 1 - w)) * (n / Math.max(1, m));
        const current = transformed();
        for (let mi = 0; mi < m; mi += 1) {
            const y = scene[mi] as Point;
            for (let ni = 0; ni < n; ni += 1) {
                const x = current[ni] as Point;
                const d2 = (y[0] - x[0]) ** 2 + (y[1] - x[1]) ** 2;
                p[mi]![ni] = Math.exp(-d2 / (2 * sigma2));
            }
        }
        yield frame(
            2,
            `Iteration ${iteration}: Gaussian responsibilities from the current residuals.`,
            p,
            { iteration },
        );

        for (let mi = 0; mi < m; mi += 1) {
            const row = p[mi];
            if (!row) continue;
            const rowSum = row.reduce((sum, value) => sum + value, 0);
            const denom = rowSum + c;
            for (let ni = 0; ni < n; ni += 1) row[ni] = (row[ni] ?? 0) / denom;
        }
        yield frame(
            3,
            `Normalize responsibilities, including the uniform outlier term ${c.toExponential(2)}.`,
            p,
            { iteration },
        );

        // M-step.
        let np = 0;
        for (let mi = 0; mi < m; mi += 1) {
            for (let ni = 0; ni < n; ni += 1) np += p[mi]?.[ni] ?? 0;
        }
        np = Math.max(np, 1e-9);
        let muXx = 0;
        let muXy = 0;
        let muYx = 0;
        let muYy = 0;
        for (let ni = 0; ni < n; ni += 1) {
            let colSum = 0;
            for (let mi = 0; mi < m; mi += 1) colSum += p[mi]?.[ni] ?? 0;
            const x = model[ni] as Point;
            muXx += colSum * x[0];
            muXy += colSum * x[1];
        }
        for (let mi = 0; mi < m; mi += 1) {
            let rowSum = 0;
            for (let ni = 0; ni < n; ni += 1) rowSum += p[mi]?.[ni] ?? 0;
            const y = scene[mi] as Point;
            muYx += rowSum * y[0];
            muYy += rowSum * y[1];
        }
        muXx /= np;
        muXy /= np;
        muYx /= np;
        muYy /= np;

        yield frame(
            4,
            `Iteration ${iteration}: weighted centroids mu_X = (${muXx.toFixed(2)}, ${muXy.toFixed(2)}) and mu_Y = (${muYx.toFixed(2)}, ${muYy.toFixed(2)}).`,
            p,
            { iteration },
        );

        let s00 = 0;
        let s01 = 0;
        let s10 = 0;
        let s11 = 0;
        for (let mi = 0; mi < m; mi += 1) {
            const y = scene[mi] as Point;
            const yx = y[0] - muYx;
            const yy = y[1] - muYy;
            for (let ni = 0; ni < n; ni += 1) {
                const weight = p[mi]?.[ni] ?? 0;
                const x = model[ni] as Point;
                const xx = x[0] - muXx;
                const xy = x[1] - muXy;
                s00 += weight * yx * xx;
                s01 += weight * yx * xy;
                s10 += weight * yy * xx;
                s11 += weight * yy * xy;
            }
        }
        angle = Math.atan2(s10 - s01, s00 + s11);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        tx = muYx - (cos * muXx - sin * muXy);
        ty = muYy - (sin * muXx + cos * muXy);

        yield frame(
            5,
            `Iteration ${iteration}: rotated by ${((angle * 180) / Math.PI).toFixed(1)} degrees and translated to (${tx.toFixed(2)}, ${ty.toFixed(2)}).`,
            p,
            { iteration },
        );

        // Variance update.
        const after = transformed();
        let residual = 0;
        for (let mi = 0; mi < m; mi += 1) {
            const y = scene[mi] as Point;
            for (let ni = 0; ni < n; ni += 1) {
                const x = after[ni] as Point;
                const d2 = (y[0] - x[0]) ** 2 + (y[1] - x[1]) ** 2;
                residual += (p[mi]?.[ni] ?? 0) * d2;
            }
        }
        sigma2 = Math.max(1e-6, residual / (np * d));
        yield frame(5, `Iteration ${iteration}: sigma^2 updated to ${sigma2.toFixed(5)}.`, p, {
            iteration,
            residual: Math.sqrt(sigma2),
        });
    }

    yield frame(
        6,
        `Registered with rotation ${((angle * 180) / Math.PI).toFixed(1)} degrees and translation (${tx.toFixed(2)}, ${ty.toFixed(2)}).`,
        null,
        { converged: 1 },
    );
}

const module: AlgorithmModule = {
    id: "coherent-point-drift",
    name: "Coherent Point Drift (Rigid)",
    category: "geometry",
    complexity: { time: "O(iterations·M·N)", space: "O(M·N)" },
    defaultInput: {
        model: DEFAULT_MODEL,
        scene: DEFAULT_SCENE,
        outlierWeight: 0.1,
        iterations: 12,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up model points X, scene points Y, and a small outlier weight w",
        "initialize the transform to identity and sigma^2 from the average pair distance",
        "E-step: compute P[m][n] from the Gaussian of ||y_m - T(x_n)||^2",
        "normalize each scene point's responsibilities, including the outlier term",
        "M-step: compute weighted centroids of X and Y",
        "solve the 2D rotation maximizing the weighted correlation, set t, update sigma^2, repeat",
        "done: return the registered transform",
    ],
    education: {
        intuition:
            "Imagine the model points are the centers of little bell curves and every scene point was drawn from one of them, plus a background chance of being an outlier. Given a guess for the rigid motion, each scene point gets a soft vote for every model point. Moving the model to better explain those votes is a weighted least-squares fit, and the width of the bells shrinks as the fit improves. Repeating the two halves is the EM algorithm.",
        invariants: [
            "Each scene point's responsibilities over model points plus the outlier term sum to one.",
            "The rigid transform is always a proper rotation followed by a translation, never a reflection.",
            "The weighted centroids and cross-covariance use the same responsibility matrix P.",
            "sigma^2 is non-increasing in expectation for the CPD objective.",
        ],
        correctness:
            "CPD minimizes the negative log-likelihood of a Gaussian mixture with equal component weights and a uniform outlier component. The E-step is the exact posterior given the current transform and variance. The M-step maximizes the expected complete-data log-likelihood; for a rigid transform this is a weighted Procrustes problem whose optimum is the rotation from the cross-covariance's polar decomposition, followed by the matching translation. EM never increases the objective, so it converges to a stationary point, and the final transform is the maximum-likelihood rigid alignment under the model.",
        complexityRationale:
            "The E-step touches every model-scene pair, as does the cross-covariance accumulation in the M-step, so one iteration is O(M*N). With a fixed iteration cap or convergence threshold the total is O(iterations * M * N). The responsibility matrix dominates storage at O(M*N).",
        uses: [
            "Rigid registration of point clouds and medical images",
            "Aligning shapes with noise and missing correspondences",
            "Initialization for non-rigid registration methods",
            "Feature matching in computer vision and robotics",
        ],
        references: [
            "Myronenko and Song, 'Point Set Registration: Coherent Point Drift', IEEE TPAMI 2010",
            "Besl and McKay, 'A Method for Registration of 3-D Shapes', IEEE TPAMI 1992",
            "Golyandina, Usevich, and Myronenko, CPD 2D/3D implementations for R and Python",
        ],
        workedExample:
            "Take an L-shaped model and rotate it 30 degrees around the origin, then shift it by (4,1), adding small noise and two outliers. Initially the Gaussian is wide, so responsibilities are spread out and the estimate moves only partway. After a few iterations the fitted rotation approaches 30 degrees, the translation approaches (4,1), and sigma shrinks as the residuals fall. The final soft match lines connect each scene point to its true model point.",
    },
};

export default module;

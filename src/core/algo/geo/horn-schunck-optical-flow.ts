/**
 * horn-schunck-optical-flow.ts – Variational dense optical flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Estimate a dense motion field (u, v) between two frames by minimizing
 * brightness constancy plus a smoothness penalty. The Euler-Lagrange equations
 * give an implicit fixed point: each flow vector is the average of its four
 * neighbors, corrected by the residual of the linearized brightness equation.
 * Gauss-Seidel style iterations propagate motion across flat regions that a
 * local method such as Lucas-Kanade cannot resolve.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * rows * cols) – constant work per pixel per sweep
 *   Space: O(rows * cols) for Ix, Iy, It, u, and v
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell shows the horizontal flow u rounded to one decimal.
 *   - Strong flow is CYAN (highlight); mild flow is BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A constant image pair has zero gradients and therefore zero flow.
 *   - A rightward-shifted texture produces a positive mean u.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BASE: number[][] = [
    [0, 0, 255, 255, 0, 0, 255, 255],
    [0, 0, 255, 255, 0, 0, 255, 255],
    [255, 255, 0, 0, 255, 255, 0, 0],
    [255, 255, 0, 0, 255, 255, 0, 0],
    [0, 0, 255, 255, 0, 0, 255, 255],
    [0, 0, 255, 255, 0, 0, 255, 255],
    [255, 255, 0, 0, 255, 255, 0, 0],
    [255, 255, 0, 0, 255, 255, 0, 0],
];

const SHIFTED: number[][] = BASE.map((row) =>
    row.map((_, c) => (c === 0 ? (row[0] ?? 0) : (row[c - 1] ?? 0))),
);

function grid(rows: number, cols: number, value: number): number[][] {
    return Array.from({ length: rows }, () => Array.from({ length: cols }, () => value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            frame1?: number[][];
            frame2?: number[][];
            alpha?: number;
            iterations?: number;
        } | null) ?? {};
    const frame1 = task.frame1 ?? BASE;
    const frame2 = task.frame2 ?? SHIFTED;
    const alpha = Math.max(task.alpha ?? 1, 0.01);
    const iterations = Math.min(Math.max(Math.floor(task.iterations ?? 6), 1), 200);
    const rows = frame1.length;
    const cols = frame1[0]?.length ?? 0;

    const sample = (image: number[][], r: number, c: number): number => {
        const rr = Math.min(Math.max(r, 0), image.length - 1);
        const row = image[rr] ?? [];
        const cc = Math.min(Math.max(c, 0), row.length - 1);
        return row[cc] ?? 0;
    };

    const intensity = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (sample(frame1, r, c) + sample(frame2, r, c)) / 2),
    );
    const ix = grid(rows, cols, 0);
    const iy = grid(rows, cols, 0);
    const it = grid(rows, cols, 0);
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            (ix[r] as number[])[c] =
                (sample(intensity, r, c + 1) - sample(intensity, r, c - 1)) / 2;
            (iy[r] as number[])[c] =
                (sample(intensity, r + 1, c) - sample(intensity, r - 1, c)) / 2;
            (it[r] as number[])[c] = sample(frame2, r, c) - sample(frame1, r, c);
        }
    }
    let u = grid(rows, cols, 0);
    let v = grid(rows, cols, 0);
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const uu = u[r]?.[c] ?? 0;
                const vv = v[r]?.[c] ?? 0;
                const magnitude = Math.hypot(uu, vv);
                const state: EntityState =
                    magnitude > 1 ? "highlight" : magnitude > 0.2 ? "visited" : "unvisited";
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: uu.toFixed(1),
                    value: magnitude,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: r,
                        col: c,
                        u: Number(uu.toFixed(6)),
                        v: Number(vv.toFixed(6)),
                        magnitude: Number(magnitude.toFixed(6)),
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows, cols, alpha, ...meta },
        };
    };

    yield snapshot(
        `Prepare a ${rows}x${cols} frame pair with smoothing weight alpha = ${alpha}.`,
        0,
    );
    yield snapshot(`Compute Ix, Iy by central differences and It = I2 - I1.`, 1, {
        maxGradient: Number(
            Math.max(
                ...ix
                    .flat()
                    .map((value, index) => Math.abs(value) + Math.abs(iy.flat()[index] ?? 0)),
            ).toFixed(4),
        ),
    });
    yield snapshot(`Initialize the flow field u = v = 0.`, 2);
    if (rows === 0 || cols === 0) {
        yield snapshot("Empty image – no pixels to process.", 2);
        return;
    }

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const nextU = grid(rows, cols, 0);
        const nextV = grid(rows, cols, 0);
        let residual = 0;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const uAvg =
                    (sample(u, r - 1, c) +
                        sample(u, r + 1, c) +
                        sample(u, r, c - 1) +
                        sample(u, r, c + 1)) /
                    4;
                const vAvg =
                    (sample(v, r - 1, c) +
                        sample(v, r + 1, c) +
                        sample(v, r, c - 1) +
                        sample(v, r, c + 1)) /
                    4;
                const gx = ix[r]?.[c] ?? 0;
                const gy = iy[r]?.[c] ?? 0;
                const gt = it[r]?.[c] ?? 0;
                const denominator = alpha * alpha + gx * gx + gy * gy;
                const correction = (gx * uAvg + gy * vAvg + gt) / denominator;
                (nextU[r] as number[])[c] = uAvg - gx * correction;
                (nextV[r] as number[])[c] = vAvg - gy * correction;
                residual += Math.abs(
                    gx * (uAvg - gx * correction) + gy * (vAvg - gy * correction) + gt,
                );
            }
        }
        const meanU = nextU.flat().reduce((a, b) => a + b, 0) / (rows * cols);
        const meanV = nextV.flat().reduce((a, b) => a + b, 0) / (rows * cols);
        yield snapshot(
            `Iteration ${iteration}: replace u and v by their four-neighbor averages.`,
            3,
            {
                iteration,
                meanU: Number(meanU.toFixed(4)),
            },
        );
        u = nextU;
        yield snapshot(
            `Iteration ${iteration}: apply the u correction from the brightness residual.`,
            4,
            {
                iteration,
                meanU: Number(meanU.toFixed(4)),
            },
        );
        v = nextV;
        yield snapshot(
            `Iteration ${iteration}: apply the v correction from the brightness residual.`,
            5,
            {
                iteration,
                meanV: Number(meanV.toFixed(4)),
            },
        );
        yield snapshot(
            `Iteration ${iteration}: mean residual ${(residual / (rows * cols)).toFixed(4)}.`,
            6,
            {
                iteration,
                residual: Number((residual / (rows * cols)).toFixed(4)),
            },
        );
    }

    yield snapshot(`Flow field finished after ${iterations} iteration(s).`, 7, {
        iterations,
        meanU: Number((u.flat().reduce((a, b) => a + b, 0) / (rows * cols)).toFixed(4)),
        meanV: Number((v.flat().reduce((a, b) => a + b, 0) / (rows * cols)).toFixed(4)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Brightness is assumed constant along a motion path, so a pixel that got brighter must have moved toward darker content. That single equation is underdetermined, but neighboring pixels should move together, so the flow field is also penalized for being rough. Iteratively averaging with the neighbors and then correcting against the brightness residual spreads reliable motion estimates into flat, textureless regions.",
        invariants: [
            "The flow field is fully dense: every pixel has a u and a v.",
            "Each update is a convex blend of the neighbor average and a residual correction.",
            "A zero-gradient image pair leaves the flow unchanged at zero.",
        ],
        correctness:
            "The iterations descend the discretized Horn-Schunck energy, whose data term is the linearized brightness constancy and whose smoothness term is the squared gradient of the flow. At a fixed point the Euler-Lagrange equations are satisfied, so the residual is orthogonal to the local gradient and the flow is smooth. The linearization is accurate only for small displacement, which is why the algorithm is usually embedded in a coarse-to-fine pyramid.",
        complexityRationale:
            "Each sweep touches every pixel a constant number of times, so one iteration is O(rows * cols) and the total is O(iterations * rows * cols). Five full-resolution buffers dominate the memory.",
        uses: [
            "Motion estimation for video compression and stabilization",
            "Computing dense correspondences for medical image registration",
            "Initializing flow for more accurate variational methods",
        ],
        references: [
            "Horn and Schunck, Determining Optical Flow, Artificial Intelligence 17 (1981)",
            "Baker et al., A Database and Evaluation Methodology for Optical Flow, IJCV (2011)",
        ],
        workedExample:
            "A vertical stripe pattern shifted one pixel to the right has It = I2 - I1 roughly equal to -Ix. With u = v = 0 and alpha = 1, the first update gives u = -Ix * It / (1 + Ix^2 + Iy^2) ≈ Ix^2 / (1 + Ix^2), a positive horizontal flow close to one where the gradient is strong.",
    },
    id: "horn-schunck-optical-flow",
    name: "Horn-Schunck Optical Flow",
    category: "geometry",
    complexity: { time: "O(iterations * rows * cols)", space: "O(rows * cols)" },
    defaultInput: { frame1: BASE, frame2: SHIFTED, alpha: 1, iterations: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "form the average image I from the two frames",
        "compute Ix, Iy by central differences and It = I2 - I1",
        "initialize the flow field u = v = 0",
        "replace u and v by the average of their four neighbors",
        "u <- u_avg - Ix (Ix u_avg + Iy v_avg + It) / (alpha^2 + Ix^2 + Iy^2)",
        "v <- v_avg - Iy (Ix u_avg + Iy v_avg + It) / (alpha^2 + Ix^2 + Iy^2)",
        "repeat until the residual stops shrinking or iterations run out",
        "done: report the dense flow field",
    ],
};

export default module;

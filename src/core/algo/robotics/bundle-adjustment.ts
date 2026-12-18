/**
 * bundle-adjustment.ts - Bundle Adjustment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given camera poses, 2D points, and noisy 2D observations of the points in the
 * cameras, bundle adjustment finds the poses and points that minimize the total
 * reprojection error. Writing the prediction of point j in camera i as
 *
 *   zhat_ij = R(-theta_i) (p_j - c_i)
 *
 * the residual is r_ij = zhat_ij - z_ij and the cost is the sum of squared
 * residuals. The Levenberg-Marquardt loop linearizes the residuals,
 *
 *   (J^T J + lambda · diag(J^T J)) delta = -J^T r
 *
 * solves for delta, and accepts the update only when it lowers the cost. The
 * first camera is held fixed because a global translation and rotation leave
 * every residual unchanged (the gauge freedom). The Jacobian is assembled by
 * finite differences so the update stays correct for the nonlinear rotation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I · M · K^2) for I iterations, M residuals, and K parameters
 *   Space: O(M · K) for the Jacobian
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per residual component; rows are observations, columns are
 *     the x and y residual.
 *   - The largest residual is YELLOW (comparing); the rest are BLUE (visited).
 *   - meta carries the cost, the pose and point estimates, the damping, and the
 *     convergence flag.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Camera {
    x: number;
    y: number;
    theta: number;
}

interface Point {
    x: number;
    y: number;
}

interface Observation {
    camera: number;
    point: number;
    z: [number, number];
}

const TRUE_CAMERAS: Camera[] = [
    { x: 0, y: 0, theta: 0 },
    { x: 3, y: 0.5, theta: 0.3 },
];
const TRUE_POINTS: Point[] = [
    { x: 1, y: 1 },
    { x: 2, y: -1 },
    { x: 4, y: 2 },
];
const INIT_CAMERAS: Camera[] = [
    { x: 0, y: 0, theta: 0 },
    { x: 2.5, y: 0.8, theta: 0.15 },
];
const INIT_POINTS: Point[] = [
    { x: 1.2, y: 0.8 },
    { x: 1.8, y: -1.3 },
    { x: 4.2, y: 1.7 },
];

function project(camera: Camera, point: Point): [number, number] {
    const dx = point.x - camera.x;
    const dy = point.y - camera.y;
    const cos = Math.cos(camera.theta);
    const sin = Math.sin(camera.theta);
    return [cos * dx + sin * dy, -sin * dx + cos * dy];
}

function buildObservations(): Observation[] {
    const observations: Observation[] = [];
    for (let camera = 0; camera < TRUE_CAMERAS.length; camera += 1) {
        for (let point = 0; point < TRUE_POINTS.length; point += 1) {
            const z = project(TRUE_CAMERAS[camera] as Camera, TRUE_POINTS[point] as Point);
            observations.push({
                camera,
                point,
                z: [Number(z[0].toFixed(6)), Number(z[1].toFixed(6))],
            });
        }
    }
    return observations;
}

const DEFAULT_OBSERVATIONS = buildObservations();

function normalize(input: unknown): {
    cameras: Camera[];
    points: Point[];
    observations: Observation[];
} {
    const task =
        (input as { cameras?: unknown; points?: unknown; observations?: unknown } | null) ?? {};
    const cameras: Camera[] = [];
    if (Array.isArray(task.cameras)) {
        for (const entry of task.cameras) {
            const camera = entry as Partial<Camera>;
            if (!Number.isFinite(camera.x) || !Number.isFinite(camera.y)) continue;
            cameras.push({
                x: Number(camera.x),
                y: Number(camera.y),
                theta: Number(camera.theta) || 0,
            });
            if (cameras.length >= 4) break;
        }
    }
    const points: Point[] = [];
    if (Array.isArray(task.points)) {
        for (const entry of task.points) {
            const point = entry as Partial<Point>;
            if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
            points.push({ x: Number(point.x), y: Number(point.y) });
            if (points.length >= 6) break;
        }
    }
    const observations: Observation[] = [];
    if (Array.isArray(task.observations)) {
        for (const entry of task.observations) {
            const observation = entry as { camera?: unknown; point?: unknown; z?: unknown };
            const camera = Number(observation.camera);
            const point = Number(observation.point);
            const z = observation.z;
            if (
                !Number.isInteger(camera) ||
                !Number.isInteger(point) ||
                !Array.isArray(z) ||
                z.length < 2
            )
                continue;
            if (camera < 0 || camera >= cameras.length || point < 0 || point >= points.length)
                continue;
            observations.push({ camera, point, z: [Number(z[0]) || 0, Number(z[1]) || 0] });
        }
    }
    if (cameras.length >= 2 && points.length >= 1 && observations.length >= 1) {
        return { cameras, points, observations };
    }
    return {
        cameras: INIT_CAMERAS.map((camera) => ({ ...camera })),
        points: INIT_POINTS.map((point) => ({ ...point })),
        observations: DEFAULT_OBSERVATIONS.map((observation) => ({
            ...observation,
            z: [...observation.z] as [number, number],
        })),
    };
}

const round5 = (value: number): number => Number(value.toFixed(5));

function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, index) => [...row, rhs[index] as number]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        if (Math.abs(a[pivot]![col]!) < 1e-12) return null;
        [a[col], a[pivot]] = [a[pivot] as number[], a[col] as number[]];
        for (let row = col + 1; row < n; row += 1) {
            const factor = a[row]![col]! / a[col]![col]!;
            for (let k = col; k <= n; k += 1) a[row]![k] = a[row]![k]! - factor * a[col]![k]!;
        }
    }
    const solution = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]![n]!;
        for (let col = row + 1; col < n; col += 1) sum -= a[row]![col]! * solution[col]!;
        solution[row] = sum / a[row]![row]!;
    }
    return solution;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { cameras, points, observations } = normalize(input);
    const cameraCount = cameras.length;
    const pointCount = points.length;
    const parameterCount = 3 * (cameraCount - 1) + 2 * pointCount;
    const residualCount = observations.length * 2;
    let lambda = 1e-3;
    let iteration = 0;
    let cost = 0;
    let converged = false;
    let step = 0;

    const pack = (): number[] => {
        const values: number[] = [];
        for (let camera = 1; camera < cameraCount; camera += 1) {
            values.push(cameras[camera]!.x, cameras[camera]!.y, cameras[camera]!.theta);
        }
        for (const point of points) values.push(point.x, point.y);
        return values;
    };

    const unpack = (values: number[]): void => {
        let cursor = 0;
        for (let camera = 1; camera < cameraCount; camera += 1) {
            cameras[camera] = {
                x: values[cursor]!,
                y: values[cursor + 1]!,
                theta: values[cursor + 2]!,
            };
            cursor += 3;
        }
        for (let point = 0; point < pointCount; point += 1) {
            points[point] = { x: values[cursor]!, y: values[cursor + 1]! };
            cursor += 2;
        }
    };

    const residuals = (): number[] => {
        const values: number[] = [];
        for (const observation of observations) {
            const predicted = project(
                cameras[observation.camera] as Camera,
                points[observation.point] as Point,
            );
            values.push(predicted[0] - observation.z[0], predicted[1] - observation.z[1]);
        }
        return values;
    };

    const costOf = (values: number[]): number =>
        values.reduce((sum, value) => sum + value * value, 0);

    const jacobian = (base: number[]): number[][] => {
        const eps = 1e-6;
        const columns: number[][] = [];
        const saved = [...pack()];
        for (let parameter = 0; parameter < parameterCount; parameter += 1) {
            const probe = [...saved];
            probe[parameter] = probe[parameter]! + eps;
            unpack(probe);
            const shifted = residuals();
            columns.push(shifted.map((value, index) => (value - base[index]!) / eps));
        }
        unpack(saved);
        return columns;
    };

    let current = residuals();
    cost = costOf(current);

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        let worst = 0;
        for (let index = 1; index < current.length; index += 1) {
            if (Math.abs(current[index]!) > Math.abs(current[worst]!)) worst = index;
        }
        const entities: VisualEntity[] = [];
        observations.forEach((_observation, row) => {
            for (let col = 0; col < 2; col += 1) {
                const index = row * 2 + col;
                let state: EntityState = "visited";
                if (index === worst) state = "comparing";
                if (converged) state = "sorted";
                entities.push({
                    id: `res-${row}-${col}`,
                    type: "cell",
                    label: (current[index] ?? 0).toFixed(4),
                    value: round5(current[index] ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: observations.length,
                cols: 2,
                iteration,
                lambda: round5(lambda),
                cost: round5(cost),
                converged,
                cameras: cameras.map((camera) => ({
                    x: round5(camera.x),
                    y: round5(camera.y),
                    theta: round5(camera.theta),
                })),
                points: points.map((point) => ({ x: round5(point.x), y: round5(point.y) })),
                parameters: parameterCount,
                residuals: residualCount,
                ...extra,
            },
        };
    };

    yield frame(
        `${cameraCount} camera(s), ${pointCount} point(s), ${observations.length} observation(s); optimize ${parameterCount} parameters against ${residualCount} residuals.`,
        0,
    );

    cost = costOf(current);
    const maxIterations = 10;
    while (iteration < maxIterations && !converged) {
        iteration += 1;
        current = residuals();
        const residualNorm = Math.sqrt(costOf(current));
        yield frame(
            `Iteration ${iteration}: residual norm ${round5(residualNorm)}, cost ${round5(costOf(current))}.`,
            1,
            {
                residualNorm: round5(residualNorm),
            },
        );

        const columns = jacobian(current);
        yield frame(
            `Assembled the ${residualCount} x ${parameterCount} Jacobian by finite differences.`,
            2,
            {
                jacobian: `[${residualCount} x ${parameterCount}]`,
            },
        );

        const normal: number[][] = Array.from({ length: parameterCount }, () =>
            new Array<number>(parameterCount).fill(0),
        );
        const rhs = new Array<number>(parameterCount).fill(0);
        for (let row = 0; row < residualCount; row += 1) {
            for (let left = 0; left < parameterCount; left += 1) {
                rhs[left] = rhs[left]! - columns[left]![row]! * current[row]!;
                for (let right = 0; right < parameterCount; right += 1) {
                    normal[left]![right] =
                        normal[left]![right]! + columns[left]![row]! * columns[right]![row]!;
                }
            }
        }
        for (let diagonal = 0; diagonal < parameterCount; diagonal += 1) {
            normal[diagonal]![diagonal] =
                normal[diagonal]![diagonal]! + lambda * (normal[diagonal]![diagonal]! + 1e-3);
        }
        const delta = solveLinear(normal, rhs);
        yield frame(
            delta
                ? `Solved the damped normal equations for a step of length ${round5(Math.hypot(...delta))}.`
                : "The normal equations are singular; stop here.",
            3,
            { stepLength: delta ? round5(Math.hypot(...delta)) : 0 },
        );
        if (!delta) break;

        const savedParameters = pack();
        const savedCost = cost;
        unpack(savedParameters.map((value, index) => value + delta[index]!));
        const candidate = residuals();
        const candidateCost = costOf(candidate);
        current = candidate;
        yield frame(
            `Applied the step: candidate cost ${round5(candidateCost)} versus ${round5(savedCost)}.`,
            4,
            {
                candidateCost: round5(candidateCost),
            },
        );

        if (candidateCost < savedCost) {
            cost = candidateCost;
            lambda = Math.max(1e-9, lambda / 2);
            converged = Math.abs(savedCost - cost) < 1e-12 || cost < 1e-12;
        } else {
            unpack(savedParameters);
            current = residuals();
            lambda *= 4;
        }
        yield frame(
            converged
                ? `Cost settled at ${round5(cost)}: converge.`
                : `Cost ${round5(cost)} with damping ${round5(lambda)}: continue.`,
            5,
            { converged, damping: round5(lambda) },
        );
    }

    current = residuals();
    yield frame(
        `Done after ${iteration} iteration(s): cost ${round5(cost)}, reprojection error ${round5(Math.sqrt(cost))}.`,
        6,
        { finalCost: round5(cost) },
    );
}

const module: AlgorithmModule = {
    id: "bundle-adjustment",
    name: "Bundle Adjustment",
    category: "robotics",
    complexity: { time: "O(I · M · K^2)", space: "O(M · K)" },
    defaultInput: {
        cameras: INIT_CAMERAS,
        points: INIT_POINTS,
        observations: DEFAULT_OBSERVATIONS,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the cameras, the points, and the 2D observations",
        "for each observation, predict the projection and form the residual",
        "assemble the Jacobian of the residuals by finite differences",
        "solve (J^T J + lambda I) delta = -J^T r",
        "update the camera poses and point positions by delta",
        "if the cost barely changed, stop; else adjust lambda and repeat",
        "done: report the final poses, points, and reprojection error",
    ],
    education: {
        intuition:
            "A camera sees a point at a position that depends on both where the camera is and where the point is, so every observation couples two unknowns. Bundle adjustment treats the whole set at once: it nudges poses and points together to reduce all the reprojection errors simultaneously, which is far better than fitting each separately. The damping term keeps the step short when the problem is curved, and accepting only cost-lowering steps guarantees monotone progress.",
        invariants: [
            "The cost never increases across accepted iterations.",
            "Moving every camera and point by the same translation and rotation leaves all residuals unchanged, which is why one pose is fixed.",
            "Each residual is a smooth function of the parameters, so the finite-difference Jacobian matches the analytic one as the step shrinks.",
            "At a stationary point the gradient J^T r is zero and the update vanishes.",
        ],
        correctness:
            "Levenberg-Marquardt minimizes the local quadratic model of the cost; when the candidate lowers the true cost it is accepted and the damping is reduced, otherwise it is rejected and the damping grows, so the sequence of accepted costs is decreasing and bounded below, hence converges. With exact, noise-free observations the global minimum is zero, attained at the true configuration. The gauge freedom means the minimum is a manifold, and pinning camera 0 selects one representative. The test generates observations from a known configuration, runs the optimizer from a perturbed start, and checks that the cost drops, that the final reprojection error is near zero, and that the recovered poses and points approach the truth.",
        complexityRationale:
            "Each iteration forms M residuals, builds a K-column Jacobian by M evaluations per column, and solves a K x K system in O(K^3) or, using the normal equations, O(M * K^2). With I iterations the time is O(I * M * K^2), and the Jacobian dominates the space at O(M * K).",
        uses: [
            "Structure-from-motion and visual SLAM map refinement",
            "Photogrammetry and 3D reconstruction from photographs",
            "Calibrating multi-camera and LiDAR-camera rigs",
            "Fitting large sensor-network localization models",
        ],
        references: [
            "B. Triggs, P. McLauchlan, R. Hartley, A. Fitzgibbon, 'Bundle adjustment - a modern synthesis', Vision Algorithms, 1999",
            "R. Hartley and A. Zisserman, Multiple View Geometry in Computer Vision, Chapter 18",
            "J. Nocedal and S. Wright, Numerical Optimization, Chapter 4 on least squares",
            "M. Lourakis and A. Argyros, 'SBA: a software package for generic sparse bundle adjustment', ACM Transactions on Mathematical Software, 2009",
        ],
        workedExample:
            "Two cameras observe three points, giving six 2D observations and twelve residual components. With camera 0 fixed, the unknowns are the pose of camera 1 (three numbers) and the three points (two numbers each), nine in total. Starting from perturbed estimates the cost is well above zero; after a few damped Gauss-Newton steps the residuals collapse toward zero and the estimates of camera 1 and the points approach their true values.",
    },
};

export default module;

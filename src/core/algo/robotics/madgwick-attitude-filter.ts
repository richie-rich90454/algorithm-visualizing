/**
 * madgwick-attitude-filter.ts - Madgwick Attitude Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An inertial measurement unit reports angular velocity from the gyroscope and
 * a gravity direction from the accelerometer. Integrating the gyroscope alone
 * drifts; the accelerometer alone is noisy and cannot observe yaw. Madgwick's
 * filter fuses them by descending the gradient of a quaternion objective:
 *
 *   f(q)  = gravity direction(q) - accel
 *   qDot  = 1/2 q (x) [0, gyro] - beta · normalize(J^T f)
 *   q    <- normalize(q + qDot · dt)
 *
 * The gyroscope term predicts, and the gradient term pulls the predicted
 * gravity toward the measured one with gain beta.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T integration steps, each a constant amount of work
 *   Space: O(T) for the rendered quaternion history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per step, four columns for w, x, y, z.
 *   - The current step is YELLOW (comparing); completed steps are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    gyro?: unknown;
    accel?: unknown;
    beta?: unknown;
    dt?: unknown;
    steps?: unknown;
}

const DEFAULT_GYRO = [0.1, 0.2, -0.1];
const DEFAULT_ACCEL = [0, 0, 1];
const DEFAULT_BETA = 0.1;
const DEFAULT_DT = 0.01;
const DEFAULT_STEPS = 12;

type Quaternion = [number, number, number, number];

function vector(value: unknown, fallback: number[], size: number): number[] {
    if (!Array.isArray(value)) return [...fallback];
    const numbers = value.map(Number).filter((entry) => Number.isFinite(entry));
    while (numbers.length < size) numbers.push(fallback[numbers.length] ?? 0);
    return numbers.slice(0, size);
}

function normalizeQuaternion(q: Quaternion): Quaternion {
    const norm = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / norm, q[1] / norm, q[2] / norm, q[3] / norm];
}

/** Gravity direction predicted by q, in the same convention as the accelerometer. */
function gravityDirection(q: Quaternion): [number, number, number] {
    const [w, x, y, z] = q;
    return [2 * (x * z - w * y), 2 * (w * x + y * z), 2 * (0.5 - x * x - y * y)];
}

function jacobian(q: Quaternion): number[][] {
    const [w, x, y, z] = q;
    return [
        [-2 * y, 2 * z, -2 * w, 2 * x],
        [2 * x, 2 * w, 2 * z, 2 * y],
        [0, -4 * x, -4 * y, 0],
    ];
}

function euler(q: Quaternion): { roll: number; pitch: number; yaw: number } {
    const [w, x, y, z] = q;
    const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
    const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (w * y - z * x))));
    const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
    return { roll, pitch, yaw };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const gyro = vector(task.gyro, DEFAULT_GYRO, 3);
    const rawAccel = vector(task.accel, DEFAULT_ACCEL, 3);
    const beta = Number.isFinite(Number(task.beta)) ? Math.max(0, Number(task.beta)) : DEFAULT_BETA;
    const dt = Number.isFinite(Number(task.dt))
        ? Math.max(1e-4, Math.min(0.1, Number(task.dt)))
        : DEFAULT_DT;
    const steps = Number.isFinite(Number(task.steps))
        ? Math.round(Math.max(1, Math.min(40, Number(task.steps))))
        : DEFAULT_STEPS;
    const accelNorm = Math.hypot(rawAccel[0]!, rawAccel[1]!, rawAccel[2]!);
    const accel = accelNorm > 1e-9 ? rawAccel.map((value) => value / accelNorm) : [0, 0, 0];

    let q: Quaternion = [1, 0, 0, 0];
    const history: Quaternion[] = [[...q] as Quaternion];
    let stepIndex = 0;
    let f: [number, number, number] = [0, 0, 0];
    let gradient: Quaternion = [0, 0, 0, 0];
    let gyroDot: Quaternion = [0, 0, 0, 0];
    let qDot: Quaternion = [0, 0, 0, 0];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row <= steps; row += 1) {
            const value = history[row];
            for (let col = 0; col < 4; col += 1) {
                const state: EntityState = !value
                    ? "unvisited"
                    : row === stepIndex
                      ? "comparing"
                      : row < stepIndex
                        ? "sorted"
                        : "idle";
                entities.push({
                    id: `q-${row}-${col}`,
                    type: "cell",
                    label: value ? value[col]!.toFixed(4) : "-",
                    value: value ? value[col]! : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, component: ["w", "x", "y", "z"][col] ?? "w" },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                gyro: [...gyro],
                accel: [...accel],
                beta,
                dt,
                steps,
                stepIndex,
                quaternion: [...q],
                history: history.map((entry) => [...entry]),
                f: [...f],
                gradient: [...gradient],
                qDot: [...qDot],
                euler: euler(q),
                ...extra,
            },
        };
    };

    yield frame(
        `Read gyro (${gyro.join(", ")}) rad/s, accel (${rawAccel.join(", ")}), beta ${beta}, dt ${dt}, ${steps} step(s).`,
        0,
    );

    q = normalizeQuaternion(q);
    yield frame(
        `Normalize accel to (${accel.map((value) => value.toFixed(3)).join(", ")}) and start from q = [1, 0, 0, 0].`,
        1,
    );

    for (let s = 0; s < steps; s += 1) {
        stepIndex = s + 1;
        yield frame(`Step ${s + 1} of ${steps}.`, 2);

        const gravity = gravityDirection(q);
        f = [gravity[0] - accel[0]!, gravity[1] - accel[1]!, gravity[2] - accel[2]!];
        yield frame(
            `f = gravity(q) - accel = (${f.map((value) => value.toFixed(4)).join(", ")}).`,
            2,
        );

        const J = jacobian(q);
        yield frame(
            `J is the 3x4 Jacobian of gravity(q); its first row is (${J[0]!.map((value) => value.toFixed(2)).join(", ")}).`,
            2,
        );

        gradient = [
            J[0]![0]! * f[0] + J[1]![0]! * f[1] + J[2]![0]! * f[2],
            J[0]![1]! * f[0] + J[1]![1]! * f[1] + J[2]![1]! * f[2],
            J[0]![2]! * f[0] + J[1]![2]! * f[1] + J[2]![2]! * f[2],
            J[0]![3]! * f[0] + J[1]![3]! * f[1] + J[2]![3]! * f[2],
        ];
        const gradientNorm = Math.hypot(...gradient) || 1;
        if (Math.hypot(...gradient) > 1e-12)
            gradient = gradient.map((value) => value / gradientNorm) as Quaternion;
        else gradient = [0, 0, 0, 0];
        yield frame(
            `Gradient J^T f, normalized = (${gradient.map((value) => value.toFixed(4)).join(", ")}).`,
            3,
        );

        const [w, x, y, z] = q;
        const [gx, gy, gz] = gyro as [number, number, number];
        gyroDot = [
            0.5 * (-x * gx - y * gy - z * gz),
            0.5 * (w * gx + y * gz - z * gy),
            0.5 * (w * gy + z * gx - x * gz),
            0.5 * (w * gz + x * gy - y * gx),
        ];
        qDot = [
            gyroDot[0] - beta * gradient[0],
            gyroDot[1] - beta * gradient[1],
            gyroDot[2] - beta * gradient[2],
            gyroDot[3] - beta * gradient[3],
        ];
        yield frame(
            `qDot = 1/2 q (x) gyro - beta·gradient = (${qDot.map((value) => value.toFixed(4)).join(", ")}).`,
            4,
        );

        q = normalizeQuaternion([
            q[0] + qDot[0] * dt,
            q[1] + qDot[1] * dt,
            q[2] + qDot[2] * dt,
            q[3] + qDot[3] * dt,
        ]);
        history[s + 1] = [...q] as Quaternion;
        yield frame(
            `Integrate q <- normalize(q + qDot·dt) = (${q.map((value) => value.toFixed(4)).join(", ")}).`,
            5,
        );
    }

    const angles = euler(q);
    yield frame(
        `Done: quad = (${q.map((value) => value.toFixed(4)).join(", ")}) with roll ${((angles.roll * 180) / Math.PI).toFixed(1)}°, pitch ${((angles.pitch * 180) / Math.PI).toFixed(1)}°, yaw ${((angles.yaw * 180) / Math.PI).toFixed(1)}°.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "madgwick-attitude-filter",
    name: "Madgwick Attitude Filter",
    category: "robotics",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: {
        gyro: [...DEFAULT_GYRO],
        accel: [...DEFAULT_ACCEL],
        beta: DEFAULT_BETA,
        dt: DEFAULT_DT,
        steps: DEFAULT_STEPS,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read gyro, accel, beta, dt, and the number of steps",
        "normalize accel and initialize q <- [1, 0, 0, 0]",
        "for each step;   f <- gravity direction(q) - accel;   J <- Jacobian of the gravity direction with respect to q",
        "  gradient <- J^T f, normalized",
        "  qDot <- 1/2 q (x) [0, gyro] - beta·gradient",
        "  q <- normalize(q + qDot·dt)",
        "done: report the quaternion and Euler angles",
    ],
    education: {
        intuition:
            "The gyroscope is smooth but drifts, while the accelerometer gives an absolute gravity reference that is noisy and blind to yaw. The filter treats the accelerometer reading as a target on a sphere and nudges the quaternion downhill toward it. The nudge is small, so short-term motion follows the gyroscope and long-term orientation stays anchored to gravity.",
        invariants: [
            "The quaternion has unit norm after every normalization.",
            "With beta = 0 the update is pure gyroscope integration.",
            "At a stationary point the predicted gravity direction equals the measured one.",
            "The gradient step never increases the squared objective for a small enough dt.",
        ],
        correctness:
            "The objective ||gravity(q) - a||^2 is minimized where the predicted gravity aligns with the measurement. Its gradient is exactly J^T f, and moving along the negative gradient decreases the objective to first order. Adding the gyroscope derivative integrates the rotational motion while the gradient term supplies the correction, which is a first-order integrator of the filtered differential equation. Normalization keeps q on the unit sphere, so it remains a valid rotation at all times.",
        complexityRationale:
            "Each step evaluates a 3-vector, a 3x4 Jacobian, and a handful of quaternion products, all constant work, so T steps cost O(T). The history of one quaternion per step uses O(T) space.",
        uses: [
            "Drone and robot attitude estimation",
            "Motion capture and wearable orientation tracking",
            "Virtual reality head tracking",
            "Sensor fusion on microcontrollers with tight budgets",
        ],
        references: [
            "S. Madgwick, An Efficient Orientation Filter for Inertial and Magnetic Sensor Arrays, Technical report, University of Bristol (2010)",
            "S. Madgwick, A. Harrison, R. Vaidyanathan, Estimation of IMU and MARG Orientation Using a Gradient Descent Algorithm, IEEE ICORR 2011",
            "J. Diebel, Representing Attitude: Euler Angles, Unit Quaternions, and Rotation Vectors, Stanford technical report (2006)",
        ],
        workedExample:
            "Starting at the identity with accelerometer (0, 0, 1), the predicted gravity is also (0, 0, 1), so f is zero and the filter follows the gyroscope alone. If the accelerometer instead reports a tilted direction, f becomes nonzero, the gradient points toward the tilt, and repeated small steps rotate q until the predicted gravity matches the measurement while the gyroscope keeps supplying the fast motion.",
    },
};

export default module;

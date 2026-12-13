/**
 * minimum-jerk-trajectory.ts - Minimum-Jerk Trajectory
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Among all curves that move from (x0, v0, a0) to (x1, v1, a1) in time T, the
 * one that minimizes the integral of squared jerk is the unique quintic
 *
 *   x(t) = a0 + a1 t + a2 t^2 + a3 t^3 + a4 t^4 + a5 t^5
 *
 * whose six coefficients are fixed by the six boundary conditions. For a
 * rest-to-rest move the solution collapses to the familiar
 *
 *   x(s) = x0 + D (10 s^3 - 15 s^4 + 6 s^5),   s = t / T,
 *
 * with peak velocity 15D/8T and peak acceleration 10D/(sqrt(3) T^2). When
 * velocity or acceleration limits are given, T is stretched so the peaks fit.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples) after an O(1) 6x6 solve
 *   Space: O(samples) for the recorded samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the six coefficients; rows 1-3 hold position, velocity, and
 *     acceleration at each sample.
 *   - The sample being evaluated is YELLOW (comparing); finished ones are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    start: number;
    end: number;
    duration: number;
    startVelocity: number;
    startAcceleration: number;
    endVelocity: number;
    endAcceleration: number;
    samples: number;
    maxVelocity: number;
    maxAcceleration: number;
}

const DEFAULT_TASK: Task = {
    start: 0,
    end: 100,
    duration: 1,
    startVelocity: 0,
    startAcceleration: 0,
    endVelocity: 0,
    endAcceleration: 0,
    samples: 20,
    maxVelocity: 150,
    maxAcceleration: 1000,
};

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const num = (value: unknown, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value) ? value : fallback;
    return {
        start: num(task.start, DEFAULT_TASK.start),
        end: num(task.end, DEFAULT_TASK.end),
        duration: Math.max(1e-3, num(task.duration, DEFAULT_TASK.duration)),
        startVelocity: num(task.startVelocity, 0),
        startAcceleration: num(task.startAcceleration, 0),
        endVelocity: num(task.endVelocity, 0),
        endAcceleration: num(task.endAcceleration, 0),
        samples: Math.max(4, Math.min(40, Math.trunc(num(task.samples, DEFAULT_TASK.samples)))),
        maxVelocity: Math.max(0, num(task.maxVelocity, 0)),
        maxAcceleration: Math.max(0, num(task.maxAcceleration, 0)),
    };
}

/** Gauss-Jordan elimination with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const m = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(m[pivot]?.[col] ?? 0) < 1e-12) return new Array<number>(n).fill(0);
        const swap = m[col] as number[];
        m[col] = m[pivot] as number[];
        m[pivot] = swap;
        const divisor = m[col]?.[col] ?? 1;
        for (let c = col; c <= n; c += 1) m[col]![c] = (m[col]?.[c] ?? 0) / divisor;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = m[row]?.[col] ?? 0;
            if (factor === 0) continue;
            for (let c = col; c <= n; c += 1) m[row]![c] = (m[row]?.[c] ?? 0) - factor * (m[col]?.[c] ?? 0);
        }
    }
    return m.map((row) => row[n] ?? 0);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const delta = task.end - task.start;
    const atRest =
        Math.abs(task.startVelocity) < 1e-12 &&
        Math.abs(task.startAcceleration) < 1e-12 &&
        Math.abs(task.endVelocity) < 1e-12 &&
        Math.abs(task.endAcceleration) < 1e-12;

    let duration = task.duration;
    if (atRest && delta !== 0) {
        if (task.maxVelocity > 0) duration = Math.max(duration, ((15 / 8) * Math.abs(delta)) / task.maxVelocity);
        if (task.maxAcceleration > 0) {
            duration = Math.max(duration, Math.sqrt(((10 / Math.sqrt(3)) * Math.abs(delta)) / task.maxAcceleration));
        }
    }

    const T = duration;
    const matrix = [
        [1, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0],
        [0, 0, 2, 0, 0, 0],
        [1, T, T ** 2, T ** 3, T ** 4, T ** 5],
        [0, 1, 2 * T, 3 * T ** 2, 4 * T ** 3, 5 * T ** 4],
        [0, 0, 2, 6 * T, 12 * T ** 2, 20 * T ** 3],
    ];
    const rhs = [
        task.start,
        task.startVelocity,
        task.startAcceleration,
        task.end,
        task.endVelocity,
        task.endAcceleration,
    ];
    let coefficients = new Array<number>(6).fill(0);

    const times: number[] = [];
    const positions: number[] = [];
    const velocities: number[] = [];
    const accelerations: number[] = [];
    let revealed = -1;
    let pivotRow = -1;
    let stepNumber = 0;

    const evaluate = (t: number): [number, number, number] => {
        const [a0, a1, a2, a3, a4, a5] = coefficients as [number, number, number, number, number, number];
        const position = a0 + a1 * t + a2 * t ** 2 + a3 * t ** 3 + a4 * t ** 4 + a5 * t ** 5;
        const velocity = a1 + 2 * a2 * t + 3 * a3 * t ** 2 + 4 * a4 * t ** 3 + 5 * a5 * t ** 4;
        const acceleration = 2 * a2 + 6 * a3 * t + 12 * a4 * t ** 2 + 20 * a5 * t ** 3;
        return [position, velocity, acceleration];
    };

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = coefficients.map((value, index) => ({
            id: `coef-${index}`,
            type: "cell" as const,
            label: `a${index}=${value.toFixed(3)}`,
            value,
            state: (index === pivotRow ? "comparing" : "active") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, kind: "coefficient" },
        }));
        for (let sample = 0; sample < task.samples; sample += 1) {
            const values = [positions[sample] ?? 0, velocities[sample] ?? 0, accelerations[sample] ?? 0];
            for (let row = 0; row < 3; row += 1) {
                const value = values[row] ?? 0;
                const state: EntityState =
                    sample === revealed ? "comparing" : sample < revealed ? "sorted" : "idle";
                entities.push({
                    id: `sample-${row}-${sample}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: row + 1, col: sample, kind: ["position", "velocity", "acceleration"][row] ?? "" },
                });
            }
        }
        const peakVelocity = velocities.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
        const peakAcceleration = accelerations.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                coefficients: coefficients.map((value) => Number(value.toFixed(12))),
                duration: Number(T.toFixed(9)),
                requestedDuration: task.duration,
                peakVelocity: Number(peakVelocity.toFixed(9)),
                peakAcceleration: Number(peakAcceleration.toFixed(9)),
                times: times.map((value) => Number(value.toFixed(9))),
                positions: positions.map((value) => Number(value.toFixed(9))),
                velocities: velocities.map((value) => Number(value.toFixed(9))),
                accelerations: accelerations.map((value) => Number(value.toFixed(9))),
                ...extra,
            },
        };
    };

    yield frame(
        `Read the move from ${task.start} to ${task.end} in at least ${task.duration} time unit(s) with boundary velocities and accelerations.`,
        0,
    );

    yield frame(
        duration > task.duration + 1e-12
            ? `The limits stretch the duration to ${T.toFixed(4)} so the peaks fit.`
            : `The requested duration ${T.toFixed(4)} already fits the limits.`,
        1,
        { stretched: duration > task.duration + 1e-12 },
    );

    yield frame(
        `Six boundary conditions fix the six coefficients: x, v, and a at both ends.`,
        2,
        { conditions: 6 },
    );

    coefficients = solve(matrix, rhs);
    for (let row = 0; row < 6; row += 1) {
        pivotRow = row;
        yield frame(`Back-substitution fixes a${row} = ${(coefficients[row] ?? 0).toFixed(6)}.`, 3, { pivot: row });
    }
    pivotRow = -1;

    for (let sample = 0; sample < task.samples; sample += 1) {
        const t = (sample / (task.samples - 1)) * T;
        times.push(t);
        yield frame(`Sample ${sample} at t = ${t.toFixed(4)}.`, 4, { sample, t: Number(t.toFixed(9)) });
        const [position, velocity, acceleration] = evaluate(t);
        positions.push(position);
        velocities.push(velocity);
        accelerations.push(acceleration);
        revealed = sample;
        yield frame(
            `s = ${(t / T).toFixed(4)}: x = ${position.toFixed(4)}, v = ${velocity.toFixed(4)}, a = ${acceleration.toFixed(4)}.`,
            5,
            { sample, position: Number(position.toFixed(9)), velocity: Number(velocity.toFixed(9)), acceleration: Number(acceleration.toFixed(9)) },
        );
        yield frame(`Record sample ${sample} for the profile table.`, 6, { sample });
    }

    const peakVelocity = velocities.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
    const peakAcceleration = accelerations.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
    yield frame(
        `Done: peak velocity ${peakVelocity.toFixed(4)}, peak acceleration ${peakAcceleration.toFixed(4)}, and the endpoints meet the requested state.`,
        7,
        {
            endPosition: Number((positions[positions.length - 1] ?? 0).toFixed(9)),
            endVelocity: Number((velocities[velocities.length - 1] ?? 0).toFixed(9)),
            endAcceleration: Number((accelerations[accelerations.length - 1] ?? 0).toFixed(9)),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A jerky motion shakes the payload, so the best path is the smoothest one that still reaches the target with the required speed and acceleration. Minimizing the squared jerk with six endpoint conditions has exactly one answer: the quintic whose coefficients satisfy those conditions. For a rest-to-rest move it is the 10-15-6 polynomial, which starts and ends gently and is fastest in the middle.",
        invariants: [
            "The position, velocity, and acceleration at t = 0 equal their requested start values.",
            "The position, velocity, and acceleration at t = T equal their requested end values.",
            "The sixth derivative of the quintic is zero, so jerk is linear in time.",
            "For a rest-to-rest move the position is monotone between the endpoints.",
        ],
        correctness:
            "A quintic has six coefficients and the boundary conditions impose six independent linear equations, so the interpolating polynomial is unique and the Gaussian elimination recovers it exactly. It is also the minimizer of the integral of squared jerk: the Euler-Lagrange equation for that functional is the sixth derivative of x equal to zero, whose solutions are precisely the quintics. Hence the computed curve is both feasible and optimal.",
        complexityRationale:
            "Solving a fixed 6x6 system is constant work, and evaluating the polynomial at each of the sample times is constant per sample, so the running time is O(samples). Storing the sample table and the coefficient row takes O(samples) space.",
        uses: [
            "Point-to-point motion for robot arms and CNC axes",
            "Camera and gimbal moves that must not jerk",
            "Generating smooth reference trajectories for tracking controllers",
        ],
        references: [
            "L. Biagiotti and C. Melchiorri, Trajectory Planning for Automatic Machines and Robots",
            "K. Lynch and F. Park, Modern Robotics, Chapter 9",
            "M. Brady et al., Robot Motion: Planning and Control",
        ],
        workedExample:
            "A rest-to-rest move of 100 over one time unit has coefficients a3 = 1000, a4 = -1500, a5 = 600 for x(s) = 100(10s^3 - 15s^4 + 6s^5). Its peak velocity is 187.5 at the midpoint and its peak acceleration is about 577.4. Imposing a velocity limit of 150 stretches the duration to 1.25, after which the peak velocity is exactly 150.",
    },
    id: "minimum-jerk-trajectory",
    name: "Minimum-Jerk Trajectory",
    category: "robotics",
    complexity: { time: "O(samples)", space: "O(samples)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "grid",
    run,
    pseudocode: [
        "read the start and end states, the duration, and any limits",
        "if a limit is given, lengthen the duration until the peaks respect it",
        "write the six boundary conditions as equations in a0..a5",
        "solve the 6x6 system by Gaussian elimination",
        "for each sample time t",
        "s <- t/T; evaluate x(s), v(s), a(s)",
        "record position, velocity, and acceleration",
        "done: report the peaks and the boundary values",
    ],
};

export default module;

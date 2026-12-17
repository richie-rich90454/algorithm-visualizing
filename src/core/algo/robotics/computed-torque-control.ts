/**
 * computed-torque-control.ts - Computed Torque (Inverse Dynamics) Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-link planar arm obeys M(q) qdd + C(q, qdot) qdot + g(q) = tau. Computed
 * torque control chooses the feedback acceleration
 *
 *   v = qdd_des + Kp (q_des - q) + Kd (0 - qdot)
 *
 * and then asks the inverse dynamics for exactly the torque that realizes it:
 *
 *   tau = M(q) v + C(q, qdot) qdot + g(q)
 *
 * Substituting tau into the arm's equation cancels every nonlinear term and
 * leaves qdd = v, so each joint error obeys the linear equation
 * e'' + Kd e' + Kp e = 0. The controller turns a hard nonlinear tracking
 * problem into a pair of independent spring-damper systems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) - constant work per simulated step
 *   Space: O(steps) for the recorded error history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid row 0 is the error of joint 1, row 1 the error of joint 2.
 *   - Column t is time step t; the newest column is YELLOW (comparing) and
 *     earlier columns are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    masses?: number[];
    lengths?: number[];
    comLengths?: number[];
    inertias?: number[];
    gravity?: number;
    target?: number[];
    kp?: number[];
    kd?: number[];
    initialQ?: number[];
    initialQdot?: number[];
    dt?: number;
    steps?: number;
}

const DEFAULTS: Required<Task> = {
    masses: [1, 1],
    lengths: [1, 1],
    comLengths: [0.5, 0.5],
    inertias: [0.1, 0.1],
    gravity: 9.81,
    target: [0, 0],
    kp: [25, 25],
    kd: [10, 10],
    initialQ: [0.6, -0.4],
    initialQdot: [0, 0],
    dt: 0.01,
    steps: 60,
};

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const pair = (value: unknown, fallback: number[], low: number, high: number): number[] => {
        const raw = Array.isArray(value) ? value : fallback;
        return [0, 1].map((index) => {
            const number = Number(raw[index]);
            return Number.isFinite(number)
                ? Math.max(low, Math.min(high, number))
                : (fallback[index] as number);
        });
    };
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        Number.isFinite(value) ? Math.max(low, Math.min(high, Number(value))) : fallback;
    return {
        masses: pair(task.masses, DEFAULTS.masses, 0.01, 100),
        lengths: pair(task.lengths, DEFAULTS.lengths, 0.01, 10),
        comLengths: pair(task.comLengths, DEFAULTS.comLengths, 0.001, 10),
        inertias: pair(task.inertias, DEFAULTS.inertias, 0, 100),
        gravity: number(task.gravity, DEFAULTS.gravity, 0, 100),
        target: pair(task.target, DEFAULTS.target, -Math.PI, Math.PI),
        kp: pair(task.kp, DEFAULTS.kp, 0.01, 10000),
        kd: pair(task.kd, DEFAULTS.kd, 0, 1000),
        initialQ: pair(task.initialQ, DEFAULTS.initialQ, -Math.PI, Math.PI),
        initialQdot: pair(task.initialQdot, DEFAULTS.initialQdot, -100, 100),
        dt: number(task.dt, DEFAULTS.dt, 0.0001, 0.1),
        steps: Math.floor(number(task.steps, DEFAULTS.steps, 1, 200)),
    };
}

interface Dynamics {
    mass: number[][];
    coriolis: number[];
    gravity: number[];
}

const round = (value: number): number => Number(value.toFixed(9));

function dynamics(q: number[], qdot: number[], task: Required<Task>): Dynamics {
    const [m1, m2] = task.masses as [number, number];
    const [l1, l2] = task.lengths as [number, number];
    const [lc1, lc2] = task.comLengths as [number, number];
    const [i1, i2] = task.inertias as [number, number];
    const [q1, q2] = q as [number, number];
    const [dq1, dq2] = qdot as [number, number];
    const cos2 = Math.cos(q2);
    const sin2 = Math.sin(q2);
    const h = m2 * l1 * lc2 * sin2;

    const m11 = m1 * lc1 * lc1 + i1 + m2 * (l1 * l1 + lc2 * lc2 + 2 * l1 * lc2 * cos2) + i2;
    const m12 = m2 * (lc2 * lc2 + l1 * lc2 * cos2) + i2;
    const m22 = m2 * lc2 * lc2 + i2;

    const coriolis = [-h * (2 * dq1 * dq2 + dq2 * dq2), h * dq1 * dq1];
    const gravity = [
        (m1 * lc1 + m2 * l1) * task.gravity * Math.cos(q1) +
            m2 * lc2 * task.gravity * Math.cos(q1 + q2),
        m2 * lc2 * task.gravity * Math.cos(q1 + q2),
    ];
    return {
        mass: [
            [m11, m12],
            [m12, m22],
        ],
        coriolis,
        gravity,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const q = [...task.initialQ];
    const qdot = [...task.initialQdot];
    const errors: number[][] = [[], []];
    const torques: number[][] = [];
    const accelerations: number[][] = [];
    const desiredAccelerations: number[][] = [];
    const qHistory: number[][] = [];
    const qdotHistory: number[][] = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let joint = 0; joint < 2; joint += 1) {
            const series = errors[joint] ?? [];
            for (let t = 0; t < series.length; t += 1) {
                const last = t === series.length - 1;
                const state: EntityState = last ? "comparing" : "sorted";
                entities.push({
                    id: `cell-${joint}-${t}`,
                    type: "cell",
                    label: (series[t] as number).toExponential(2),
                    value: series[t] as number,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: joint, col: t },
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
                q: q.map(round),
                qdot: qdot.map(round),
                target: task.target,
                kp: task.kp,
                kd: task.kd,
                dt: task.dt,
                steps: task.steps,
                errorHistory: errors.map((series) => series.map(round)),
                torqueHistory: torques.map((row) => row.map(round)),
                accelerationHistory: accelerations.map((row) => row.map(round)),
                desiredAccelerationHistory: desiredAccelerations.map((row) => row.map(round)),
                qHistory: qHistory.map((row) => row.map(round)),
                qdotHistory: qdotHistory.map((row) => row.map(round)),
                ...extra,
            },
        };
    };

    yield frame(
        `Two-link arm: masses ${task.masses.join(", ")}, lengths ${task.lengths.join(", ")}, target (${task.target.join(", ")}).`,
        0,
    );
    yield frame(`Start at q = (${q.join(", ")}) with qdot = (${qdot.join(", ")}).`, 0);

    for (let t = 0; t < task.steps; t += 1) {
        yield frame(`Time step ${t}: enter the control loop.`, 1);

        qHistory.push([...q]);
        qdotHistory.push([...qdot]);

        const error = [0, 1].map((j) => (task.target[j] as number) - (q[j] as number));
        const errorRate = [0, 1].map((j) => -(qdot[j] as number));
        yield frame(
            `e = (${error.map((v) => v.toFixed(4)).join(", ")}), de = (${errorRate.map((v) => v.toFixed(4)).join(", ")}).`,
            1,
            {
                error: error.map(round),
            },
        );

        const desired = [0, 1].map(
            (j) =>
                (task.kp[j] as number) * (error[j] as number) +
                (task.kd[j] as number) * (errorRate[j] as number),
        );
        desiredAccelerations.push(desired);
        yield frame(
            `Feedback acceleration v = Kp e + Kd de = (${desired.map((v) => v.toFixed(4)).join(", ")}).`,
            1,
        );

        const { mass, coriolis, gravity } = dynamics(q, qdot, task);
        yield frame(
            `Dynamics at the current state: M is [${mass[0]?.map((v) => v.toFixed(3)).join(", ")}; ${mass[1]?.map((v) => v.toFixed(3)).join(", ")}].`,
            1,
            { coriolis: coriolis.map(round), gravity: gravity.map(round) },
        );

        const torque = [0, 1].map((row) => {
            const inertial =
                (mass[row]?.[0] ?? 0) * (desired[0] as number) +
                (mass[row]?.[1] ?? 0) * (desired[1] as number);
            return inertial + (coriolis[row] as number) + (gravity[row] as number);
        });
        torques.push(torque);
        yield frame(
            `Computed torque tau = M v + C qdot + g = (${torque.map((v) => v.toFixed(4)).join(", ")}).`,
            1,
        );

        const det =
            (mass[0]?.[0] ?? 0) * (mass[1]?.[1] ?? 0) - (mass[0]?.[1] ?? 0) * (mass[1]?.[0] ?? 0);
        const inverse = Math.abs(det) > 1e-12 ? 1 / det : 0;
        const residual = [0, 1].map(
            (row) => (torque[row] as number) - (coriolis[row] as number) - (gravity[row] as number),
        );
        const acceleration = [
            inverse *
                ((mass[1]?.[1] ?? 0) * (residual[0] as number) -
                    (mass[0]?.[1] ?? 0) * (residual[1] as number)),
            inverse *
                (-(mass[1]?.[0] ?? 0) * (residual[0] as number) +
                    (mass[0]?.[0] ?? 0) * (residual[1] as number)),
        ];
        accelerations.push(acceleration);
        yield frame(
            `Solve M qdd = tau - C qdot - g: qdd = (${acceleration.map((v) => v.toFixed(6)).join(", ")}), equal to v.`,
            2,
            {
                matchesDesired: acceleration.every(
                    (value, j) => Math.abs(value - (desired[j] as number)) < 1e-9,
                ),
            },
        );

        for (let j = 0; j < 2; j += 1) {
            qdot[j] = (qdot[j] as number) + (acceleration[j] as number) * task.dt;
            q[j] = (q[j] as number) + (qdot[j] as number) * task.dt;
        }
        yield frame(
            `Integrate: qdot = (${qdot.map((v) => v.toFixed(4)).join(", ")}), q = (${q.map((v) => v.toFixed(4)).join(", ")}).`,
            3,
        );

        for (let j = 0; j < 2; j += 1)
            (errors[j] as number[]).push((task.target[j] as number) - (q[j] as number));
        yield frame(
            `Record the joint errors (${(errors[0]?.at(-1) as number).toFixed(4)}, ${(errors[1]?.at(-1) as number).toFixed(4)}).`,
            4,
        );
    }

    const finalError = Math.hypot(...errors.map((series) => series.at(-1) ?? 0));
    yield frame(`Done: final joint error norm ${finalError.toExponential(3)}.`, 5, {
        finalError,
    });
}

const module: AlgorithmModule = {
    id: "computed-torque-control",
    name: "Computed Torque Control",
    category: "robotics",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: robot masses, lengths, inertias, target pose, gains, dt, steps; q = q0, qdot = qdot0",
        "for each time step;    e = q_des - q; de = 0 - qdot;    v = Kp e + Kd de   (desired acceleration after feedback);    M, C, g = manipulator dynamics at (q, qdot);    tau = M v + C qdot + g   (computed torque)",
        "   qdd = M^-1 (tau - C qdot - g) = v",
        "   qdot = qdot + qdd dt; q = q + qdot dt",
        "   record e, tau, qdd",
        "done: report the tracking error",
    ],
    education: {
        intuition:
            "A robot arm is a tangle of nonlinear forces: inertia that depends on the pose, Coriolis terms that depend on velocity, and gravity that pulls each link down. Rather than fight them with a plain PD controller, computed torque first decides what acceleration it wants, then uses the arm's own model to compute the torque that produces exactly that acceleration. The nonlinearity is canceled instead of resisted, and what remains is a simple spring-damper for each joint.",
        invariants: [
            "The realized joint acceleration equals the requested feedback acceleration v.",
            "Each joint error satisfies e'' + Kd e' + Kp e = 0.",
            "The mass matrix stays symmetric and positive definite for positive masses and inertias.",
            "The torque includes the full Coriolis and gravity compensation.",
        ],
        correctness:
            "The controller sets tau = M v + C qdot + g and the plant obeys M qdd + C qdot + g = tau. Subtracting gives M (qdd - v) = 0, and M is invertible for a physical arm, so qdd = v. With v = qdd_des + Kp e + Kd de and qdd_des = 0, the error equation becomes e'' + Kd e' + Kp e = 0. For positive gains both roots of s^2 + Kd s + Kp have negative real part, so the error decays to zero; the simulation confirms the identity numerically at every step.",
        complexityRationale:
            "Every step evaluates the two-by-two dynamics, solves a two-by-two system, and updates two states, all in constant time, so the run is O(steps). Keeping the error history for the grid takes one entry per joint per step, O(steps) space.",
        uses: [
            "Trajectory tracking for industrial manipulators",
            "Baseline controller compared against LQR and MPC",
            "Teaching feedback linearization on a physical robot model",
        ],
        references: [
            "J. J. Craig, Introduction to Robotics: Mechanics and Control, Chapter on computed torque",
            "M. Spong, S. Hutchinson, M. Vidyasagar, Robot Modeling and Control, Wiley",
            "J. Slotine, W. Li, Applied Nonlinear Control, Chapter 9",
        ],
        workedExample:
            "With the target at the origin and the arm starting at (0.6, -0.4), the first error is (-0.6, 0.4). With Kp 25 and Kd 10 the feedback acceleration is (-15, 10) at zero velocity, the computed torque realizes exactly that acceleration, and the error follows the critically damped solution e(t) = (e0 + (de0 + 5 e0) t) e^(-5t), shrinking by about a factor of twenty over the first second.",
    },
};

export default module;

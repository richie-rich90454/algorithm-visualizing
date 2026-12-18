/**
 * iterative-lqr.ts - Iterative Linear-Quadratic Regulator (iLQR)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Optimizes a control sequence for a nonlinear system by repeatedly
 * linearizing it and solving the resulting LQR problem. A pendulum with state
 * (angle, angular velocity) and torque input is rolled out, then a backward
 * Riccati pass produces a feedforward term k and a feedback gain K. A line
 * search applies u + alpha k + K (x - xOld) and keeps the step only when the
 * true nonlinear cost decreases.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * L * T) for I iterations, L line-search trials, horizon T
 *   Space: O(T)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are angle, angular velocity, and control; columns are time steps.
 *   - The table is rebuilt for the trajectory being evaluated.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The accepted nonlinear cost never increases.
 *   - Quu is kept positive, so every backward pass is well defined.
 *   - At convergence the gradient of the cost with respect to the controls
 *     is near zero.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    horizon?: number;
    dt?: number;
    gravity?: number;
    length?: number;
    damping?: number;
    mass?: number;
    qAngle?: number;
    qVelocity?: number;
    rControl?: number;
    qfAngle?: number;
    qfVelocity?: number;
    initialAngle?: number;
    initialVelocity?: number;
    iterations?: number;
}

type Vector2 = [number, number];

interface Model {
    dt: number;
    g: number;
    l: number;
    b: number;
    m: number;
    q: number;
    qv: number;
    r: number;
    qf: number;
    qvf: number;
}

interface Backward {
    k: number[];
    gain: Vector2[];
    minQuu: number;
}

const ROWS = ["angle", "angular velocity", "control"];

function dynamics(x: Vector2, u: number, model: Model): Vector2 {
    const acceleration =
        (model.g / model.l) * Math.sin(x[0]) - model.b * x[1] + u / (model.m * model.l * model.l);
    const omega = x[1] + model.dt * acceleration;
    return [x[0] + model.dt * omega, omega];
}

function stageCost(x: Vector2, u: number, model: Model): number {
    return model.q * x[0] * x[0] + model.qv * x[1] * x[1] + model.r * u * u;
}

function finalCost(x: Vector2, model: Model): number {
    return model.qf * x[0] * x[0] + model.qvf * x[1] * x[1];
}

function rollout(
    x0: Vector2,
    controls: number[],
    model: Model,
): { states: Vector2[]; cost: number } {
    const states: Vector2[] = [x0];
    let cost = 0;
    for (let t = 0; t < controls.length; t += 1) {
        const x = states[t]!;
        const u = controls[t]!;
        cost += stageCost(x, u, model);
        states.push(dynamics(x, u, model));
    }
    cost += finalCost(states[states.length - 1]!, model);
    return { states, cost };
}

function closedLoop(
    x0: Vector2,
    nominalStates: Vector2[],
    controls: number[],
    backward: Backward,
    alpha: number,
    model: Model,
): { states: Vector2[]; controls: number[]; cost: number } {
    const states: Vector2[] = [x0];
    const applied: number[] = [];
    let cost = 0;
    for (let t = 0; t < controls.length; t += 1) {
        const x = states[t]!;
        const nominal = nominalStates[t]!;
        const dx = x[0] - nominal[0];
        const dy = x[1] - nominal[1];
        const gain = backward.gain[t] ?? [0, 0];
        const u = (controls[t] ?? 0) + alpha * (backward.k[t] ?? 0) + gain[0] * dx + gain[1] * dy;
        applied.push(u);
        cost += stageCost(x, u, model);
        states.push(dynamics(x, u, model));
    }
    cost += finalCost(states[states.length - 1]!, model);
    return { states, controls: applied, cost };
}

function linearize(x: Vector2, u: number, model: Model): { a: number[][]; b: Vector2 } {
    const eps = 1e-5;
    const fxPlus = dynamics([x[0] + eps, x[1]], u, model);
    const fxMinus = dynamics([x[0] - eps, x[1]], u, model);
    const fyPlus = dynamics([x[0], x[1] + eps], u, model);
    const fyMinus = dynamics([x[0], x[1] - eps], u, model);
    const fuPlus = dynamics(x, u + eps, model);
    const fuMinus = dynamics(x, u - eps, model);
    return {
        a: [
            [(fxPlus[0] - fxMinus[0]) / (2 * eps), (fyPlus[0] - fyMinus[0]) / (2 * eps)],
            [(fxPlus[1] - fxMinus[1]) / (2 * eps), (fyPlus[1] - fyMinus[1]) / (2 * eps)],
        ],
        b: [(fuPlus[0] - fuMinus[0]) / (2 * eps), (fuPlus[1] - fuMinus[1]) / (2 * eps)],
    };
}

function backwardPass(states: Vector2[], controls: number[], model: Model): Backward {
    const T = controls.length;
    const k = new Array<number>(T).fill(0);
    const gain: Vector2[] = Array.from({ length: T }, () => [0, 0]);
    const terminal = states[states.length - 1]!;
    let vx: Vector2 = [2 * model.qf * terminal[0], 2 * model.qvf * terminal[1]];
    let vxx = [
        [2 * model.qf, 0],
        [0, 2 * model.qvf],
    ];
    let minQuu = Infinity;
    for (let t = T - 1; t >= 0; t -= 1) {
        const x = states[t]!;
        const u = controls[t]!;
        const { a, b } = linearize(x, u, model);
        const lx: Vector2 = [2 * model.q * x[0], 2 * model.qv * x[1]];
        const lu = 2 * model.r * u;
        const lxx = [
            [2 * model.q, 0],
            [0, 2 * model.qv],
        ];
        const luu = 2 * model.r;

        const qx: Vector2 = [
            lx[0] + a[0]![0]! * vx[0] + a[1]![0]! * vx[1],
            lx[1] + a[0]![1]! * vx[0] + a[1]![1]! * vx[1],
        ];
        const qu = lu + b[0] * vx[0] + b[1] * vx[1];
        const qxx = [
            [
                lxx[0]![0]! +
                    a[0]![0]! * vxx[0]![0]! * a[0]![0]! +
                    a[0]![0]! * vxx[0]![1]! * a[1]![0]! +
                    a[1]![0]! * vxx[1]![0]! * a[0]![0]! +
                    a[1]![0]! * vxx[1]![1]! * a[1]![0]!,
                lxx[0]![1]! +
                    a[0]![0]! * vxx[0]![0]! * a[0]![1]! +
                    a[0]![0]! * vxx[0]![1]! * a[1]![1]! +
                    a[1]![0]! * vxx[1]![0]! * a[0]![1]! +
                    a[1]![0]! * vxx[1]![1]! * a[1]![1]!,
            ],
            [
                lxx[1]![0]! +
                    a[0]![1]! * vxx[0]![0]! * a[0]![0]! +
                    a[0]![1]! * vxx[0]![1]! * a[1]![0]! +
                    a[1]![1]! * vxx[1]![0]! * a[0]![0]! +
                    a[1]![1]! * vxx[1]![1]! * a[1]![0]!,
                lxx[1]![1]! +
                    a[0]![1]! * vxx[0]![0]! * a[0]![1]! +
                    a[0]![1]! * vxx[0]![1]! * a[1]![1]! +
                    a[1]![1]! * vxx[1]![0]! * a[0]![1]! +
                    a[1]![1]! * vxx[1]![1]! * a[1]![1]!,
            ],
        ];
        const qux: Vector2 = [
            b[0] * vxx[0]![0]! * a[0]![0]! +
                b[0] * vxx[0]![1]! * a[1]![0]! +
                b[1] * vxx[1]![0]! * a[0]![0]! +
                b[1] * vxx[1]![1]! * a[1]![0]!,
            b[0] * vxx[0]![0]! * a[0]![1]! +
                b[0] * vxx[0]![1]! * a[1]![1]! +
                b[1] * vxx[1]![0]! * a[0]![1]! +
                b[1] * vxx[1]![1]! * a[1]![1]!,
        ];
        const quu = Math.max(
            1e-6,
            luu +
                b[0] * vxx[0]![0]! * b[0] +
                b[0] * vxx[0]![1]! * b[1] +
                b[1] * vxx[1]![0]! * b[0] +
                b[1] * vxx[1]![1]! * b[1],
        );
        minQuu = Math.min(minQuu, quu);

        const kt = -qu / quu;
        const kx: Vector2 = [-qux[0] / quu, -qux[1] / quu];
        k[t] = kt;
        gain[t] = kx;

        vx = [qx[0] + qux[0] * kt, qx[1] + qux[1] * kt];
        const ktQuuK = [
            [kx[0] * quu * kx[0], kx[0] * quu * kx[1]],
            [kx[1] * quu * kx[0], kx[1] * quu * kx[1]],
        ];
        const ktQux = [
            [kx[0] * qux[0], kx[0] * qux[1]],
            [kx[1] * qux[0], kx[1] * qux[1]],
        ];
        vxx = [
            [
                qxx[0]![0]! + ktQuuK[0]![0]! + ktQux[0]![0]! + ktQux[0]![0]!,
                qxx[0]![1]! + ktQuuK[0]![1]! + ktQux[0]![1]! + ktQux[1]![0]!,
            ],
            [
                qxx[1]![0]! + ktQuuK[1]![0]! + ktQux[1]![0]! + ktQux[0]![1]!,
                qxx[1]![1]! + ktQuuK[1]![1]! + ktQux[1]![1]! + ktQux[1]![1]!,
            ],
        ];
    }
    return { k, gain, minQuu };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const model: Model = {
        dt: Math.max(0.01, task.dt ?? 0.1),
        g: task.gravity ?? 9.81,
        l: Math.max(0.1, task.length ?? 1),
        b: task.damping ?? 0.1,
        m: Math.max(0.1, task.mass ?? 1),
        q: Math.max(0, task.qAngle ?? 1),
        qv: Math.max(0, task.qVelocity ?? 0.1),
        r: Math.max(1e-4, task.rControl ?? 0.1),
        qf: Math.max(0, task.qfAngle ?? 50),
        qvf: Math.max(0, task.qfVelocity ?? 5),
    };
    const horizon = Math.max(4, Math.min(40, Math.floor(task.horizon ?? 20)));
    const iterations = Math.max(1, Math.min(20, Math.floor(task.iterations ?? 10)));
    const x0: Vector2 = [task.initialAngle ?? 0.6, task.initialVelocity ?? 0];
    let controls = new Array<number>(horizon).fill(0);
    let current = rollout(x0, controls, model);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        states: Vector2[],
        used: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < ROWS.length; row += 1) {
            for (let col = 0; col < horizon; col += 1) {
                const x = states[col] ?? x0;
                const value = row === 0 ? x[0] : row === 1 ? x[1] : (used[col] ?? 0);
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: value.toFixed(2),
                    value,
                    state: (col === used.length - 1 ? "comparing" : "sorted") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, rowLabel: ROWS[row] ?? "" },
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                horizon,
                cost: current.cost,
                controls: [...controls],
                states: current.states.map((s) => [s[0], s[1]]),
                ...extra,
            },
        };
    };

    yield snap(
        `Set up a ${horizon}-step pendulum with angle ${x0[0]}, zero controls, and cost ${current.cost.toFixed(2)}.`,
        0,
        current.states,
        controls,
        { iteration: 0 },
    );
    step += 1;

    for (let iter = 0; iter < iterations; iter += 1) {
        const baseCost = current.cost;
        const states = current.states;
        yield snap(
            `Iteration ${iter}: rolled out the current controls to cost ${baseCost.toFixed(3)}.`,
            1,
            states,
            controls,
            { iteration: iter },
        );
        step += 1;

        const linearization = states
            .slice(0, -1)
            .map((x, t) => linearize(x, controls[t] ?? 0, model));
        const aNorm = Math.sqrt(
            linearization.reduce(
                (s, l) =>
                    s + l.a[0]![0]! ** 2 + l.a[0]![1]! ** 2 + l.a[1]![0]! ** 2 + l.a[1]![1]! ** 2,
                0,
            ),
        );
        const bNorm = Math.sqrt(linearization.reduce((s, l) => s + l.b[0] ** 2 + l.b[1] ** 2, 0));
        yield snap(
            `Linearized the dynamics along the trajectory: ||A|| ${aNorm.toFixed(2)}, ||B|| ${bNorm.toFixed(2)}.`,
            1,
            states,
            controls,
            { iteration: iter, aNorm, bNorm },
        );
        step += 1;

        const backward = backwardPass(states, controls, model);
        const kNorm = Math.sqrt(backward.k.reduce((s, v) => s + v * v, 0));
        const kxNorm = Math.sqrt(backward.gain.reduce((s, g) => s + g[0] ** 2 + g[1] ** 2, 0));
        yield snap(
            `Backward pass: ||k|| ${kNorm.toFixed(3)}, ||K|| ${kxNorm.toFixed(3)}, min Quu ${backward.minQuu.toFixed(3)}.`,
            2,
            states,
            controls,
            { iteration: iter, kNorm, kxNorm, minQuu: backward.minQuu },
        );
        step += 1;

        let accepted = false;
        let candidate = current;
        let candidateControls = controls;
        for (const alpha of [1, 0.5, 0.25, 0.1]) {
            const trial = closedLoop(x0, states, controls, backward, alpha, model);
            const improves = trial.cost < baseCost - 1e-12;
            yield snap(
                `Line search alpha ${alpha}: trial cost ${trial.cost.toFixed(3)}${improves ? " (improves)" : ""}.`,
                3,
                trial.states,
                trial.controls,
                { iteration: iter, alpha, candidateCost: trial.cost, improved: improves },
            );
            step += 1;
            if (improves) {
                candidate = trial;
                candidateControls = trial.controls;
                accepted = true;
                break;
            }
        }

        if (!accepted) break;
        controls = candidateControls;
        current = candidate;
        yield snap(
            `Accept the step: cost falls from ${baseCost.toFixed(3)} to ${current.cost.toFixed(3)}.`,
            4,
            current.states,
            controls,
            { iteration: iter, accepted: true },
        );
        step += 1;
    }

    yield snap(
        `Done: optimized cost ${current.cost.toFixed(4)} after ${iterations} iterations.`,
        5,
        current.states,
        controls,
        {
            finalCost: current.cost,
            finalControls: [...controls],
            finalStates: current.states.map((s) => [s[0], s[1]]),
        },
    );
}

const module: AlgorithmModule = {
    id: "iterative-lqr",
    name: "Iterative LQR (iLQR)",
    category: "robotics",
    complexity: { time: "O(I L T)", space: "O(T)" },
    defaultInput: {
        horizon: 20,
        dt: 0.1,
        gravity: 9.81,
        length: 1,
        damping: 0.1,
        mass: 1,
        qAngle: 1,
        qVelocity: 0.1,
        rControl: 0.1,
        qfAngle: 50,
        qfVelocity: 5,
        initialAngle: 0.6,
        initialVelocity: 0,
        iterations: 10,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the pendulum model, horizon, cost weights, and initial controls",
        "roll out the current controls to get the state trajectory and cost; linearize the dynamics along the trajectory",
        "run the backward Riccati pass to get feedforward k and feedback K",
        "forward pass: try step sizes alpha and evaluate u + alpha k",
        "accept the lower-cost trajectory and repeat",
        "done: report the optimized cost and controls",
    ],
    education: {
        intuition:
            "LQR is easy for linear dynamics but robots are nonlinear. iLQR fixes that by pretending the system is linear around the current trajectory: it solves the exact LQR problem for that approximation, which gives a direction to move the controls, then checks the idea on the real nonlinear cost and shrinks the step until it helps. Repeating this is Newton's method for optimal control.",
        invariants: [
            "Quu is clamped positive, so the quadratic model has a well-defined minimum.",
            "The accepted nonlinear cost is strictly lower than the previous one.",
            "The feedback gain uses the same linearization as the feedforward term.",
        ],
        correctness:
            "For a fixed trajectory the LQR backward recursion computes the optimal cost-to-go of the linearized problem as a quadratic V(x) = Vx x + x^T Vxx x / 2. Minimizing the stage quadratic in u gives k = -Qu/Quu and K = -Qux/Quu, and substituting them back yields the Riccati updates for Vx and Vxx. Because the forward pass evaluates the true nonlinear cost and only accepts a decrease, every iteration lowers the objective; at a fixed point the gradient with respect to the controls vanishes.",
        complexityRationale:
            "The backward pass touches T time steps, each with constant-size 2x2 matrix work. The line search rolls out the horizon once per trial, so I iterations with L trials cost O(I L T) time, and the trajectories and gain sequences need O(T) space.",
        uses: [
            "Trajectory optimization for robot arms and legged robots",
            "Model-predictive control of drones and vehicles",
            "Teaching Bellman recursion on nonlinear systems",
        ],
        references: [
            "Li and Todorov, Iterative Linear Quadratic Regulator Design for Nonlinear Biological Movement Systems, 2004",
            "Tassa, Mansard, and Todorov, Control-Limited Differential Dynamic Programming, 2014",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 1",
        ],
        workedExample:
            "A pendulum starting at 0.6 rad with zero torque has a high cost. The first backward pass produces a torque sequence that swings it toward upright, the line search accepts alpha = 1, and after several iterations the angle and velocity stay near zero.",
    },
};

export default module;

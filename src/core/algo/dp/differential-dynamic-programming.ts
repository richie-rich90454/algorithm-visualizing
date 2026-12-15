/**
 * differential-dynamic-programming.ts - Differential Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Solves a finite-horizon optimal control problem by repeatedly expanding the
 * cost-to-go to second order around a nominal trajectory. For each time step
 * the backward pass forms the quadratic model of the action-value function
 *
 *   Q(x, u) = l(x, u) + V'(f(x, u))
 *
 * and minimizes it in u, giving a feedforward term k and a feedback gain K:
 *
 *   Q_u  = l_u + f_u^T V_x          Q_uu = l_uu + f_u^T V_xx f_u
 *   k    = -Q_uu^{-1} Q_u          K    = -Q_uu^{-1} Q_ux
 *
 * The new value is V_x = Q_x + Q_ux^T k and
 * V_xx = Q_xx - Q_ux^T Q_uu^{-1} Q_ux. A forward rollout applies
 * u' = u + alpha (k + K (x - x_nominal)), with a line search on alpha that
 * accepts the first step that does not increase the total cost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * horizon) with constant-size state and control
 *   Space: O(horizon)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each state is a node at (time, angle) and consecutive states are joined.
 *   - The node label shows the control applied at that time.
 *   - The accepted iteration is GREEN (sorted); a trial is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For a linear system with quadratic cost the backward pass is exactly
 *     the Riccati recursion.
 *   - The line search guarantees the cost never increases.
 *   - Old vertices and controls are never used after a rejected trial.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Vec2 = [number, number];

const DT = 0.1;
const GRAVITY_OVER_LENGTH = 9.81;
const DAMPING = 0.2;
const STEPS = 15;
const ITERATIONS = 8;
const Q_THETA = 1;
const Q_OMEGA = 0.1;
const Q_CONTROL = 0.1;
const QF_THETA = 10;
const QF_OMEGA = 1;
const CONTROL_LIMIT = 5;
const START: Vec2 = [1, 0];

function dynamics(x: Vec2, u: number): Vec2 {
    const [theta, omega] = x;
    return [
        theta + DT * omega,
        omega + DT * (-GRAVITY_OVER_LENGTH * Math.sin(theta) - DAMPING * omega + u),
    ];
}

function stageCost(x: Vec2, u: number): number {
    return 0.5 * (Q_THETA * x[0] ** 2 + Q_OMEGA * x[1] ** 2 + Q_CONTROL * u * u);
}

function terminalCost(x: Vec2): number {
    return 0.5 * (QF_THETA * x[0] ** 2 + QF_OMEGA * x[1] ** 2);
}

function totalCost(states: Vec2[], controls: number[]): number {
    let cost = 0;
    for (let t = 0; t < controls.length; t += 1) cost += stageCost(states[t] as Vec2, controls[t] as number);
    return cost + terminalCost(states[states.length - 1] as Vec2);
}

function rollout(controls: number[]): Vec2[] {
    const states: Vec2[] = [[...START] as Vec2];
    for (let t = 0; t < controls.length; t += 1) states.push(dynamics(states[t] as Vec2, controls[t] as number));
    return states;
}

interface BackwardResult {
    ks: number[];
    Ks: Vec2[];
    vx: Vec2;
    vxx: [Vec2, Vec2];
}

function backward(states: Vec2[], controls: number[]): BackwardResult {
    const last = states[states.length - 1] as Vec2;
    let vx: Vec2 = [QF_THETA * last[0], QF_OMEGA * last[1]];
    let vxx: [Vec2, Vec2] = [
        [QF_THETA, 0],
        [0, QF_OMEGA],
    ];
    const ks = new Array<number>(controls.length).fill(0);
    const Ks = new Array<Vec2>(controls.length).fill([0, 0]);

    for (let t = controls.length - 1; t >= 0; t -= 1) {
        const x = states[t] as Vec2;
        const u = controls[t] as number;
        const theta = x[0];
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const fx: [Vec2, Vec2] = [
            [1, DT],
            [-DT * GRAVITY_OVER_LENGTH * cos, 1 - DT * DAMPING],
        ];
        const fu: Vec2 = [0, DT];

        const lx: Vec2 = [Q_THETA * theta, Q_OMEGA * x[1]];
        const lu = Q_CONTROL * u;

        const fxTvx: Vec2 = [
            vx[0] * fx[0][0] + vx[1] * fx[1][0],
            vx[0] * fx[0][1] + vx[1] * fx[1][1],
        ];
        const qx: Vec2 = [lx[0] + fxTvx[0], lx[1] + fxTvx[1]];
        const qu = lu + fu[0] * vx[0] + fu[1] * vx[1];

        const vf: [Vec2, Vec2] = [
            [vxx[0][0] * fx[0][0] + vxx[0][1] * fx[1][0], vxx[0][0] * fx[0][1] + vxx[0][1] * fx[1][1]],
            [vxx[1][0] * fx[0][0] + vxx[1][1] * fx[1][0], vxx[1][0] * fx[0][1] + vxx[1][1] * fx[1][1]],
        ];
        const qxx: [Vec2, Vec2] = [
            [
                Q_THETA + fx[0][0] * vf[0][0] + fx[1][0] * vf[1][0] + vx[1] * DT * GRAVITY_OVER_LENGTH * sin,
                fx[0][0] * vf[0][1] + fx[1][0] * vf[1][1],
            ],
            [
                fx[0][1] * vf[0][0] + fx[1][1] * vf[1][0],
                Q_OMEGA + fx[0][1] * vf[0][1] + fx[1][1] * vf[1][1],
            ],
        ];
        const qx1: Vec2 = [fu[0] * vf[0][0] + fu[1] * vf[1][0], fu[0] * vf[0][1] + fu[1] * vf[1][1]];
        const quu = Math.max(1e-9, Q_CONTROL + fu[0] * (vxx[0][0] * fu[0] + vxx[0][1] * fu[1]) + fu[1] * (vxx[1][0] * fu[0] + vxx[1][1] * fu[1]));

        const k = -qu / quu;
        const K: Vec2 = [-qx1[0] / quu, -qx1[1] / quu];
        ks[t] = k;
        Ks[t] = K;

        vx = [qx[0] + qx1[0] * k, qx[1] + qx1[1] * k];
        vxx = [
            [qxx[0][0] - (qx1[0] * qx1[0]) / quu, qxx[0][1] - (qx1[0] * qx1[1]) / quu],
            [qxx[1][0] - (qx1[1] * qx1[0]) / quu, qxx[1][1] - (qx1[1] * qx1[1]) / quu],
        ];
    }
    return { ks, Ks, vx, vxx };
}

function clampControl(value: number): number {
    return Math.max(-CONTROL_LIMIT, Math.min(CONTROL_LIMIT, value));
}

/**
 * The differential dynamic programming generator.
 *
 * @param input `{ iterations }` - optional cap on the outer iterations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { iterations?: number } | null) ?? {};
    const iterations = Math.max(1, Math.min(Math.floor(task.iterations ?? ITERATIONS), 20));

    let controls = new Array<number>(STEPS - 1).fill(0);
    let states = rollout(controls);
    let cost = totalCost(states, controls);
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        trial: boolean[] = [],
    ): VisualFrame => {
        const entities: VisualEntity[] = states.map((x, t) => {
            const state: EntityState = trial[t] ? "comparing" : "sorted";
            return {
                id: `x-${t}`,
                type: "node" as const,
                label: t < controls.length ? (controls[t] as number).toFixed(2) : "",
                value: [x[0], x[1]],
                state,
                x: 20 + t * 45,
                y: 110 - x[0] * 60,
                width: 0,
                height: 0,
                metadata: {
                    theta: x[0],
                    omega: x[1],
                    u: controls[t] ?? 0,
                    t,
                },
            };
        });
        const edges: VisualFrame["edges"] = [];
        for (let t = 0; t < states.length - 1; t += 1) {
            edges.push({
                id: `e-${t}`,
                sourceId: `x-${t}`,
                targetId: `x-${t + 1}`,
                label: "",
                state: trial[t] ? "comparing" : "path",
                directed: true,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { cost, ...meta },
        };
    };

    yield frame(0, `Start at angle ${START[0]} with zero controls; the initial cost is ${cost.toFixed(4)}.`, {
        controls: [...controls],
        states: states.map((x) => [x[0], x[1]]),
    });

    const costHistory: number[] = [cost];
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const { ks, Ks, vx, vxx } = backward(states, controls);
        yield frame(1, `Backward pass ${iteration}: the quadratic model at the start has gradient (${vx[0].toFixed(3)}, ${vx[1].toFixed(3)}).`, {
            vx,
            vxx,
        });

        yield frame(2, `Gains: feedforward k ranges over [${Math.min(...ks).toFixed(3)}, ${Math.max(...ks).toFixed(3)}] and feedback K steers deviations back.`, {
            ks: [...ks],
            Ks: Ks.map((K) => [K[0], K[1]]),
        });

        const forwardPass = (alpha: number): { controls: number[]; states: Vec2[]; cost: number } => {
            const nextControls: number[] = [];
            const nextStates: Vec2[] = [[...START] as Vec2];
            let x = nextStates[0] as Vec2;
            for (let t = 0; t < controls.length; t += 1) {
                const u = clampControl(
                    (controls[t] ?? 0) +
                        alpha *
                            ((ks[t] ?? 0) +
                                (Ks[t]?.[0] ?? 0) * (x[0] - (states[t]?.[0] ?? 0)) +
                                (Ks[t]?.[1] ?? 0) * (x[1] - (states[t]?.[1] ?? 0))),
                );
                nextControls.push(u);
                x = dynamics(x, u);
                nextStates.push(x);
            }
            return { controls: nextControls, states: nextStates, cost: totalCost(nextStates, nextControls) };
        };

        let alpha = 1;
        let accepted = false;
        let trialStates = states;
        let trialControls = controls;
        let trialCost = cost;
        while (alpha > 0.03) {
            const trial = forwardPass(alpha);
            trialStates = trial.states;
            trialControls = trial.controls;
            trialCost = trial.cost;
            accepted = trialCost <= cost;
            if (accepted) break;
            alpha /= 2;
        }

        yield frame(
            3,
            `Forward trial with alpha = ${alpha.toFixed(3)}: cost ${trialCost.toFixed(4)} versus ${cost.toFixed(4)}.`,
            { alpha, trialCost, accepted },
            trialStates.map(() => true),
        );

        if (accepted) {
            states = trialStates;
            controls = trialControls;
            cost = trialCost;
            costHistory.push(cost);
        }

        yield frame(4, accepted ? `Accept the trial; the cost is now ${cost.toFixed(4)}.` : "Reject the trial and keep the previous trajectory.", {
            accepted,
            iteration,
            costHistory: [...costHistory],
        });
    }

    yield frame(5, `Done after ${iterations} iterations: cost ${cost.toFixed(4)}, controls [${controls.map((u) => u.toFixed(2)).join(", ")}].`, {
        answer: cost,
        controls: [...controls],
        states: states.map((x) => [x[0], x[1]]),
        costHistory: [...costHistory],
    });
}

const module: AlgorithmModule = {
    id: "differential-dynamic-programming",
    name: "Differential Dynamic Programming",
    category: "dynamic-programming",
    complexity: { time: "O(iterations * horizon)", space: "O(horizon)" },
    defaultInput: { iterations: ITERATIONS },
    visualType: "graph",
    run,
    pseudocode: [
        "given x_0, a horizon N, and an initial control sequence",
        "backward: expand V and Q to second order around the nominal trajectory",
        "gains: k <- -Quu^{-1} Qu and K <- -Quu^{-1} Qux",
        "forward: roll out u' <- u + alpha (k + K (x - x_nominal)) with a line search on alpha",
        "accept the rollout if its cost does not increase, then repeat",
        "done: return the optimized trajectory and controls",
    ],
    education: {
        intuition:
            "The Bellman recursion is exact but its value function is usually too complicated to store. DDP keeps only a quadratic model of it at the current trajectory: expand the cost-to-go, minimize the control part exactly, and propagate the improved model backward. The feedforward term says how to change the controls, the feedback gain says how to react to deviations, and the line search keeps every accepted step from making things worse.",
        invariants: [
            "The backward pass ends with the exact Hessian of the terminal cost.",
            "Q_uu is positive at every step because the control cost is positive and V_xx stays positive semidefinite.",
            "The line search only accepts a rollout whose cost is at most the previous cost.",
            "Every rollout satisfies the dynamics exactly by construction.",
        ],
        correctness:
            "At each step Q is the second-order Taylor model of l(x,u) + V'(f(x,u)), so minimizing it gives the locally optimal control perturbation k + K (x - x_nominal). Substituting that minimizer back gives the new value gradient and Hessian by the Schur complement of Q_uu in Q, which is exactly the update used. When the model is exact, as for a linear system with quadratic cost, the backward pass reproduces the Riccati recursion and the forward pass reaches the optimal trajectory. For a nonlinear problem the model is only local, so the line search is what guarantees monotone improvement.",
        complexityRationale:
            "Each time step does a fixed number of 2 by 2 matrix operations, so one backward pass is O(N). The line search repeats the forward rollout O(log(1/alpha)) times in the worst case, each O(N). The horizon arrays for states, controls, and gains take O(N) space.",
        uses: [
            "Trajectory optimization for robot arms and quadrotors",
            "Optimal control of nonlinear dynamical systems",
            "Model-based reinforcement learning and MPC",
            "Teaching the link between Bellman recursion and Newton's method",
        ],
        references: [
            "Mayne, D. Q., 'A second-order gradient method for determining optimal trajectories of non-linear discrete-time systems', International Journal of Control 3(1), 1966",
            "Jacobson, D. H. and Mayne, D. Q., Differential Dynamic Programming, Elsevier, 1970",
            "Tassa, Y., Mansard, N., and Todorov, E., 'Control-limited differential dynamic programming', ICRA 2014",
        ],
        workedExample:
            "For a single step with state x and control u, suppose V'(f(x,u)) has gradient g and Hessian H at the nominal point. Then Q_u = Q_CONTROL u + f_u^T g and Q_uu = Q_CONTROL + f_u^T H f_u. With f_u = (0, DT) and DT = 0.1, the gain is k = -Q_u / Q_uu. Applying u + k once lowers the one-step cost, and the Schur complement Q_xx - Q_ux^2 / Q_uu gives the curvature that the next backward step reuses.",
    },
};

export default module;

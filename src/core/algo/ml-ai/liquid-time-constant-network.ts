/**
 * liquid-time-constant-network.ts - Liquid Time-Constant Neural Unit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A liquid time-constant (LTC) unit is a continuous-time recurrent neuron whose
 * time constant depends on the current state and input. For each unit i the
 * state obeys
 *
 *     dx_i/dt = -x_i / tau_i + tanh(W_i . x + U_i u + b_i)
 *     tau_i   = 1 / (1 + exp(-(a_i + V_i . x + Q_i u)))
 *
 * so the same network can react quickly or slowly as the input changes. The
 * module integrates the system with explicit Euler steps and draws the state
 * trajectory in the plane.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * n^2) for n state units
 *   Space: O(steps * n) for the drawn trajectory and O(n^2) for the weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each state vector is a point; consecutive states are joined by edges.
 *   - The newest point is highlighted; the input value travels in meta.
 *   - meta also carries the time constants, drive, and derivative.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface LtcInput {
    steps?: number;
    dt?: number;
    x0?: number[];
    input?: number[];
    w?: number[][];
    u?: number[];
    b?: number[];
    v?: number[][];
    q?: number[];
    a?: number[];
}

/** Dot product of a weight row and a state vector. */
function dot(row: number[], vector: number[]): number {
    let total = 0;
    for (let i = 0; i < row.length; i += 1) {
        total += (row[i] ?? 0) * (vector[i] ?? 0);
    }
    return total;
}

/** Build the phase-portrait entities for the states visited so far. */
function makePath(
    path: number[][],
    state: EntityState,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = path.map((point, index) => ({
        id: `state-${index}`,
        type: "node" as const,
        label: index === path.length - 1 ? `t=${index}` : String(index),
        value: [point[0] ?? 0, point[1] ?? 0],
        state: index === path.length - 1 ? state : "visited",
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, x0: point[0] ?? 0, x1: point[1] ?? 0 },
    }));
    const edges: VisualEdge[] = [];
    for (let index = 1; index < path.length; index += 1) {
        edges.push({
            id: `edge-${index}`,
            sourceId: `state-${index - 1}`,
            targetId: `state-${index}`,
            label: "",
            state: "path",
            directed: true,
        });
    }
    return { entities, edges };
}

/** The liquid time-constant generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LtcInput | null) ?? {};
    // shortcut: steps capped at 200 to bound the frame count, raise for longer integrations
    const steps = Math.min(
        200,
        Math.max(1, Math.floor(typeof task.steps === "number" ? task.steps : 20)),
    );
    const dt = typeof task.dt === "number" && task.dt > 0 ? task.dt : 0.1;
    const w = task.w ?? [
        [0.5, -0.4],
        [0.3, 0.6],
    ];
    const u = task.u ?? [0.8, -0.5];
    const b = task.b ?? [0.1, -0.1];
    const v = task.v ?? [
        [0.2, 0.1],
        [-0.1, 0.3],
    ];
    const q = task.q ?? [0.4, -0.2];
    const a = task.a ?? [0, 0];
    let x =
        Array.isArray(task.x0) && task.x0.length >= 2
            ? [task.x0[0] ?? 0, task.x0[1] ?? 0]
            : [0.1, -0.1];
    const inputs = Array.isArray(task.input) ? task.input : null;

    const path: number[][] = [x.slice()];
    let lastTau = [1, 1];
    let step = 0;
    const initial = makePath(path, "active");
    yield {
        stepNumber: step,
        entities: initial.entities,
        edges: initial.edges,
        description: `Initialize the state x = (${(x[0] ?? 0).toFixed(3)}, ${(x[1] ?? 0).toFixed(3)}) with step size ${dt}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { t: 0, u: 0, x0: x[0], x1: x[1], tau0: 0.5, tau1: 0.5, dx0: 0, dx1: 0 },
    };
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        const driveInput = inputs ? (inputs[t] ?? 0) : Math.sin(0.4 * t);
        const tau = [0, 1].map(
            (i) =>
                1 / (1 + Math.exp(-((a[i] ?? 0) + dot(v[i] ?? [], x) + (q[i] ?? 0) * driveInput))),
        );
        lastTau = tau;
        const tauView = makePath(path, "comparing");
        yield {
            stepNumber: step,
            entities: tauView.entities,
            edges: tauView.edges,
            description: `t = ${t}: input ${driveInput.toFixed(3)} sets tau = (${(tau[0] ?? 0).toFixed(3)}, ${(tau[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                t,
                u: driveInput,
                x0: x[0],
                x1: x[1],
                tau0: tau[0],
                tau1: tau[1],
                dx0: 0,
                dx1: 0,
            },
        };
        step += 1;

        const drive = [0, 1].map((i) =>
            Math.tanh(dot(w[i] ?? [], x) + (u[i] ?? 0) * driveInput + (b[i] ?? 0)),
        );
        const dx = [0, 1].map((i) => -(x[i] ?? 0) / (tau[i] ?? 1) + (drive[i] ?? 0));
        const derivativeView = makePath(path, "comparing");
        yield {
            stepNumber: step,
            entities: derivativeView.entities,
            edges: derivativeView.edges,
            description: `Drive (${(drive[0] ?? 0).toFixed(3)}, ${(drive[1] ?? 0).toFixed(3)}) gives derivative (${(dx[0] ?? 0).toFixed(3)}, ${(dx[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                t,
                u: driveInput,
                x0: x[0],
                x1: x[1],
                tau0: tau[0],
                tau1: tau[1],
                dx0: dx[0],
                dx1: dx[1],
                drive0: drive[0],
                drive1: drive[1],
            },
        };
        step += 1;

        x = [0, 1].map((i) => (x[i] ?? 0) + dt * (dx[i] ?? 0));
        path.push(x.slice());
        const updateView = makePath(path, "highlight");
        yield {
            stepNumber: step,
            entities: updateView.entities,
            edges: updateView.edges,
            description: `Euler step: x becomes (${(x[0] ?? 0).toFixed(4)}, ${(x[1] ?? 0).toFixed(4)}).`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                t,
                u: driveInput,
                x0: x[0],
                x1: x[1],
                tau0: tau[0],
                tau1: tau[1],
                dx0: dx[0],
                dx1: dx[1],
            },
        };
        step += 1;
    }

    const finalView = makePath(path, "sorted");
    yield {
        stepNumber: step,
        entities: finalView.entities,
        edges: finalView.edges,
        description: `Finished after ${steps} steps: final state (${(x[0] ?? 0).toFixed(4)}, ${(x[1] ?? 0).toFixed(4)}).`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            t: steps,
            u: 0,
            x0: x[0],
            x1: x[1],
            tau0: lastTau[0],
            tau1: lastTau[1],
            dx0: 0,
            dx1: 0,
            done: true,
        },
    };
}

/** The liquid time-constant network module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A liquid time-constant neuron is a leaky integrator whose leak rate is not fixed. The state and the input together set how fast the neuron forgets its past, so the same unit can hold information during quiet stretches and respond quickly when the input changes. The nonlinear drive keeps the state bounded while the leak pulls it back toward rest.",
        invariants: [
            "Every time constant lies strictly between zero and one because it is a logistic of a real number.",
            "The drive term is bounded by plus or minus one because it passes through a hyperbolic tangent.",
            "An Euler step changes the state by exactly dt times the computed derivative.",
        ],
        correctness:
            "The continuous system is a leaky nonlinear ODE with a bounded vector field. Euler's method converges to its solution as dt tends to zero, and for small dt the forward Euler iterate is exactly the explicit update used here. The bounded drive and positive leak keep the trajectory in a compact region, so no step can diverge for the default parameters.",
        complexityRationale:
            "Each step multiplies the n by n weight matrices by the state, which costs O(n^2), and does that for the time constants, the drive, and the derivative. Over T steps the time is O(T n^2); the stored path of T states costs O(T n).",
        uses: [
            "Continuous-time control with input-dependent response speeds",
            "Modeling neural circuits whose time constants adapt to stimuli",
            "Compact recurrent controllers for robotics and sequence tasks",
        ],
        references: [
            "Hasani et al., Liquid Time-Constant Networks, AAAI, 2021",
            "Lechner et al., Neural Circuit Policies Enabling Auditable Autonomy, Nature Machine Intelligence, 2020",
        ],
        workedExample:
            "At t = 0 with state (0.1, -0.1) and input 0, the logistic terms give time constants near one half. The drive is tanh of a small linear combination, so the derivative is close to minus twice the state plus a small drive, and the first Euler step moves each coordinate by about a tenth of that derivative.",
    },
    id: "liquid-time-constant-network",
    name: "Liquid Time-Constant Network",
    category: "ml-ai",
    complexity: { time: "O(steps * n^2)", space: "O(steps * n)" },
    defaultInput: {
        steps: 20,
        dt: 0.1,
        x0: [0.1, -0.1],
        w: [
            [0.5, -0.4],
            [0.3, 0.6],
        ],
        u: [0.8, -0.5],
        b: [0.1, -0.1],
        v: [
            [0.2, 0.1],
            [-0.1, 0.3],
        ],
        q: [0.4, -0.2],
        a: [0, 0],
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the state x, the fixed weights, and the step size dt",
        "for each time step: read the input u and compute tau = 1 / (1 + exp(-(a + V x + Q u)))",
        "compute the drive tanh(W x + U u + b) and the derivative dx = -x / tau + drive",
        "update the state x = x + dt * dx",
        "done: report the final state",
    ],
};

export default module;

/**
 * lotka-volterra.ts - Lotka-Volterra Predator-Prey Dynamics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two coupled differential equations model a predator and its prey:
 *
 *   dx/dt = alpha x - beta x y      (prey grows, is eaten)
 *   dy/dt = delta x y - gamma y     (predators grow by eating, die otherwise)
 *
 * The nonzero equilibrium is x* = gamma / delta and y* = alpha / beta. Every
 * orbit is periodic and keeps the quantity
 *
 *   V(x, y) = delta x - gamma ln x + beta y - alpha ln y
 *
 * constant, because dV/dt cancels exactly along the flow. This module
 * integrates the system with fourth-order Runge-Kutta and reports V at every
 * recorded step, so the invariant is visible as a flat line of values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) with a constant number of evaluations per step
 *   Space: O(steps) for the recorded trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars per frame: prey (x) and predator (y) population.
 *   - The prey bar is GREEN (sorted) and the predator bar is PINK (pivot).
 *   - During the first step the stage being evaluated is YELLOW (comparing).
 *   - meta carries both populations, the conserved quantity, and the ranges.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    alpha: number;
    beta: number;
    delta: number;
    gamma: number;
    prey: number;
    predator: number;
    dt: number;
    steps: number;
}

const DEFAULT_TASK: Task = {
    alpha: 1.1,
    beta: 0.4,
    delta: 0.1,
    gamma: 0.4,
    prey: 10,
    predator: 5,
    dt: 0.05,
    steps: 160,
};

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const num = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : fallback;
    return {
        alpha: num(task.alpha, DEFAULT_TASK.alpha, 0.01, 5),
        beta: num(task.beta, DEFAULT_TASK.beta, 0.01, 5),
        delta: num(task.delta, DEFAULT_TASK.delta, 0.01, 5),
        gamma: num(task.gamma, DEFAULT_TASK.gamma, 0.01, 5),
        prey: num(task.prey, DEFAULT_TASK.prey, 0.1, 100),
        predator: num(task.predator, DEFAULT_TASK.predator, 0.1, 100),
        dt: num(task.dt, DEFAULT_TASK.dt, 0.001, 0.1),
        steps: Math.max(1, Math.min(240, Math.trunc(task.steps ?? DEFAULT_TASK.steps))),
    };
}

/** The vector field of the predator-prey system. */
function derivative(x: number, y: number, task: Task): [number, number] {
    const prey = task.alpha * x - task.beta * x * y;
    const predator = task.delta * x * y - task.gamma * y;
    return [prey, predator];
}

/** One classical Runge-Kutta step of size h. */
function rk4(x: number, y: number, h: number, task: Task): [number, number] {
    const [k1x, k1y] = derivative(x, y, task);
    const [k2x, k2y] = derivative(x + (h / 2) * k1x, y + (h / 2) * k1y, task);
    const [k3x, k3y] = derivative(x + (h / 2) * k2x, y + (h / 2) * k2y, task);
    const [k4x, k4y] = derivative(x + h * k3x, y + h * k3y, task);
    return [x + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x), y + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y)];
}

/** The invariant of the planar system; constant on every orbit. */
function conserved(x: number, y: number, task: Task): number {
    const safeX = Math.max(1e-9, x);
    const safeY = Math.max(1e-9, y);
    return task.delta * safeX - task.gamma * Math.log(safeX) + task.beta * safeY - task.alpha * Math.log(safeY);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const { dt, steps } = task;
    const equilibrium = { prey: task.gamma / task.delta, predator: task.alpha / task.beta };
    let x = task.prey;
    let y = task.predator;
    const xValues: number[] = [];
    const yValues: number[] = [];
    const vValues: number[] = [];
    const v0 = conserved(x, y, task);
    let active: "prey" | "predator" | "none" = "none";
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [
            {
                id: "bar-prey",
                type: "bar" as const,
                label: `prey ${x.toFixed(3)}`,
                value: x,
                state: (active === "prey" ? "comparing" : "sorted") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: x,
                metadata: { index: 0, species: "prey" },
            },
            {
                id: "bar-predator",
                type: "bar" as const,
                label: `predator ${y.toFixed(3)}`,
                value: y,
                state: (active === "predator" ? "comparing" : "pivot") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: y,
                metadata: { index: 1, species: "predator" },
            },
        ];
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                prey: Number(x.toFixed(9)),
                predator: Number(y.toFixed(9)),
                conserved: Number(conserved(x, y, task).toFixed(9)),
                conservedDrift: Number(Math.abs(conserved(x, y, task) - v0).toFixed(9)),
                equilibriumPrey: Number(equilibrium.prey.toFixed(9)),
                equilibriumPredator: Number(equilibrium.predator.toFixed(9)),
                dt,
                steps,
                ...extra,
            },
        };
    };

    yield frame(
        `Read alpha=${task.alpha}, beta=${task.beta}, delta=${task.delta}, gamma=${task.gamma}; equilibrium is (${equilibrium.prey.toFixed(3)}, ${equilibrium.predator.toFixed(3)}).`,
        0,
        { initialPrey: x, initialPredator: y, conservedInitial: Number(v0.toFixed(9)) },
    );

    for (let s = 0; s < steps; s += 1) {
        if (s === 0) {
            const [k1x, k1y] = derivative(x, y, task);
            yield frame(`Derivative at the start: dx/dt = ${k1x.toFixed(4)}, dy/dt = ${k1y.toFixed(4)}.`, 1, {
                step: s,
                stage: 1,
            });
            const [k2x, k2y] = derivative(x + (dt / 2) * k1x, y + (dt / 2) * k1y, task);
            yield frame(`Midpoint slopes average the field for a fourth-order estimate: (${k2x.toFixed(4)}, ${k2y.toFixed(4)}).`, 2, {
                step: s,
                stage: 2,
            });
        }

        active = "prey";
        const [nx, ny] = rk4(x, y, dt, task);
        x = nx;
        y = ny;
        yield frame(`Update with the weighted slopes: prey ${x.toFixed(4)}, predator ${y.toFixed(4)}.`, 3, { step: s });
        active = "predator";
        xValues.push(x);
        yValues.push(y);
        vValues.push(conserved(x, y, task));
        yield frame(
            `Record step ${s + 1}: V = ${conserved(x, y, task).toFixed(6)}, drift ${Math.abs(conserved(x, y, task) - v0).toExponential(2)}.`,
            4,
            { step: s },
        );
    }

    const maxDrift = vValues.reduce((worst, value) => Math.max(worst, Math.abs(value - v0)), 0);
    yield frame(`Repeat for ${steps} step(s); the invariant V moved by at most ${maxDrift.toExponential(3)}.`, 5, {
        maxDrift: Number(maxDrift.toExponential(6)),
    });

    active = "none";
    yield frame(
        `Done: prey ranges ${Math.min(...xValues).toFixed(3)}..${Math.max(...xValues).toFixed(3)} and predator ranges ${Math.min(...yValues).toFixed(3)}..${Math.max(...yValues).toFixed(3)} around the equilibrium.`,
        6,
        {
            preyMin: Number(Math.min(...xValues).toFixed(9)),
            preyMax: Number(Math.max(...xValues).toFixed(9)),
            predatorMin: Number(Math.min(...yValues).toFixed(9)),
            predatorMax: Number(Math.max(...yValues).toFixed(9)),
            conservedFinal: Number(conserved(x, y, task).toFixed(9)),
            maxDrift: Number(maxDrift.toExponential(6)),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "More prey feeds more predators, and more predators eat more prey. That delayed feedback turns a simple pair of growth equations into a cycle: prey boom, predators follow, prey crash, predators starve, prey recover. The state circles the equilibrium without spiraling in or out, which is why a single quantity stays exactly constant along every orbit.",
        invariants: [
            "Both populations stay positive for positive initial values.",
            "The equilibrium (gamma/delta, alpha/beta) is fixed by the flow.",
            "V(x, y) = delta x - gamma ln x + beta y - alpha ln y is constant along exact orbits.",
            "Near the equilibrium the orbit is closed and traversed counterclockwise in the phase plane.",
        ],
        correctness:
            "Differentiating V along a solution gives dV/dt = (delta - gamma/x) x' + (beta - alpha/y) y'. Substituting the field, x' = x(alpha - beta y) and y' = y(delta x - gamma), both terms become (delta x - gamma)(alpha - beta y) and its negative, so the sum is identically zero. Hence V is a first integral and each level set is invariant. The Runge-Kutta scheme does not preserve V exactly, but its error per step is O(h^5), so the drift over a fixed horizon shrinks as the fourth power of the step size, which is what the reported drift measures.",
        complexityRationale:
            "Each step evaluates the vector field four times and updates two numbers, so the work is constant per step and O(steps) overall. Keeping the prey, predator, and invariant for every recorded step costs O(steps) space.",
        uses: [
            "Teaching oscillatory dynamics and conserved quantities",
            "Modeling simple ecosystems, chemical oscillators, and predator-prey fisheries",
            "Benchmarking numerical integrators on a system with a known invariant",
            "Explaining the phase-plane picture behind more detailed population models",
        ],
        references: [
            "A. Lotka, Elements of Physical Biology, Williams and Wilkins, 1925",
            "V. Volterra, Variazioni e fluttuazioni del numero d'individui in specie animali conviventi, 1926",
            "S. Strogatz, Nonlinear Dynamics and Chaos, Chapter 6",
        ],
        workedExample:
            "With alpha = 1.1, beta = 0.4, delta = 0.1, gamma = 0.4 the equilibrium is (4, 2.75). Starting from (10, 5) the prey is above equilibrium and the predator below, so the prey first grows, the predator then grows, the prey falls below equilibrium, and the predator follows it down. Over one orbit V returns to its starting value while x and y each sweep between a minimum and a maximum.",
    },
    id: "lotka-volterra",
    name: "Lotka-Volterra Predator-Prey",
    category: "computational-biology",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "array",
    run,
    pseudocode: [
        "read the rates and the initial populations",
        "compute the derivative at the current state",
        "average the derivatives at the midpoints for a fourth-order estimate",
        "update the prey and predator with the weighted derivative",
        "record the populations and the conserved quantity V",
        "repeat for the requested number of steps",
        "done: report the ranges and the drift of V",
    ],
};

export default module;

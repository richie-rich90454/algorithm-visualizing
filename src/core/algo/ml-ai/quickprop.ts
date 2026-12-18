/**
 * quickprop.ts - Quickprop Second-Order Optimizer
 *
 * Quickprop (Fahlman, 1988) speeds up backpropagation with a per-weight
 * second-order step. When the slope changes sign, the minimum lies between the
 * last two iterates, so a secant (Newton) step jumps straight to it:
 *
 *     delta = g / (gPrev - g) * deltaPrev
 *
 * Otherwise it falls back to plain momentum, and the step is capped at
 * maxGrowth times the previous step to keep the approximation from exploding.
 *
 * Time O(steps) for the trajectory; space O(steps) for the recorded table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface QuickpropStep {
    step: number;
    /** Parameter after the update. */
    w: number;
    /** Gradient at the parameter before the update. */
    gradient: number;
    /** Step applied to reach this row. */
    delta: number;
    /** Quadratic loss 0.5 (w - target)^2 after the update. */
    loss: number;
    branch: "secant" | "momentum";
    clamped: boolean;
}

export interface QuickpropOptions {
    w0?: number;
    target?: number;
    eta?: number;
    mu?: number;
    maxGrowth?: number;
    steps?: number;
}

/** Simulate Quickprop on a one-dimensional quadratic loss. */
export function quickpropHistory(options: QuickpropOptions = {}): QuickpropStep[] {
    const w0 = options.w0 ?? 6;
    const target = options.target ?? 0;
    const eta = options.eta ?? 0.1;
    const mu = options.mu ?? 0.8;
    const maxGrowth = options.maxGrowth ?? 1.75;
    const steps = Math.max(1, Math.floor(options.steps ?? 10));

    let w = w0;
    let deltaPrev = 0;
    let gPrev: number | null = null;
    const history: QuickpropStep[] = [
        {
            step: 0,
            w,
            gradient: w - target,
            delta: 0,
            loss: 0.5 * (w - target) ** 2,
            branch: "momentum",
            clamped: false,
        },
    ];

    for (let s = 1; s <= steps; s += 1) {
        const g = w - target;
        let branch: "secant" | "momentum" = "momentum";
        let delta: number;
        if (gPrev !== null && g * gPrev < 0 && gPrev !== g) {
            branch = "secant";
            delta = (g / (gPrev - g)) * deltaPrev;
        } else {
            delta = mu * deltaPrev - eta * g;
        }
        let clamped = false;
        if (deltaPrev !== 0) {
            const limit = maxGrowth * Math.abs(deltaPrev);
            if (Math.abs(delta) > limit) {
                delta = Math.sign(delta) * limit;
                clamped = true;
            }
        }
        w += delta;
        history.push({
            step: s,
            w,
            gradient: g,
            delta,
            loss: 0.5 * (w - target) ** 2,
            branch,
            clamped,
        });
        deltaPrev = delta;
        gPrev = g;
        if (Math.abs(w - target) < 1e-9) break;
    }
    return history;
}

/** Build the step table, revealing rows up to `visible` and highlighting one column. */
function makeCells(history: QuickpropStep[], visible: number, activeCol: number): VisualEntity[] {
    const columns = ["w", "g", "delta", "loss"];
    const entities: VisualEntity[] = [];
    history.slice(0, visible).forEach((row, r) => {
        const values = [row.w, row.gradient, row.delta, row.loss];
        columns.forEach((column, c) => {
            const state: EntityState = c === activeCol ? "comparing" : "sorted";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: `${column} ${(values[c] as number).toFixed(4)}`,
                value: values[c] as number,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, branch: row.branch },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QuickpropOptions | null) ?? {};
    const history = quickpropHistory(task);
    const target = task.target ?? 0;
    const last = history[history.length - 1] as QuickpropStep;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(history, 1, -1),
        edges: [],
        description: `Quickprop from w0 = ${(history[0] as QuickpropStep).w} toward target ${target}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { target, steps: history.length - 1, w: (history[0] as QuickpropStep).w },
    };
    step += 1;

    for (let i = 1; i < history.length; i += 1) {
        const row = history[i] as QuickpropStep;
        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 1),
            edges: [],
            description: `Step ${row.step}: gradient ${row.gradient.toFixed(4)} at the previous parameter.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { target, step: row.step, gradient: row.gradient, w: row.w },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 2),
            edges: [],
            description:
                row.branch === "secant"
                    ? `Slope changed sign: secant step ${row.delta.toFixed(4)} = g / (gPrev - g) * deltaPrev.`
                    : `Same slope direction: momentum step ${row.delta.toFixed(4)} = mu * deltaPrev - eta * g.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { target, step: row.step, delta: row.delta, branch: row.branch },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 2),
            edges: [],
            description: row.clamped
                ? `Step capped at maxGrowth times the previous magnitude, now ${row.delta.toFixed(4)}.`
                : `Step ${row.delta.toFixed(4)} is within maxGrowth times the previous magnitude.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { target, step: row.step, delta: row.delta, clamped: row.clamped },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 0),
            edges: [],
            description: `Update w = ${row.w.toFixed(4)}, loss ${row.loss.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { target, step: row.step, w: row.w, loss: row.loss },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(history, history.length, -1),
        edges: [],
        description: `Done: final w = ${last.w.toFixed(6)}, loss ${last.loss.toExponential(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { target, finalW: last.w, finalLoss: last.loss, steps: history.length - 1 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Momentum keeps pushing in the direction it has been moving, which is helpful on long slopes but overshoots near a minimum. Quickprop notices when the slope flips sign, meaning the minimum was crossed, and uses the two most recent slopes to fit a parabola and jump directly to its vertex. It is a cheap Newton step that needs no Hessian, just the previous gradient and step, with a cap so a bad parabola cannot launch the weights away.",
        invariants: [
            "The loss is the quadratic 0.5 (w - target)^2, so the gradient is w - target.",
            "On the secant branch with no cap, one step lands exactly on the minimum of a quadratic.",
            "The absolute step never exceeds maxGrowth times the previous step once a step exists.",
        ],
        correctness:
            "For a quadratic the slope difference gPrev - g equals the negative of the last step, so the secant formula g/(gPrev-g)*deltaPrev simplifies to -g and the next parameter becomes w - g, the exact minimizer. Away from the crossing the update is ordinary momentum, which is why the method behaves like accelerated gradient descent on the way down. The cap only bounds the second-order extrapolation and does not change the fixed point, which remains the minimum.",
        complexityRationale:
            "Each iteration performs a constant number of arithmetic operations, so the trajectory over T steps costs O(T) time. Recording every row for the visualization costs O(T) space.",
        uses: [
            "Speeding up training of small neural networks",
            "Second-order-ish optimization when a Hessian is too expensive",
            "Teaching the secant idea behind quasi-Newton methods",
        ],
        references: [
            "S. E. Fahlman, An Empirical Study of Learning Speed in Back-Propagation Networks, CMU Technical Report, 1988",
            "J. Nocedal and S. Wright, Numerical Optimization, Chapter 6 on secant methods",
        ],
        workedExample:
            "Starting at w = 6 with target 0, the momentum phase walks the parameter down to about -0.47. At the next step the slope is positive at the previous point and negative now, so the secant step from deltaPrev about -1.04 and slopes 0.58 and -0.47 gives about 0.47, landing exactly on the target.",
    },
    id: "quickprop",
    name: "Quickprop Optimizer",
    category: "ml-ai",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { w0: 6, target: 0, eta: 0.1, mu: 0.8, maxGrowth: 1.75, steps: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize w, the previous gradient gPrev, and the previous step deltaPrev",
        "compute the gradient g of the loss at w",
        "take the secant step g / (gPrev - g) * deltaPrev if the sign flipped, otherwise the momentum step mu * deltaPrev - eta * g",
        "clamp the step to maxGrowth times the previous magnitude",
        "update w = w + delta and record the loss",
        "done: report the final parameter and loss",
    ],
};

export default module;

/**
 * shooting-method.ts - Shooting Method for Boundary Value Problems
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A boundary value problem fixes y at both ends of an interval, but an
 * initial value solver needs a slope at the start. The shooting method turns
 * the guesses into a root-finding problem: integrate with a trial slope, see
 * how far the endpoint misses the second boundary value, and correct the slope
 * with a secant step. Each iteration is one ODE solve, and the process stops
 * when the endpoint residual is small. The demo solves y'' = -y on [0, pi/2]
 * with y(0) = 0 and y(pi/2) = 1, whose exact solution is sin(x).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * steps) RK4 evaluations
 *   Space: O(steps) for the trajectory samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the slope, the endpoint value, the target, and the residual.
 *   - The bar under work is CYAN; the final frame is green at convergence.
 *   - Metadata carries the last trajectory so the curve can be inspected.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ShootingInput {
    a?: number;
    b?: number;
    ya?: number;
    yb?: number;
    slope?: number;
    tol?: number;
    maxIterations?: number;
    steps?: number;
}

/** One RK4 step for the system y' = v, v' = -y. */
function rk4Step(y: number, v: number, h: number): [number, number] {
    const f = (_x: number, yy: number, vv: number): [number, number] => [vv, -yy];
    const [k1y, k1v] = f(0, y, v);
    const [k2y, k2v] = f(0, y + (h / 2) * k1y, v + (h / 2) * k1v);
    const [k3y, k3v] = f(0, y + (h / 2) * k2y, v + (h / 2) * k2v);
    const [k4y, k4v] = f(0, y + h * k3y, v + h * k3v);
    return [
        y + (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y),
        v + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
    ];
}

/** Integrate from a with the given slope and return the endpoint and path. */
function integrate(
    slope: number,
    a: number,
    b: number,
    ya: number,
    steps: number,
): { yEnd: number; trajectory: number[] } {
    const h = (b - a) / steps;
    let y = ya;
    let v = slope;
    const trajectory: number[] = [y];
    for (let i = 0; i < steps; i += 1) {
        const next = rk4Step(y, v, h);
        y = next[0];
        v = next[1];
        trajectory.push(y);
    }
    return { yEnd: y, trajectory };
}

function makeBars(
    slope: number,
    yEnd: number,
    target: number,
    residual: number,
    active: number,
): VisualEntity[] {
    const values = [slope, yEnd, target, residual];
    const labels = ["slope", "y(b)", "target", "residual"];
    return values.map((value, index) => {
        const state: EntityState =
            index === active ? "comparing" : index < active ? "sorted" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${labels[index]}=${value.toFixed(5)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: labels[index] ?? "" },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ShootingInput | null) ?? {};
    const a = Number.isFinite(Number(task.a)) ? Number(task.a) : 0;
    const b = Number.isFinite(Number(task.b)) ? Number(task.b) : Math.PI / 2;
    const ya = Number.isFinite(Number(task.ya)) ? Number(task.ya) : 0;
    const yb = Number.isFinite(Number(task.yb)) ? Number(task.yb) : 1;
    const tol = Math.max(1e-12, Number(task.tol ?? 1e-6));
    const maxIterations = Math.max(
        1,
        Math.min(50, Math.floor(Number(task.maxIterations ?? 12)) || 12),
    );
    const steps = Math.max(4, Math.min(200, Math.floor(Number(task.steps ?? 16)) || 16));

    let step = 0;
    let lastTrajectory: number[] = [];
    const emit = (
        description: string,
        codeLineNumber: number,
        slope: number,
        yEnd: number,
        residual: number,
        active: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(slope, yEnd, yb, residual, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            a,
            b,
            ya,
            yb,
            slope,
            yEnd,
            residual: Math.abs(residual),
            trajectory: [...lastTrajectory],
            ...extra,
        },
    });

    yield emit(
        `Shoot the boundary value problem y'' = -y on [${a.toFixed(3)}, ${b.toFixed(3)}] with y(a) = ${ya} and y(b) = ${yb}.`,
        0,
        0,
        ya,
        yb - ya,
        0,
    );

    let s0 = Number.isFinite(Number(task.slope)) ? Number(task.slope) : 0;
    let s1 = s0 + 0.5;
    const first = integrate(s0, a, b, ya, steps);
    lastTrajectory = first.trajectory;
    let r0 = first.yEnd - yb;
    yield emit(
        `Integrate with the first slope guess ${s0.toFixed(5)}; the endpoint is ${first.yEnd.toFixed(5)}.`,
        1,
        s0,
        first.yEnd,
        r0,
        0,
        {
            iteration: 0,
            stepSize: (b - a) / steps,
        },
    );
    yield emit(
        `Compare y(b) = ${first.yEnd.toFixed(5)} with the target ${yb.toFixed(5)}: residual ${r0.toFixed(5)}.`,
        2,
        s0,
        first.yEnd,
        r0,
        1,
        {
            iteration: 0,
        },
    );

    let r1 = Number.NaN;
    let iteration = 0;
    let converged = Math.abs(r0) < tol;
    for (; iteration < maxIterations && !converged; iteration += 1) {
        const second = integrate(s1, a, b, ya, steps);
        lastTrajectory = second.trajectory;
        r1 = second.yEnd - yb;
        yield emit(
            `Integrate with the next slope ${s1.toFixed(5)}; the endpoint is ${second.yEnd.toFixed(5)}.`,
            1,
            s1,
            second.yEnd,
            r1,
            0,
            {
                iteration: iteration + 1,
                stepSize: (b - a) / steps,
            },
        );
        yield emit(
            `Compare y(b) = ${second.yEnd.toFixed(5)} with the target ${yb.toFixed(5)}: residual ${r1.toFixed(5)}.`,
            2,
            s1,
            second.yEnd,
            r1,
            1,
            {
                iteration: iteration + 1,
            },
        );
        if (Math.abs(r1) < tol) {
            converged = true;
            yield emit(
                `Residual ${Math.abs(r1).toExponential(2)} is inside the tolerance ${tol.toExponential(1)}; stop.`,
                3,
                s1,
                second.yEnd,
                r1,
                3,
                {
                    iteration: iteration + 1,
                },
            );
            break;
        }
        const denominator = r1 - r0;
        const s2 = Math.abs(denominator) > 1e-15 ? s1 - (r1 * (s1 - s0)) / denominator : s1 + 0.5;
        yield emit(
            `Secant step: slope ${s2.toFixed(5)} from residuals ${r0.toFixed(4)} and ${r1.toFixed(4)}.`,
            4,
            s2,
            second.yEnd,
            r1,
            3,
            {
                iteration: iteration + 1,
                nextSlope: s2,
            },
        );
        s0 = s1;
        r0 = r1;
        s1 = s2;
        if (iteration + 1 < maxIterations) {
            yield emit(
                `Repeat the integration with slope ${s1.toFixed(5)}.`,
                5,
                s1,
                second.yEnd,
                r1,
                0,
                {
                    iteration: iteration + 1,
                },
            );
        }
    }

    const final = integrate(s1, a, b, ya, steps);
    lastTrajectory = final.trajectory;
    const finalResidual = final.yEnd - yb;
    yield emit(
        `Keep the trajectory of slope ${s1.toFixed(5)}: ${steps + 1} samples from y(a) to y(b).`,
        6,
        s1,
        final.yEnd,
        finalResidual,
        1,
        {
            iteration,
            converged: Math.abs(finalResidual) < tol,
        },
    );
    yield emit(
        `Done: slope ${s1.toFixed(6)} gives y(b) = ${final.yEnd.toFixed(6)} against target ${yb.toFixed(6)}.`,
        7,
        s1,
        final.yEnd,
        finalResidual,
        1,
        { iteration, converged: Math.abs(finalResidual) < tol },
    );
}

const module: AlgorithmModule = {
    id: "shooting-method",
    name: "Shooting Method",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * steps)", space: "O(steps)" },
    defaultInput: {
        a: 0,
        b: Math.PI / 2,
        ya: 0,
        yb: 1,
        slope: 0,
        tol: 1e-6,
        maxIterations: 12,
        steps: 16,
    },
    visualType: "array",
    run,
    education: {
        intuition:
            "Think of a cannon aimed at a target: you choose the elevation, fire, see where the shot lands, and adjust. For a differential equation you choose the missing initial slope, integrate forward, and measure how far the endpoint is from the required boundary value. A secant step uses two shots to predict the slope that lands on target, and the process repeats until the miss is negligible.",
        invariants: [
            "Every trial integrates the same ODE from the same left boundary value.",
            "The residual is always y(b) minus the target boundary value.",
            "The secant update interpolates between the two most recent slope-residual pairs.",
        ],
        correctness:
            "For a linear boundary value problem the endpoint is an affine function of the initial slope, so the residual is linear and one secant step solves it exactly; for a nonlinear problem the secant iteration converges near a simple root. Each trial is a valid solution of the initial value problem by construction of RK4, so when the residual is within tolerance the trajectory satisfies both boundary conditions to that accuracy.",
        complexityRationale:
            "Each iteration performs one RK4 integration with a fixed number of steps, each step doing constant work, so the cost is iterations times steps. The trajectory keeps one number per step.",
        uses: [
            "Solving two-point boundary value problems in engineering",
            "Trajectory and orbit targeting",
            "Initializing relaxation and finite-difference solvers",
        ],
        references: [
            "Press et al., Numerical Recipes, chapter on two-point boundary value problems",
            "Stoer and Bulirsch, Introduction to Numerical Analysis, chapter 7",
        ],
        workedExample:
            "For y'' = -y with y(0) = 0 and y(pi/2) = 1, a slope of 0 gives an endpoint of 0 and a residual of -1; a slope of 0.5 gives 0.5. The secant line through these two points predicts slope 1, which reproduces the exact solution sin(x).",
    },
    pseudocode: [
        "start with the boundary values and two slope guesses",
        "integrate the initial value problem across the interval with RK4",
        "compare the computed endpoint value with the target",
        "stop when the residual is inside the tolerance",
        "update the slope with a secant step on the residual",
        "repeat the integration with the new slope",
        "keep the trajectory of the best slope found",
        "done: report the converged slope and trajectory",
    ],
};

export default module;

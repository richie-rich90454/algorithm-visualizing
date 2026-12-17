/**
 * parareal.ts - Parareal Parallel-in-Time Integration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Parareal splits a time interval into slices and combines a cheap coarse
 * propagator with an expensive fine one. A first coarse sweep gives a rough
 * trajectory. Each iteration solves every slice finely from the previous
 * iterate in parallel, solves the same slices coarsely, and corrects each
 * endpoint with coarse(new) + fine(old) - coarse(old). The correction sweeps
 * left to right, so information travels one slice further per iteration and
 * the iterate matches the fine solution after at most one iteration per slice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * slices * fineSteps) sequential work, with the fine
 *          solves of a single iteration independent across slices
 *   Space: O(slices) for the trajectory and O(slices * fineSteps) for the
 *          fine work arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five rows show the previous iterate, fine solves, both coarse solves,
 *     and the corrected iterate, one column per time point.
 *   - The slice being corrected is yellow; converged rows are green.
 *   - meta reports the maximum update size after each iteration.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FunctionName = "decay" | "logistic" | "cubic";

const FUNCTIONS: Record<FunctionName, (t: number, u: number) => number> = {
    decay: (_t, u) => -u,
    logistic: (_t, u) => u * (1 - u),
    cubic: (t) => t * t,
};

const ROWS = ["previous", "fine", "coarse old", "coarse new", "current"];

function makeCells(
    previous: number[],
    fine: number[],
    coarseOld: number[],
    coarseNew: number[],
    current: number[],
    activeRow: number,
    activeCol: number,
    done: boolean,
): VisualEntity[] {
    const rows = [previous, fine, coarseOld, coarseNew, current];
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, col) => {
            let state: EntityState = "idle";
            if (done) state = "sorted";
            else if (r === activeRow && col === activeCol) state = "comparing";
            else if (r === 0) state = "visited";
            cells.push({
                id: `cell-${r}-${col}`,
                type: "cell",
                label: value.toFixed(6),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col, role: ROWS[r] ?? "value" },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            intervals?: number;
            iterations?: number;
            fineSteps?: number;
            horizon?: number;
            u0?: number;
            fn?: string;
        } | null) ?? {};
    const intervals =
        typeof task.intervals === "number" && Number.isFinite(task.intervals)
            ? Math.max(2, Math.min(16, Math.floor(task.intervals)))
            : 8;
    const iterations =
        typeof task.iterations === "number" && Number.isFinite(task.iterations)
            ? Math.max(1, Math.min(intervals, Math.floor(task.iterations)))
            : 4;
    const fineSteps =
        typeof task.fineSteps === "number" && Number.isFinite(task.fineSteps)
            ? Math.max(1, Math.min(16, Math.floor(task.fineSteps)))
            : 4;
    const horizon =
        typeof task.horizon === "number" && Number.isFinite(task.horizon) && task.horizon > 0
            ? task.horizon
            : 4;
    const u0 = typeof task.u0 === "number" && Number.isFinite(task.u0) ? task.u0 : 1;
    const fnName: FunctionName = task.fn === "logistic" || task.fn === "cubic" ? task.fn : "decay";
    const f = FUNCTIONS[fnName];
    const dt = horizon / intervals;

    const coarse = (u: number, t: number): number => u + dt * f(t, u);
    const fine = (u: number, t: number): number => {
        let value = u;
        const h = dt / fineSteps;
        for (let step = 0; step < fineSteps; step += 1) {
            const time = t + step * h;
            const k1 = f(time, value);
            const k2 = f(time + h / 2, value + (h / 2) * k1);
            const k3 = f(time + h / 2, value + (h / 2) * k2);
            const k4 = f(time + h, value + h * k3);
            value += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        }
        return value;
    };

    let current = new Array<number>(intervals + 1).fill(u0);
    for (let n = 0; n < intervals; n += 1) current[n + 1] = coarse(current[n]!, n * dt);
    let previous = [...current];
    let fineValues = new Array<number>(intervals + 1).fill(0);
    let coarseOld = new Array<number>(intervals + 1).fill(0);
    let coarseNew = new Array<number>(intervals + 1).fill(0);
    let error = Number.POSITIVE_INFINITY;
    let iteration = 0;
    let done = false;

    let step = 0;
    const meta = (extra: Record<string, number | string | boolean | number[]> = {}) => ({
        rows: ROWS.length,
        cols: intervals + 1,
        intervals,
        iterations,
        fineSteps,
        horizon,
        u0,
        fn: fnName,
        iteration,
        previous: [...previous],
        fine: [...fineValues],
        coarseOld: [...coarseOld],
        coarseNew: [...coarseNew],
        current: [...current],
        error,
        done,
        ...extra,
    });

    const snap = (
        description: string,
        line: number,
        activeRow: number,
        activeCol: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(
            previous,
            fineValues,
            coarseOld,
            coarseNew,
            current,
            activeRow,
            activeCol,
            done,
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: meta(),
    });

    yield snap(
        `Divide [0, ${horizon}] into ${intervals} slice(s); coarse uses one Euler step and fine uses ${fineSteps} RK4 steps per slice.`,
        0,
        -1,
        -1,
    );
    yield snap(
        `Initial coarse sweep gives the starting trajectory, ending at ${current[intervals]!.toFixed(6)}.`,
        1,
        0,
        intervals,
    );

    for (let k = 0; k < iterations && !done; k += 1) {
        iteration = k + 1;
        previous = [...current];
        yield snap(
            `Iteration ${iteration}: correct every slice using the previous trajectory.`,
            2,
            0,
            -1,
        );

        fineValues = previous.map((value, n) =>
            n === 0 ? u0 : fine(previous[n - 1]!, (n - 1) * dt),
        );
        fineValues[0] = u0;
        yield snap(
            `Fine solves over all ${intervals} slices can run in parallel from the previous iterate.`,
            3,
            1,
            -1,
        );

        coarseOld = previous.map((value, n) =>
            n === 0 ? u0 : coarse(previous[n - 1]!, (n - 1) * dt),
        );
        coarseOld[0] = u0;
        yield snap(`Coarse solves of the same slices from the previous iterate.`, 4, 2, -1);

        const next = new Array<number>(intervals + 1).fill(u0);
        coarseNew = new Array<number>(intervals + 1).fill(u0);
        for (let n = 0; n < intervals; n += 1) {
            coarseNew[n + 1] = coarse(next[n]!, n * dt);
            next[n + 1] = coarseNew[n + 1]! + fineValues[n + 1]! - coarseOld[n + 1]!;
        }
        yield snap(
            `Coarse solves from the new corrected values, sweeping left to right.`,
            5,
            3,
            -1,
        );
        yield snap(
            `Corrected endpoint: coarse(new) + fine - coarse(old) for every slice.`,
            6,
            4,
            -1,
        );

        error = Math.max(...next.map((value, n) => Math.abs(value - previous[n]!)));
        current = next;
        done = error < 1e-10;
        yield snap(
            `Sweep complete: the largest update is ${error.toExponential(3)}; information moved one more slice.`,
            7,
            4,
            -1,
        );
        yield snap(
            done
                ? `Update below tolerance; the iterate matches the fine solution.`
                : `Update above tolerance; run another iteration or accept the approximation.`,
            8,
            4,
            -1,
        );
    }

    yield snap(
        `Done after ${iteration} iteration(s): trajectory ends at ${current[intervals]!.toFixed(10)} with update ${error.toExponential(3)}.`,
        9,
        -1,
        -1,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A coarse solver is cheap but inaccurate; a fine solver is accurate but expensive. Parareal runs the fine solver on every time slice in parallel using last iteration's starting values, then uses the coarse solver to propagate corrections sequentially. Each iteration lets accurate information travel one slice farther, so the method converges to the fine solution in at most as many iterations as slices.",
        invariants: [
            "The first time point always equals the initial condition u0.",
            "Each iteration's corrections use fine(previous) and both coarse solves of the same slice.",
            "The update error is non-increasing in exact arithmetic and reaches zero within the number of slices.",
        ],
        correctness:
            "Write the fine propagator as F and the coarse one as C. The Parareal update is u_{n+1}^{k+1} = C(u_n^{k+1}) + F(u_n^k) - C(u_n^k). If u^k already equals the fine trajectory, the correction is C(u_n^{k+1}) + F(u_n) - C(u_n) = C(u_n^{k+1}), and the recurrence reproduces the fine trajectory inductively. The error propagates one slice per sweep because slice n+1 uses the corrected value from slice n in the same sweep, so after N sweeps all slices are exact with respect to F.",
        complexityRationale:
            "Each iteration performs N fine solves of m steps and 2N coarse solves, so the work is O(iterations * N * m) with the N fine solves independent across slices. Storing the trajectory is O(N), and the fine solver's per-slice work arrays are O(N * m).",
        uses: [
            "Parallel-in-time simulation of differential equations",
            "Speeding up long time-domain simulations on many cores",
            "Coupling cheap and expensive physical models",
        ],
        references: [
            "Lions, Maday and Turinici, Resolution d'EDP par un schema en temps parareel, 2001",
            "Bal and Maday, A posteriori error analysis of the parareal algorithm, 2010",
        ],
        workedExample:
            "For u' = -u on [0, 4] with eight slices and one Euler coarse step, the first coarse sweep underestimates the decay. Iteration one makes slice 0 exact and corrects slice 1, iteration two extends that to slice 2, and after eight iterations every slice equals the fine RK4 solution.",
    },
    id: "parareal",
    name: "Parareal Integration",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * slices * fineSteps)", space: "O(slices * fineSteps)" },
    defaultInput: { intervals: 8, iterations: 4, fineSteps: 4, horizon: 4, u0: 1, fn: "decay" },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a coarse step and a fine step for the time interval",
        "solve the whole interval with the coarse solver to get an initial guess",
        "for each Parareal iteration",
        "for each time slice in parallel, solve it finely from the previous iterate",
        "also solve the slice coarsely from the previous iterate",
        "solve the slice coarsely from the new corrected value",
        "correct the endpoint as coarse(new) + fine - coarse(old)",
        "sweep left to right so corrections propagate",
        "stop when the iterate matches the fine solution",
        "done: report the converged trajectory",
    ],
};

export default module;

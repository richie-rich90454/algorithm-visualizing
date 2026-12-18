/**
 * bulirsch-stoer.ts - Bulirsch-Stoer Extrapolated ODE Integrator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bulirsch-Stoer integrates an ordinary differential equation across one large
 * interval by combining two ideas. The modified midpoint rule takes n small
 * substeps with a cheap leapfrog recurrence, and its error has an expansion in
 * even powers of the substep size. Running the rule for several increasing even
 * values of n and applying Neville's polynomial extrapolation to zero substep
 * size cancels those error terms in turn, so a handful of cheap passes gives
 * near machine precision on a smooth problem.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n_max * L) evaluations for L substep counts up to n_max
 *   Space: O(L^2) for the extrapolation tableau
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per entry of the current extrapolation row, its height the
 *     absolute error against the exact solution.
 *   - The entry just computed is highlighted; the diagonal estimate is green.
 *   - The metadata carries the tableau, the estimate, and its error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The demo ODE y' = y, whose exact solution is the exponential. */
function derivative(y: number): number {
    return y;
}

/** One modified midpoint integration of the interval with n substeps. */
function modifiedMidpoint(n: number, start: number, span: number): number {
    const h = span / n;
    let previous = start;
    let current = start + h * derivative(start);
    for (let k = 1; k < n; k += 1) {
        const next = previous + 2 * h * derivative(current);
        previous = current;
        current = next;
    }
    return (current + previous + h * derivative(current)) / 2;
}

/** Bars for one extrapolation row, measured by absolute error. */
function makeBars(
    row: number[],
    exact: number,
    active: number,
    state: EntityState = "idle",
): VisualEntity[] {
    return row.map((value, index) => {
        const error = Math.abs(value - exact);
        return {
            id: `cell-${index}`,
            type: "bar" as const,
            label: value.toFixed(8),
            value: error,
            state: index === active ? (state === "idle" ? "comparing" : state) : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { column: index, estimate: value, error },
        };
    });
}

/** The Bulirsch-Stoer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { span?: number; start?: number; steps?: number[] } | null) ?? {};
    const span = Number.isFinite(task.span) ? Math.abs(task.span as number) : 1;
    const start = Number.isFinite(task.start) ? (task.start as number) : 1;
    const requested = Array.isArray(task.steps) ? task.steps : [2, 4, 6, 8, 10];
    const steps = requested
        .map((n) => Math.floor(Number(n)))
        .filter((n) => n >= 2 && n % 2 === 0)
        .slice(0, 6);
    const sequence = steps.length > 0 ? steps : [2, 4, 6, 8];
    const exact = start * Math.exp(span);
    const table: number[][] = [];
    let step = 0;

    const frame = (
        row: number[],
        active: number,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[] | number[][]> = {},
        state: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(row, exact, active, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            exact,
            span,
            start,
            estimate: row[row.length - 1] ?? start,
            error: Math.abs((row[row.length - 1] ?? start) - exact),
            table: table.map((entries) => [...entries]),
            ...meta,
        },
    });

    table.push([]);
    yield frame(
        [start],
        0,
        `Integrating y' = y from ${start} over ${span} with substep counts ${sequence.join(", ")}.`,
        0,
        {
            phase: "setup",
            table: [],
        },
    );
    step += 1;

    for (let k = 0; k < sequence.length; k += 1) {
        const n = sequence[k]!;
        table[k] = [];
        const seedRow = k > 0 ? table[k - 1]! : [start];
        yield frame(
            seedRow,
            seedRow.length - 1,
            `Considering ${n} substeps of size ${(span / n).toFixed(4)}.`,
            1,
            {
                phase: "loop",
                n,
                level: k,
            },
        );
        step += 1;

        table[k]![0] = modifiedMidpoint(n, start, span);
        yield frame(
            table[k]!,
            0,
            `Modified midpoint with ${n} substeps gives ${table[k]![0]!.toFixed(8)}.`,
            2,
            {
                phase: "midpoint",
                n,
                level: k,
            },
        );
        step += 1;

        if (k > 0) {
            yield frame(table[k]!, 0, `Starting extrapolation for ${n} substeps.`, 3, {
                phase: "column",
                n,
                level: k,
            });
            step += 1;
        }
        for (let j = 1; j <= k; j += 1) {
            const factor = (n / sequence[k - j]!) ** 2 - 1;
            table[k]![j] = table[k]![j - 1]! + (table[k]![j - 1]! - table[k - 1]![j - 1]!) / factor;
            yield frame(
                table[k]!,
                j,
                `Column ${j}: Neville weight ${factor.toFixed(3)} combines the last two estimates into ${table[k]![j]!.toFixed(12)}.`,
                4,
                {
                    phase: "neville",
                    n,
                    level: k,
                    column: j,
                    factor,
                },
            );
            step += 1;
        }

        const best = table[k]![k]!;
        yield frame(
            table[k]!,
            k,
            `Diagonal estimate for ${n} substeps: ${best.toFixed(12)} with error ${Math.abs(best - exact).toExponential(2)}.`,
            5,
            {
                phase: "diagonal",
                n,
                level: k,
            },
            "sorted",
        );
        step += 1;
    }

    const estimate = table[sequence.length - 1]![sequence.length - 1] ?? start;
    yield frame(
        [estimate],
        0,
        `Done: estimate ${estimate.toFixed(12)} versus exact ${exact.toFixed(12)}, error ${Math.abs(estimate - exact).toExponential(2)}.`,
        6,
        { phase: "done", estimate, exact, error: Math.abs(estimate - exact) },
        "sorted",
    );
}

/** The Bulirsch-Stoer module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of taking millions of tiny steps, take one big step several times with different small substep counts and combine the answers. The midpoint rule is cheap and its error shrinks in predictable even powers of the substep, so a polynomial through the results can be evaluated at substep zero, where the error vanishes. Each new substep count cancels one more error term.",
        invariants: [
            "The modified midpoint result for n substeps uses exactly n derivative evaluations.",
            "The extrapolation tableau entry in row k and column j cancels error terms through order 2j.",
            "The diagonal entry is the highest-order estimate available with the substep counts used so far.",
        ],
        correctness:
            "The modified midpoint rule has an asymptotic expansion in even powers of h = H/n, so its value is a smooth function of 1/n^2. Neville's algorithm interpolates that function at the points 1/n_k^2 and evaluates the interpolant at zero. Each extrapolation column removes the next term of the expansion, and the error of the diagonal entry is the first uncancelled term, which is why the estimate improves rapidly for a smooth ODE.",
        complexityRationale:
            "The pass with n substeps costs n derivative evaluations, so the total is the sum of the chosen substep counts. Filling the triangular tableau stores one number per pair of levels, giving quadratic space in the number of levels.",
        uses: [
            "High-accuracy trajectory integration in orbital mechanics",
            "Solving stiff or smooth ODEs where function evaluations are expensive",
            "Reference integration to validate simpler Runge-Kutta methods",
        ],
        references: [
            "Bulirsch and Stoer, Numerical Treatment of Ordinary Differential Equations, 1966",
            "Press et al., Numerical Recipes, Section 16.4, Richardson Extrapolation and the Bulirsch-Stoer Method",
        ],
        workedExample:
            "For y' = y on [0, 1] from 1, two substeps give about 2.7083 and four give about 2.7169. Extrapolating with weight 1/3 adds a third of their difference, about 2.7198, which is much closer to e = 2.71828 than either raw value. Adding six substeps and another extrapolation column pushes the error below one part in a million.",
    },
    id: "bulirsch-stoer",
    name: "Bulirsch-Stoer Integration",
    category: "numerical-optimization",
    complexity: { time: "O(n_max * L)", space: "O(L^2)" },
    defaultInput: { span: 1, start: 1, steps: [2, 4, 6, 8, 10] },
    visualType: "array",
    run,
    pseudocode: [
        "choose the interval, the initial value, and the substep sequence",
        "for each number of substeps n",
        "integrate one step with the modified midpoint rule",
        "for each extrapolation column from one to the current index",
        "combine the two neighboring estimates with the Neville weights",
        "keep the newest diagonal entry as the estimate",
        "done: report the estimate and its error",
    ],
};

export default module;

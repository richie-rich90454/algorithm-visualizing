/**
 * benders-decomposition.ts - Benders Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Benders decomposition splits a hard problem into a master problem over a few
 * complicating variables and one or more subproblems over the rest. The master
 * keeps a scalar theta as a proxy for the subproblem cost. Each round solves
 * the master, evaluates the true subproblem cost at its solution, and adds a
 * linear optimality cut that theta must respect. The master objective is a
 * lower bound and the best evaluated cost is an upper bound, so the two bounds
 * meeting proves optimality. This teaching model uses an integer master grid
 * and two one-dimensional continuous subproblems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (grid points + cuts + subproblems))
 *   Space: O(cuts + grid points) for the master enumeration
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show x1, x2, theta, the quadratic master cost, both subproblem
 *     costs, and the lower and upper bounds.
 *   - The quantity just computed is yellow; the final bars are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Cut {
    coef1: number;
    coef2: number;
    rhs: number;
}

function makeBars(
    values: number[],
    labels: string[],
    active: number,
    state: EntityState = "idle",
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index]}=${value.toFixed(3)}`,
        value,
        state: index === active ? "comparing" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, name: labels[index] ?? "" },
    }));
}

function subproblem1(x1: number, x2: number): number {
    return Math.max(0, 10 - (x1 + x2));
}

function subproblem2(x1: number, x2: number): number {
    return Math.max(0, 5 - (2 * x1 - x2));
}

function quadratic(x1: number, x2: number): number {
    return (x1 - 4) ** 2 + (x2 - 3) ** 2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxX?: number; maxIterations?: number } | null) ?? {};
    const maxX = Math.min(8, Math.max(2, Math.floor(task.maxX ?? 5)));
    const maxIterations = Math.min(30, Math.max(1, Math.floor(task.maxIterations ?? 14)));

    const cuts: Cut[] = [];
    let lowerBound = 0;
    let upperBound = Number.POSITIVE_INFINITY;
    let bestX1 = 0;
    let bestX2 = 0;
    let x1 = 0;
    let x2 = 0;
    let theta = 0;
    let masterCost = 0;
    let sub1 = 0;
    let sub2 = 0;
    let trueCost = 0;
    let optimal = false;
    let step = 0;

    const labels = ["x1", "x2", "theta", "quad", "sub1", "sub2", "LB", "UB"];
    const frame = (
        active: number,
        line: number,
        description: string,
        iteration: number,
        state: EntityState = "idle",
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(
            [
                x1,
                x2,
                theta,
                quadratic(x1, x2),
                sub1,
                sub2,
                lowerBound,
                Number.isFinite(upperBound) ? upperBound : 0,
            ],
            labels,
            active,
            state,
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            iteration,
            x1,
            x2,
            theta,
            masterCost,
            sub1,
            sub2,
            trueCost,
            lowerBound,
            upperBound: Number.isFinite(upperBound) ? upperBound : -1,
            cuts: cuts.length,
            optimal,
        },
    });

    yield frame(-1, 0, `Benders decomposition over x1, x2 in 0..${maxX} with two subproblems.`, 0);
    yield frame(-1, 1, "Start with no cuts, lower bound zero, and upper bound infinity.", 0);

    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
        // Solve the master by enumerating the integer grid.
        let bestObjective = Number.POSITIVE_INFINITY;
        let bestTheta = 0;
        for (let candidate1 = 0; candidate1 <= maxX; candidate1 += 1) {
            for (let candidate2 = 0; candidate2 <= maxX; candidate2 += 1) {
                let candidateTheta = 0;
                for (const cut of cuts) {
                    candidateTheta = Math.max(
                        candidateTheta,
                        cut.coef1 * candidate1 + cut.coef2 * candidate2 + cut.rhs,
                    );
                }
                const objective = quadratic(candidate1, candidate2) + candidateTheta;
                if (objective < bestObjective - 1e-12) {
                    bestObjective = objective;
                    bestTheta = candidateTheta;
                    x1 = candidate1;
                    x2 = candidate2;
                }
            }
        }
        theta = bestTheta;
        masterCost = bestObjective;
        lowerBound = bestObjective;
        yield frame(
            0,
            2,
            `Iteration ${iteration}: the master picks (${x1}, ${x2}) with theta ${theta.toFixed(3)} from ${cuts.length} cut(s).`,
            iteration,
        );
        yield frame(
            6,
            3,
            `The master objective ${lowerBound.toFixed(3)} is a lower bound on the true optimum.`,
            iteration,
        );

        sub1 = subproblem1(x1, x2);
        sub2 = subproblem2(x1, x2);
        trueCost = quadratic(x1, x2) + sub1 + sub2;
        yield frame(
            3,
            4,
            `Evaluate the subproblems at (${x1}, ${x2}): sub1 ${sub1.toFixed(3)}, sub2 ${sub2.toFixed(3)}.`,
            iteration,
        );

        if (trueCost < upperBound - 1e-12) {
            upperBound = trueCost;
            bestX1 = x1;
            bestX2 = x2;
        }
        yield frame(
            7,
            5,
            `The best evaluated cost is the upper bound ${upperBound.toFixed(3)} at (${bestX1}, ${bestX2}).`,
            iteration,
        );

        optimal = upperBound - lowerBound <= 1e-9;
        yield frame(
            6,
            6,
            optimal
                ? `Bounds meet at ${upperBound.toFixed(3)}: the current point is optimal.`
                : `Gap ${(upperBound - lowerBound).toFixed(3)} remains, so add cuts and continue.`,
            iteration,
            optimal ? "sorted" : "idle",
        );
        if (optimal) break;

        if (sub1 > 0) cuts.push({ coef1: -1, coef2: -1, rhs: 10 });
        if (sub2 > 0) cuts.push({ coef1: -2, coef2: 1, rhs: 5 });
        yield frame(
            -1,
            7,
            `Add ${(sub1 > 0 ? 1 : 0) + (sub2 > 0 ? 1 : 0)} optimality cut(s): theta must stay above the subproblem cost lines.`,
            iteration,
        );
        yield frame(-1, 8, `Repeat the master solve with ${cuts.length} cut(s).`, iteration);
    }

    yield frame(
        -1,
        9,
        `Done: best point (${bestX1}, ${bestX2}) with cost ${upperBound.toFixed(3)} after lower bound ${lowerBound.toFixed(3)}.`,
        maxIterations,
        "sorted",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Some variables make a problem easy once they are fixed and hard while they are free. Benders keeps the hard ones in a master problem and summarizes the rest by a single number theta. The master guesses theta cheaply, the subproblems reveal the real cost of that guess, and a linear cut teaches the master where theta was too optimistic. Repeating tightens a lower bound until it meets the best real cost found.",
        invariants: [
            "Every cut is a valid lower bound on the subproblem cost for every master point.",
            "The master objective never exceeds the true optimum, so the lower bound is safe.",
            "The upper bound is the true cost of some evaluated master point and never increases.",
            "The gap between the bounds is nonnegative.",
        ],
        correctness:
            "For any master point x the subproblem cost is convex and piecewise linear in the right-hand side, so each supporting line theta >= pi*(d - L(x)) lies below it everywhere when pi is the optimal dual multiplier. Therefore the master, which minimizes the quadratic cost plus the maximum of the cuts, can never exceed the true optimum. The upper bound is attained by a feasible point. When they coincide, that point is optimal, and if they do not, the master point that achieves the lower bound is evaluated and cut until it does, as the companion test checks against brute force.",
        complexityRationale:
            "Each iteration enumerates the master grid, scans the accumulated cuts, and evaluates two constant-time subproblems. With a grid of size g and at most one cut per subproblem per iteration, the cost is O(iterations times (g + cuts)) and the stored cuts are O(iterations).",
        uses: [
            "Two-stage stochastic programming",
            "Facility location and network design",
            "Unit commitment and energy planning",
        ],
        references: [
            "Benders, Partitioning Procedures for Solving Mixed-Variables Programming Problems, 1962",
            "Geoffrion, Generalized Benders Decomposition, 1972",
            "Birge and Louveaux, Introduction to Stochastic Programming",
        ],
        workedExample:
            "At the first master solve there are no cuts, so theta is zero and the master sits at its quadratic center (4, 3). Subproblem one costs 3 and subproblem two costs 0 there, so the true cost is 3 and the upper bound becomes 3. One cut is added, and the next master solve balances the quadratic penalty against a larger theta until the lower bound rises to meet 3.",
    },
    id: "benders-decomposition",
    name: "Benders Decomposition",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * (grid + cuts))", space: "O(cuts)" },
    defaultInput: { maxX: 5, maxIterations: 14 },
    visualType: "array",
    run,
    pseudocode: [
        "read the master cost, the subproblem data, and the x ranges",
        "start with no optimality cuts, lower bound zero, and upper bound infinity",
        "solve the master by enumerating x and taking theta from the active cuts",
        "the master objective is a lower bound on the true optimum",
        "evaluate every subproblem at the master's x to get the true cost",
        "the best true cost so far is the upper bound",
        "if the upper and lower bounds match the current x is optimal",
        "for each subproblem add the cut theta >= dual * (demand - slack)",
        "repeat the master and subproblem steps with the new cuts",
        "done: report the optimal x, theta, and cost",
    ],
};

export default module;

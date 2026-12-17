/**
 * guided-local-search.ts – Guided Local Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Guided local search (GLS) escapes local optima by changing the objective
 * instead of the solution. It runs an ordinary best-improvement local search
 * on an augmented cost: the true cost plus a penalty for every feature that
 * the current solution uses. When the search reaches a local optimum, each
 * penalized feature's utility 1 / (1 + penalty) is computed, and the feature
 * with the largest utility is penalized once more. The next local search then
 * prefers to avoid that feature, which pushes the walk into a different basin.
 *
 * Here the features are the clauses of a small CNF formula: a clause is a
 * feature of an assignment exactly when the assignment leaves it unsatisfied.
 * The true cost is the number of unsatisfied clauses. There is no randomness,
 * so the run is fully deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds × steps × variables × clauses) – every flip is rescored
 *   Space: O(variables + clauses) – assignment plus one penalty per clause
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The variable of the best flip is YELLOW (comparing).
 *   - Variables in penalized clauses are PINK (highlight).
 *   - A newly applied flip is RED (swapped); the final best is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete: penalties guide the walk but prove nothing.
 *   - The penalty weight λ balances the true cost against diversification.
 *   - Deterministic tie-breaking makes the demonstration reproducible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A five-variable, eight-clause formula used for the demonstration. */
const CLAUSES: number[][] = [
    [1, 2],
    [-1, 3],
    [-2, -3],
    [1, -3],
    [4, 5],
    [-4, 5],
    [2, -5],
    [-1, -4],
];

const ROUNDS = 4;
const MAX_STEPS = 8;
const LAMBDA = 1;

function readClauses(input: unknown): number[][] {
    if (Array.isArray(input)) {
        const clauses = (input as unknown[])
            .filter((clause): clause is number[] => Array.isArray(clause))
            .map((clause) =>
                clause.filter(
                    (literal): literal is number =>
                        typeof literal === "number" && Number.isInteger(literal) && literal !== 0,
                ),
            )
            .filter((clause) => clause.length > 0);
        if (clauses.length > 0) {
            return clauses;
        }
    }
    return CLAUSES.map((clause) => [...clause]);
}

function variableCount(clauses: number[][]): number {
    let count = 1;
    for (const clause of clauses) {
        for (const literal of clause) {
            count = Math.max(count, Math.abs(literal));
        }
    }
    return count;
}

function literalTrue(literal: number, assignment: boolean[]): boolean {
    const value = assignment[Math.abs(literal) - 1] ?? false;
    return literal > 0 ? value : !value;
}

function isSatisfied(clause: number[], assignment: boolean[]): boolean {
    return clause.some((literal) => literalTrue(literal, assignment));
}

function unsatisfiedIndices(clauses: number[][], assignment: boolean[]): number[] {
    const indices: number[] = [];
    for (let index = 0; index < clauses.length; index += 1) {
        const clause = clauses[index];
        if (clause && !isSatisfied(clause, assignment)) {
            indices.push(index);
        }
    }
    return indices;
}

function augmentedCost(clauses: number[][], assignment: boolean[], penalties: number[]): number {
    let cost = 0;
    for (let index = 0; index < clauses.length; index += 1) {
        const clause = clauses[index];
        if (clause && !isSatisfied(clause, assignment)) {
            cost += 1 + LAMBDA * (penalties[index] ?? 0);
        }
    }
    return cost;
}

function assignmentKey(assignment: boolean[]): string {
    return assignment.map((value) => (value ? "1" : "0")).join("");
}

function makeCells(
    assignment: boolean[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return assignment.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `x${index + 1}=${value ? "T" : "F"}`,
        value: value ? 1 : 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { variable: index + 1, value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const clauses = readClauses(input);
    const variables = variableCount(clauses);
    const penalties: number[] = Array.from({ length: clauses.length }, () => 0);

    let current: boolean[] = Array.from({ length: variables }, () => false);
    let bestAssignment = [...current];
    let bestUnsatisfied = unsatisfiedIndices(clauses, current).length;
    let round = 0;

    let step = 0;
    const frame = (
        description: string,
        line: number,
        assignment: boolean[],
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(assignment, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            unsatisfied: unsatisfiedIndices(clauses, assignment).length,
            augmented: augmentedCost(clauses, assignment, penalties),
            best: clauses.length - bestUnsatisfied,
            round,
            penalties: [...penalties],
            assignment: assignmentKey(assignment),
        },
    });

    yield frame(
        `Start all false with ${bestUnsatisfied} unsatisfied clause(s); every penalty is zero.`,
        0,
        current,
    );
    step += 1;

    for (round = 0; round < ROUNDS; round += 1) {
        let localSteps = 0;
        while (localSteps < MAX_STEPS) {
            const currentCost = augmentedCost(clauses, current, penalties);
            let bestIndex = -1;
            let bestCost = currentCost;
            for (let index = 0; index < variables; index += 1) {
                const candidate = [...current];
                candidate[index] = !(candidate[index] ?? false);
                const cost = augmentedCost(clauses, candidate, penalties);
                if (cost < bestCost) {
                    bestCost = cost;
                    bestIndex = index;
                }
            }

            yield frame(
                bestIndex >= 0
                    ? `Best single flip is x${bestIndex + 1}: augmented cost ${bestCost} versus ${currentCost}.`
                    : `No single flip lowers the augmented cost ${currentCost}; this is a local optimum.`,
                2,
                current,
                new Map<number, EntityState>([[bestIndex >= 0 ? bestIndex : 0, "comparing"]]),
            );
            step += 1;

            if (bestIndex < 0) {
                yield frame(`The local search stops at augmented cost ${currentCost}.`, 1, current);
                step += 1;
                break;
            }

            current = (() => {
                const next = [...current];
                next[bestIndex] = !(next[bestIndex] ?? false);
                return next;
            })();
            localSteps += 1;
            yield frame(
                `Move to x${bestIndex + 1}: the augmented cost falls to ${bestCost}.`,
                1,
                current,
                new Map<number, EntityState>([[bestIndex, "swapped"]]),
            );
            step += 1;
        }

        const unsatisfied = unsatisfiedIndices(clauses, current);
        if (unsatisfied.length === 0) {
            bestAssignment = [...current];
            bestUnsatisfied = 0;
            yield frame(
                "Every clause is satisfied; the penalty round has nothing to penalize.",
                3,
                current,
            );
            step += 1;
            yield frame("No penalty is added this round.", 4, current);
            step += 1;
            break;
        }

        const utilities = unsatisfied.map((index) => 1 / (1 + (penalties[index] ?? 0)));
        const maxUtility = Math.max(...utilities);
        const penalized = unsatisfied.filter((_, position) => utilities[position] === maxUtility);
        const penalizedVariables = new Set<number>();
        for (const clauseIndex of penalized) {
            for (const literal of clauses[clauseIndex] ?? []) {
                penalizedVariables.add(Math.abs(literal) - 1);
            }
        }
        yield frame(
            `Utilities 1/(1+penalty) for the unsatisfied clauses: ${utilities.map((value) => value.toFixed(2)).join(", ")}.`,
            3,
            current,
            new Map<number, EntityState>(
                [...penalizedVariables].map(
                    (index) => [index, "highlight"] as [number, EntityState],
                ),
            ),
        );
        step += 1;

        for (const clauseIndex of penalized) {
            penalties[clauseIndex] = (penalties[clauseIndex] ?? 0) + 1;
        }
        const unsatisfiedCount = unsatisfied.length;
        if (unsatisfiedCount < bestUnsatisfied) {
            bestUnsatisfied = unsatisfiedCount;
            bestAssignment = [...current];
        }
        yield frame(
            `Penalize clause(s) ${penalized.map((index) => index + 1).join(", ")}; the best has ${bestUnsatisfied} unsatisfied clause(s).`,
            4,
            current,
            new Map<number, EntityState>(
                [...penalizedVariables].map((index) => [index, "swapped"] as [number, EntityState]),
            ),
        );
        step += 1;
    }

    yield frame(
        `Done: best assignment ${assignmentKey(bestAssignment)} leaves ${bestUnsatisfied} unsatisfied clause(s).`,
        5,
        bestAssignment,
        new Map<number, EntityState>(
            bestAssignment.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "guided-local-search",
    name: "Guided Local Search",
    category: "searching",
    complexity: {
        time: "O(rounds × steps × variables × clauses)",
        space: "O(variables + clauses)",
    },
    defaultInput: CLAUSES.map((clause) => [...clause]),
    visualType: "grid",
    run,
    pseudocode: [
        "start all false; set every clause penalty to zero",
        "move to the best single flip while it lowers the augmented cost",
        "augmented cost = unsatisfied clauses + λ × penalties of those clauses",
        "at a local optimum: utility[c] ← 1 / (1 + penalty[c]) for each unsatisfied clause",
        "penalize the unsatisfied clause(s) with the largest utility",
        "done: return the assignment with the fewest unsatisfied clauses",
    ],
    education: {
        intuition:
            "A local search keeps sliding into the same valley. Guided local search instead makes that valley less attractive: every time a feature of the solution participates in a stuck state, its penalty grows, and the augmented objective starts to charge for it. The search then naturally drifts toward unpenalized features and explores a new basin, while still optimizing the real cost most of the time.",
        invariants: [
            "The true cost of the current assignment is the number of unsatisfied clauses.",
            "The augmented cost equals the true cost plus λ times the penalties of the unsatisfied clauses.",
            "Penalties never decrease, and only clauses unsatisfied at a local optimum can be penalized.",
        ],
        correctness:
            "The method is a heuristic, not a complete solver. Its inner loop is exact best improvement on the augmented cost, so it stops only when no single flip is cheaper. The utility rule is also exact: 1 / (1 + penalty) is largest for the least penalized unsatisfied clause, so the diversification step always targets the most attractive stuck feature. The best assignment is tracked against the true cost, never the augmented one.",
        complexityRationale:
            "A round performs at most MAX_STEPS flips, and each flip trial scores the whole formula, so a round costs O(steps × variables × clauses). With a fixed round budget the total is O(rounds × steps × variables × clauses). The penalties array adds O(clauses) space to the O(variables) assignment.",
        uses: [
            "Radio link frequency assignment and other constraint problems",
            "Vehicle routing and scheduling with structured penalties",
            "Feature-based optimization where a good local optimum is easy but escaping it is hard",
        ],
        references: [
            "Voudouris and Tsang, Guided Local Search, European Journal of Operational Research, 1999",
            "Hoos and Stützle, Stochastic Local Search: Foundations and Applications, Morgan Kaufmann, 2004",
            "Aarts and Lenstra, Local Search in Combinatorial Optimization, Princeton University Press, 2003",
        ],
        workedExample:
            "Suppose the walk settles on an assignment that leaves clause 3 unsatisfied for the third time. Its utility is 1 / (1 + 2) = 0.33 while a fresh unsatisfied clause has utility 1.00, so the fresh clause is penalized first. After all stuck clauses carry penalties, the augmented cost pushes the walk to trade one stuck clause for an unpenalized one, and the true best is updated only when that trade actually helps.",
    },
};

export default module;

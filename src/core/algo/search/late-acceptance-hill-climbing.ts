/**
 * late-acceptance-hill-climbing.ts – Late Acceptance Hill Climbing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Late acceptance hill climbing (LAHC) is a one-solution local search that
 * keeps a short circular history of the objective values it has recently
 * held. A neighbor is accepted when it is at least as good as the current
 * solution *or* at least as good as the value stored in the history slot for
 * this iteration. The second rule lets the walk step downhill for a while, so
 * it can escape a local optimum without the temperature schedule of simulated
 * annealing. The history slot is then overwritten with the current value.
 *
 * On this page the objective is the number of satisfied clauses of a small
 * CNF formula, so the walk maximizes satisfied clauses by flipping one
 * variable at a time. A seeded generator makes the whole run replay exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × clauses) – each neighbor is scored by rescanning
 *   Space: O(variables + history) – one assignment and the history ring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The variable flipped this iteration is YELLOW (comparing).
 *   - An accepted flip is RED (swapped); a rejected one stays IDLE.
 *   - The final best assignment is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete: no guarantee of reaching the global optimum.
 *   - The history length is the main tuning knob; longer memory explores more.
 *   - Deterministic for a fixed seed, which makes classroom replay possible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A five-variable, eight-clause formula with at least one satisfying assignment. */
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

const ITERATIONS = 20;
const HISTORY_LENGTH = 4;
const SEED = 11;

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state;
    };
}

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

function satisfiedCount(clauses: number[][], assignment: boolean[]): number {
    let count = 0;
    for (const clause of clauses) {
        if (clause.some((literal) => literalTrue(literal, assignment))) {
            count += 1;
        }
    }
    return count;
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
    const rand = lcg(SEED);

    let current: boolean[] = Array.from({ length: variables }, () => false);
    let currentScore = satisfiedCount(clauses, current);
    let best = currentScore;
    let bestAssignment = [...current];
    const history: number[] = Array.from({ length: HISTORY_LENGTH }, () => currentScore);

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
            score: satisfiedCount(clauses, assignment),
            current: currentScore,
            best,
            history: [...history],
            assignment: assignmentKey(assignment),
        },
    });

    yield frame(
        `Start all false: ${currentScore} of ${clauses.length} clauses hold; every history slot starts at ${currentScore}.`,
        0,
        current,
    );
    step += 1;

    for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
        const slot = iteration % HISTORY_LENGTH;
        const remembered = history[slot] ?? 0;
        yield frame(
            `Iteration ${iteration}: the history slot under test is ${slot} (${remembered}).`,
            1,
            current,
        );
        step += 1;

        const flipIndex = rand() % variables;
        const candidate = [...current];
        candidate[flipIndex] = !(candidate[flipIndex] ?? false);
        const candidateScore = satisfiedCount(clauses, candidate);
        yield frame(
            `Flip x${flipIndex + 1} to ${candidate[flipIndex] ? "T" : "F"}: the neighbor satisfies ${candidateScore} clauses.`,
            2,
            candidate,
            new Map<number, EntityState>([[flipIndex, "comparing"]]),
        );
        step += 1;

        const previousScore = currentScore;
        const accepted = candidateScore >= currentScore || candidateScore >= remembered;
        if (accepted) {
            current = candidate;
            currentScore = candidateScore;
            yield frame(
                `Accepted: ${candidateScore} ≥ current ${previousScore} or ≥ history ${remembered}.`,
                3,
                current,
                new Map<number, EntityState>([[flipIndex, "swapped"]]),
            );
        } else {
            yield frame(
                `Rejected: ${candidateScore} is below both current ${previousScore} and history ${remembered}.`,
                4,
                current,
                new Map<number, EntityState>([[flipIndex, "error"]]),
            );
        }
        step += 1;

        history[slot] = currentScore;
        if (currentScore > best) {
            best = currentScore;
            bestAssignment = [...current];
        }
        yield frame(
            `History[${slot}] ← ${currentScore}; the best score so far is ${best}.`,
            4,
            current,
            new Map<number, EntityState>(
                bestAssignment.map(
                    (value, index) => [index, value ? "sorted" : "idle"] as [number, EntityState],
                ),
            ),
        );
        step += 1;
    }

    yield frame(
        `Done: best score ${best} on assignment ${assignmentKey(bestAssignment)}.`,
        5,
        bestAssignment,
        new Map<number, EntityState>(
            bestAssignment.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "late-acceptance-hill-climbing",
    name: "Late Acceptance Hill Climbing",
    category: "searching",
    complexity: { time: "O(iterations × clauses)", space: "O(variables + history)" },
    defaultInput: CLAUSES.map((clause) => [...clause]),
    visualType: "grid",
    run,
    pseudocode: [
        "start from an initial assignment; fill every history slot with its score",
        "for each iteration: v ← iteration mod L is the history slot under test",
        "flip one variable to form a neighbor and score it",
        "if neighbor ≥ current or neighbor ≥ history[v]: accept the neighbor",
        "otherwise: keep the current assignment and set history[v] ← its score; update the best if beaten",
        "done: return the best assignment seen",
    ],
    education: {
        intuition:
            "Late acceptance hill climbing remembers how good the walk was a few steps ago. A neighbor that looks worse than the current solution is still welcome if it beats that older memory, which gives the search a controlled way to cross a valley. Because the memory is just a ring of numbers, the method needs no temperature schedule and only one solution at a time.",
        invariants: [
            "Every history slot holds the score of the current solution at the end of some earlier iteration.",
            "An accepted neighbor is never below both the current score and the remembered slot.",
            "best is the largest score of any assignment visited so far.",
        ],
        correctness:
            "The procedure is a heuristic, so it does not claim an optimal answer. Its bookkeeping is exact: the score of each visited assignment is recomputed from the clauses, and best only changes when a strictly larger score is observed. The acceptance rule can only move the walk to a neighbor whose score clears the current or remembered threshold, so the recorded history always reflects a real visited solution.",
        complexityRationale:
            "Each iteration flips one variable and rescans every clause, which costs O(clauses), so the run is O(iterations × clauses). Storing the assignment, the history ring, and the best copy uses O(variables + history) space.",
        uses: [
            "Tuning exam timetables and other assignment problems",
            "Vehicle routing and scheduling when a simple local search is too greedy",
            "Any single-solution optimization where a temperature schedule is hard to tune",
        ],
        references: [
            "Burke and Bykov, The Late Acceptance Hill-Climbing Heuristic, European Journal of Operational Research, 2017",
            "Aarts and Lenstra, Local Search in Combinatorial Optimization, Princeton University Press, 2003",
            "Hoos and Stützle, Stochastic Local Search: Foundations and Applications, Morgan Kaufmann, 2004",
        ],
        workedExample:
            "With history [4, 4, 4, 4] and current score 4, suppose the first neighbor scores 3: it fails both tests, so it is rejected and slot 0 becomes 4. Later a neighbor scores 5, which clears both thresholds, so it is accepted and the best rises to 5. A neighbor scoring 3 can still be accepted while an older slot holds 2, which is exactly how the walk leaves a plateau.",
    },
};

export default module;

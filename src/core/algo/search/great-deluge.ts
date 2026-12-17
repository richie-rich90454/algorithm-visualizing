/**
 * great-deluge.ts – Great Deluge Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Great Deluge algorithm is a threshold local search. Imagine the search
 * landscape slowly flooding: a neighbor is accepted only while its cost stays
 * below the current water level. The level starts at the initial cost and
 * drops by a fixed decay every iteration, so early on the walk may wander
 * uphill, but later it must beat an ever tighter bar. Unlike simulated
 * annealing, the rule contains no randomness beyond the neighbor choice and no
 * temperature; the single decay rate controls the whole run.
 *
 * Here the cost is the number of unsatisfied clauses of a small CNF formula,
 * and a neighbor flips one variable. A seeded generator makes the walk replay
 * exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × clauses) – each neighbor is scored by rescanning
 *   Space: O(variables) – the current and best assignments only
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The flipped variable is YELLOW (comparing).
 *   - An accepted flip is RED (swapped); a rejected one turns RED as an ERROR.
 *   - The best assignment is GREEN (sorted) in the final frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete: the level may fall too fast and strand the walk.
 *   - A slower decay explores more; a faster decay converges sooner.
 *   - Deterministic for a fixed seed.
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

const ITERATIONS = 14;
const DECAY = 0.25;
const SEED = 23;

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
    let currentCost = clauses.length - currentScore;
    let best = currentScore;
    let bestAssignment = [...current];
    let level = currentCost;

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
            cost: clauses.length - satisfiedCount(clauses, assignment),
            level,
            best,
            assignment: assignmentKey(assignment),
        },
    });

    yield frame(
        `Start all false with cost ${currentCost}; the water level is ${level.toFixed(2)}.`,
        0,
        current,
    );
    step += 1;

    for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
        const flipIndex = rand() % variables;
        const candidate = [...current];
        candidate[flipIndex] = !(candidate[flipIndex] ?? false);
        const candidateScore = satisfiedCount(clauses, candidate);
        const candidateCost = clauses.length - candidateScore;
        yield frame(
            `Flip x${flipIndex + 1}: the neighbor has cost ${candidateCost} against level ${level.toFixed(2)}.`,
            1,
            candidate,
            new Map<number, EntityState>([[flipIndex, "comparing"]]),
        );
        step += 1;

        if (candidateCost <= level) {
            current = candidate;
            currentScore = candidateScore;
            currentCost = candidateCost;
            if (currentScore > best) {
                best = currentScore;
                bestAssignment = [...current];
            }
            yield frame(
                `Accepted: cost ${candidateCost} is at or below the water level.`,
                2,
                current,
                new Map<number, EntityState>([[flipIndex, "swapped"]]),
            );
        } else {
            yield frame(
                `Rejected: cost ${candidateCost} is above the water level, so the current assignment stays.`,
                3,
                current,
                new Map<number, EntityState>([[flipIndex, "error"]]),
            );
        }
        step += 1;

        level = Math.max(0, level - DECAY);
        yield frame(
            `Lower the water level to ${level.toFixed(2)}; the best score is ${best}.`,
            4,
            current,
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
    id: "great-deluge",
    name: "Great Deluge Algorithm",
    category: "searching",
    complexity: { time: "O(iterations × clauses)", space: "O(variables)" },
    defaultInput: CLAUSES.map((clause) => [...clause]),
    visualType: "grid",
    run,
    pseudocode: [
        "start from an initial assignment; level ← its cost",
        "flip one variable to form a neighbor",
        "if the neighbor's cost ≤ level: accept it",
        "otherwise: keep the current assignment",
        "level ← max(0, level - decay)",
        "done: return the best assignment seen",
    ],
    education: {
        intuition:
            "Think of the cost surface as terrain and the water level as a slowly falling flood. At first almost any neighbor is under water and gets accepted, so the walk roams freely. As the level drops, only better and better neighbors clear the bar, and the walk is forced toward low ground. One number, the decay rate, replaces the whole cooling schedule of simulated annealing.",
        invariants: [
            "The water level never increases and never drops below zero.",
            "An accepted neighbor has cost at most the level at the moment of acceptance.",
            "best is the largest satisfied-clause count seen in any accepted assignment.",
        ],
        correctness:
            "The algorithm is a heuristic without an optimality guarantee. What is exact is the accounting: each candidate cost is recomputed from the clauses, acceptance is decided against the stored level, and the level update is applied exactly once per iteration. If the decay is slow enough the walk behaves like a converging threshold search; if it is too fast the level can leave the current solution stranded, which the rejected frames show directly.",
        complexityRationale:
            "Every iteration flips one variable and rescans the clauses, O(clauses) work, for O(iterations × clauses) time. Only the current assignment, the best copy, and a few counters are stored, so space is O(variables).",
        uses: [
            "Timetabling and rostering with soft constraints",
            "Tuning continuous parameters when gradients are unavailable",
            "Portfolio and packing problems where a simple threshold rule is enough",
        ],
        references: [
            "Dueck, New Optimization Heuristics: The Great Deluge Algorithm and the Record-to-Record Travel, Journal of Computational Physics, 1993",
            "Aarts and Lenstra, Local Search in Combinatorial Optimization, Princeton University Press, 2003",
            "Hoos and Stützle, Stochastic Local Search: Foundations and Applications, Morgan Kaufmann, 2004",
        ],
        workedExample:
            "Start with cost 4 and level 4. A neighbor of cost 5 is rejected, the level falls to 3.75, and the next neighbor of cost 4 is also rejected. Once the level reaches 3, only neighbors with three or fewer unsatisfied clauses are accepted. A run that stalls is a signal that the decay is too aggressive for this formula.",
    },
};

export default module;

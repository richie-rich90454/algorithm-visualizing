/**
 * variable-neighborhood-search.ts – Variable Neighborhood Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Variable neighborhood search (VNS) is a local search that changes the shape
 * of its neighborhood instead of its acceptance temperature. It starts with a
 * small neighborhood (one flipped variable), finds the best neighbor there,
 * and moves whenever that neighbor improves the solution. On a failure it does
 * not stop: it widens the neighborhood to two flips, then three, and searches
 * again. A success resets the width to one, so the walk alternates between
 * intensifying in a narrow neighborhood and diversifying in a wide one.
 *
 * Here the objective is the number of satisfied clauses of a small CNF
 * formula. Everything is deterministic: neighborhoods are enumerated in a
 * fixed order and ties are broken lexicographically.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds × Σ_k C(n, k) × clauses) – every k-flip neighbor is scored
 *   Space: O(variables) – current and best assignments
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The flipped variables of the winning neighbor are YELLOW (comparing).
 *   - A successful move is RED (swapped); a widened neighborhood is PINK.
 *   - The final best assignment is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete: a wider neighborhood explores more but is exponentially
 *     more expensive.
 *   - The reset-on-success rule is what distinguishes VNS from plain descent.
 *   - Deterministic for a fixed formula and starting assignment.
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

const KMAX = 3;
const ROUNDS = 9;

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

function* combinations(
    size: number,
    width: number,
    start = 0,
    prefix: number[] = [],
): Generator<number[], void, unknown> {
    if (prefix.length === width) {
        yield [...prefix];
        return;
    }
    for (let index = start; index <= size - (width - prefix.length); index += 1) {
        prefix.push(index);
        yield* combinations(size, width, index + 1, prefix);
        prefix.pop();
    }
}

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let index = 1; index <= k; index += 1) {
        result = (result * (n - k + index)) / index;
    }
    return Math.round(result);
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
    const variables = Math.min(variableCount(clauses), 10);

    let current: boolean[] = Array.from({ length: variables }, () => false);
    let currentScore = satisfiedCount(clauses, current);
    let bestAssignment = [...current];
    let bestScore = currentScore;
    let neighborhood = 1;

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
            best: bestScore,
            k: neighborhood,
            assignment: assignmentKey(assignment),
        },
    });

    yield frame(`Start all false with ${currentScore} satisfied clause(s); k ← 1.`, 0, current);
    step += 1;

    for (let round = 0; round < ROUNDS && neighborhood <= KMAX; round += 1) {
        const width = neighborhood;
        const size = binomial(variables, width);
        yield frame(
            `Neighborhood k=${width}: enumerate ${size} assignment(s) exactly ${width} flip(s) away.`,
            1,
            current,
        );
        step += 1;

        let bestNeighbor: number[] = [];
        let bestNeighborScore = -1;
        let bestNeighborAssignment = [...current];
        for (const flips of combinations(variables, width)) {
            const candidate = [...current];
            for (const index of flips) {
                candidate[index] = !(candidate[index] ?? false);
            }
            const score = satisfiedCount(clauses, candidate);
            const candidateKey = assignmentKey(candidate);
            if (
                score > bestNeighborScore ||
                (score === bestNeighborScore &&
                    candidateKey < assignmentKey(bestNeighborAssignment))
            ) {
                bestNeighborScore = score;
                bestNeighbor = flips;
                bestNeighborAssignment = candidate;
            }
        }
        yield frame(
            `Best neighbor satisfies ${bestNeighborScore} clause(s) by flipping ${bestNeighbor.map((index) => `x${index + 1}`).join(", ")}.`,
            2,
            bestNeighborAssignment,
            new Map<number, EntityState>(
                bestNeighbor.map((index) => [index, "comparing"] as [number, EntityState]),
            ),
        );
        step += 1;

        if (bestNeighborScore > currentScore) {
            current = bestNeighborAssignment;
            currentScore = bestNeighborScore;
            if (currentScore > bestScore) {
                bestScore = currentScore;
                bestAssignment = [...current];
            }
            neighborhood = 1;
            yield frame(
                `Improvement found: move to ${currentScore} and reset k ← 1.`,
                3,
                current,
                new Map<number, EntityState>(
                    bestNeighbor.map((index) => [index, "swapped"] as [number, EntityState]),
                ),
            );
        } else {
            neighborhood += 1;
            yield frame(
                `No improvement in k=${width}; widen to k=${neighborhood}.`,
                4,
                current,
                new Map<number, EntityState>(
                    bestNeighbor.map((index) => [index, "highlight"] as [number, EntityState]),
                ),
            );
        }
        step += 1;

        yield frame(
            neighborhood <= KMAX
                ? `Continue with k=${neighborhood} while the round budget lasts.`
                : `k exceeded ${KMAX}; the search stops after ${round + 1} round(s).`,
            5,
            current,
        );
        step += 1;
    }

    yield frame(
        `Done: best score ${bestScore} on assignment ${assignmentKey(bestAssignment)}.`,
        6,
        bestAssignment,
        new Map<number, EntityState>(
            bestAssignment.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "variable-neighborhood-search",
    name: "Variable Neighborhood Search",
    category: "searching",
    complexity: { time: "O(rounds × Σ C(n,k) × clauses)", space: "O(variables)" },
    defaultInput: CLAUSES.map((clause) => [...clause]),
    visualType: "grid",
    run,
    pseudocode: [
        "start from an initial assignment; k ← 1",
        "generate every assignment exactly k flips away",
        "score each neighbor and keep the best",
        "if the best neighbor improves: move there and reset k ← 1",
        "otherwise increase k ← k + 1",
        "repeat while k ≤ kmax and the budget lasts",
        "done: return the best assignment seen",
    ],
    education: {
        intuition:
            "A single neighborhood can trap a descent: no one-bit flip helps, yet a two-bit flip would. Variable neighborhood search treats the neighborhood width as a resource. It tries the narrow view first, and whenever that view has nothing to offer it deliberately looks at a wider one. Finding an improvement resets the width, so the method returns to cheap, focused moves as soon as it can.",
        invariants: [
            "Every explored neighbor differs from the current assignment in exactly k variables.",
            "The current score never decreases: a move happens only on strict improvement.",
            "best is the largest score of any assignment visited so far.",
        ],
        correctness:
            "VNS is a heuristic and offers no optimality guarantee. Its inner step is exact over the chosen neighborhood: every k-flip assignment is enumerated and the maximum is kept with a deterministic tie-break. Because a move requires a strict improvement and the score is bounded by the number of clauses, the sequence of accepted moves is finite even before the round budget is applied.",
        complexityRationale:
            "For k up to KMAX the neighborhood sizes are C(n,1), C(n,2), …, C(n,KMAX), and each candidate costs O(clauses) to score. One round is therefore O(Σ C(n,k) × clauses), and the fixed round budget multiplies that. Only two assignments are stored, so space is O(variables).",
        uses: [
            "Clustering and facility location with several natural move types",
            "Timetabling where single moves stall but compound repairs help",
            "General combinatorial optimization with a family of neighborhoods",
        ],
        references: [
            "Mladenović and Hansen, Variable Neighborhood Search, Computers & Operations Research, 1997",
            "Hansen, Mladenović, and Moreno Pérez, Variable Neighborhood Search: Methods and Applications, Annals of Operations Research, 2010",
            "Hoos and Stützle, Stochastic Local Search: Foundations and Applications, Morgan Kaufmann, 2004",
        ],
        workedExample:
            "Start at 00000 with four satisfied clauses. If no single flip improves, enumerate all ten two-flip neighbors instead; suppose one satisfies six clauses, move there and set k back to 1. If the two-flip neighborhood is also flat, widen to three flips. The score of the best assignment is updated only on strict improvement, so a widened search can never make the reported answer worse.",
    },
};

export default module;

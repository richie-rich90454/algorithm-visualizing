/**
 * mian-chowla-sequence.ts - The Mian-Chowla Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Sidon set has all pairwise sums distinct. The Mian-Chowla sequence is the
 * lexicographically smallest Sidon sequence of positive integers built
 * greedily: start at 1, then always take the smallest candidate whose sums with
 * every earlier term (and with itself) are new. Maintaining the set of sums
 * makes each acceptance check a handful of hash lookups.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) expected for N terms
 *   Space: O(N^2) sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 lists the accepted terms.
 *   - Row 1 shows the candidate under test.
 *   - Row 2 shows how many collisions it produced.
 *   - Row 3 shows the size of the pairwise sum set.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    id: string,
    label: string,
    value: number,
    row: number,
    col: number,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.trunc(clamp(typeof task.terms === "number" ? task.terms : 8, 1, 10));

    const sequence: number[] = [1];
    const sums = new Set<number>([2]);
    let candidate = 1;
    let collisions = 0;
    let accepted = false;
    let step = 0;

    const board = (activeRow: number, done = false): VisualEntity[] => {
        const entities = sequence.map((value, col) =>
            cell(
                `term-${col}`,
                `${value}`,
                value,
                0,
                col,
                done ? "sorted" : col === sequence.length - 1 ? "active" : "idle",
            ),
        );
        entities.push(
            cell(
                "candidate",
                `m = ${candidate}`,
                candidate,
                1,
                0,
                activeRow === 1 ? "comparing" : "idle",
            ),
        );
        entities.push(
            cell(
                "collisions",
                `collisions = ${collisions}`,
                collisions,
                2,
                0,
                activeRow === 2 ? "comparing" : "idle",
            ),
        );
        entities.push(
            cell(
                "sums",
                `sums = ${sums.size}`,
                sums.size,
                3,
                0,
                activeRow === 3 ? "active" : "idle",
            ),
        );
        return entities;
    };

    const emit = (
        line: number,
        description: string,
        activeRow: number,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: board(activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                sequence: sequence.slice(),
                candidate,
                collisions,
                sumCount: sums.size,
                accepted,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, "Start with a1 = 1 and the sum set {2}.", 3);

    while (sequence.length < terms) {
        accepted = false;
        yield emit(
            1,
            `Need term ${sequence.length + 1}; search above ${sequence[sequence.length - 1]}.`,
            0,
        );

        candidate = (sequence[sequence.length - 1] as number) + 1;
        let found = false;
        while (candidate < 1000000) {
            yield emit(2, `Try candidate m = ${candidate}.`, 1);

            collisions = 0;
            for (const a of sequence) if (sums.has(candidate + a)) collisions += 1;
            if (sums.has(2 * candidate)) collisions += 1;

            yield emit(
                3,
                `Check m + a(i) for all i and 2m against the sum set: ${collisions} collision(s).`,
                2,
            );

            if (collisions === 0) {
                found = true;
                break;
            }

            yield emit(5, `Reject ${candidate} and try ${candidate + 1}.`, 1);
            candidate += 1;
        }
        if (!found) break;

        for (const a of sequence) sums.add(candidate + a);
        sums.add(2 * candidate);
        sequence.push(candidate);
        accepted = true;
        yield emit(4, `Accept ${candidate}; the sum set now has ${sums.size} entries.`, 3);
    }

    yield emit(6, `Stop after N = ${terms} terms.`, 3);

    yield emit(7, `Done: the Mian-Chowla sequence starts ${sequence.join(", ")}.`, 0, true);
}

const module: AlgorithmModule = {
    id: "mian-chowla-sequence",
    name: "Mian-Chowla Sequence",
    category: "math",
    complexity: { time: "O(N^2) expected", space: "O(N^2)" },
    defaultInput: { terms: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a1 = 1 and the sum set {2}",
        "while fewer than N terms:",
        "try the smallest candidate m greater than the last term",
        "check m + a(i) for every earlier term and 2m for a collision",
        "accept m when nothing collides, inserting all its new sums",
        "if any sum is already present, discard m and try m + 1",
        "stop after N terms",
        "done: report the Sidon sequence",
    ],
    education: {
        intuition:
            "A Sidon set is a set with no repeated pairwise sums, which is the same as saying no four elements form a parallelogram a + d = b + c. The greedy construction keeps a hash set of every sum seen so far, so the next element is simply the first number that creates no duplicate. The resulting sequence grows faster than the primes but slower than the squares.",
        invariants: [
            "All pairwise sums of accepted terms are distinct.",
            "The sum set contains exactly i(i+1)/2 entries after i terms.",
            "The candidate accepted at each round is the smallest one that preserves distinctness.",
        ],
        correctness:
            "The check counts every existing sum that the candidate would reproduce, including the double 2m. A candidate is accepted exactly when that count is zero, which is precisely the condition for the enlarged set to remain a Sidon set. Starting from the smallest possible value at each round makes the result lexicographically minimal by induction.",
        complexityRationale:
            "After N terms the sum set holds N(N+1)/2 entries, so both inserting and memory are quadratic. Each candidate test does O(i) hash lookups, and the total number of rejected candidates stays modest in practice, giving expected quadratic time.",
        uses: [
            "Constructing Sidon sets for combinatorial designs",
            "Sparse array and sonar code design",
            "Testing hash-set performance on growing data",
            "Recreational number theory",
        ],
        references: [
            "Mian and Chowla, On the B2-Sequences of Sidon, 1944",
            "Erdos and Turan, On a Problem of Sidon in Additive Number Theory, 1941",
            "Sloane, OEIS A005282",
        ],
        workedExample:
            "Start at 1. Candidate 2 gives sums 3 and 4, all new, so accept 2. Candidate 3 gives 3 + 1 = 4, a duplicate, so reject it. Candidate 4 gives 5, 6, and 8, so accept 4. The sequence continues 1, 2, 4, 8, 13, 21, 31, 45.",
    },
};

export default module;

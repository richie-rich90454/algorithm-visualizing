/**
 * sidon-set-greedy.ts - Build a Sidon set greedily.
 *
 * A Sidon set (also called a B2 set) is a set of non-negative integers whose
 * pairwise sums a + b with a <= b are all distinct. Equivalently, every
 * difference a - b with a > b is unique. The greedy construction scans the
 * integers in order and keeps a candidate exactly when none of its sums with
 * the current set has been seen before.
 *
 * Time:  O(m^2) for a final set of size m
 * Space: O(m^2) for the recorded sums
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One drawable candidate cell. */
function C(index: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `candidate-${index}`,
        type: "cell",
        label,
        value: index,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, candidate: index },
    };
}

/** The greedy Sidon generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const requested = typeof task.limit === "number" ? Math.trunc(task.limit) : 24;
    const limit = Math.max(0, Math.min(200, requested));

    const set: number[] = [];
    const sums = new Set<number>();
    const accepted = new Set<number>();
    const rejected = new Set<number>();
    let step = 0;
    let candidate = -1;
    let rejectedCount = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let n = 0; n <= limit; n += 1) {
            const state: EntityState =
                n === candidate
                    ? "comparing"
                    : accepted.has(n)
                      ? "sorted"
                      : rejected.has(n)
                        ? "error"
                        : "unvisited";
            entities.push(C(n, String(n), state));
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                candidate,
                set: set.slice(),
                sumCount: sums.size,
                accepted: set.length,
                rejected: rejectedCount,
                ...extra,
            },
        };
    };

    yield frame(0, "Start with the empty set and an empty table of pairwise sums.");

    for (let n = 0; n <= limit; n += 1) {
        candidate = n;
        yield frame(1, `Consider candidate ${n}.`);

        const fresh: number[] = [];
        let collision: number | null = null;
        for (const s of set) {
            const sum = n + s;
            if (sums.has(sum) || fresh.includes(sum)) {
                collision = sum;
                break;
            }
            fresh.push(sum);
        }
        const diagonal = n + n;
        if (collision === null && (sums.has(diagonal) || fresh.includes(diagonal))) {
            collision = diagonal;
        }
        if (collision === null) {
            fresh.push(diagonal);
        }

        yield frame(2, `Compute n + s for every s in the set: ${[...fresh, ...(collision === null ? [] : [collision])].join(", ")}.`);

        if (collision !== null) {
            rejected.add(n);
            rejectedCount += 1;
            yield frame(3, `Reject ${n}: the sum ${collision} already exists.`);
        } else {
            for (const sum of fresh) {
                sums.add(sum);
            }
            set.push(n);
            accepted.add(n);
            yield frame(4, `Accept ${n} and record its ${fresh.length} new sums.`);
        }
    }

    candidate = -1;
    yield frame(5, `The candidate limit ${limit} is reached; stop scanning.`);

    yield frame(6, `Done: Sidon set {${set.join(", ")}} with ${sums.size} distinct sums.`, {
        final: true,
    });
}

/** The greedy Sidon set module. */
const module: AlgorithmModule = {
    id: "sidon-set-greedy",
    name: "Sidon Set (Greedy)",
    category: "math",
    complexity: { time: "O(m^2)", space: "O(m^2)" },
    defaultInput: { limit: 24 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the empty set and an empty table of pairwise sums",
        "for each candidate n in increasing order:",
        "compute the sums n + s for every s already in the set",
        "if any sum is already in the table, reject n",
        "otherwise accept n and record all its sums",
        "stop when the candidate limit is reached",
        "done: report the Sidon set",
    ],
    education: {
        intuition:
            "A Sidon set forbids two different pairs from having the same sum. Building it greedily means a candidate is safe exactly when none of its sums with existing elements is already taken. Once a set is Sidon, adding an element keeps it Sidon precisely when all of its new sums are unique.",
        invariants: [
            "All pairwise sums of the current set are distinct.",
            "The sums table contains exactly the pairwise sums of the current set.",
            "Every rejected candidate collided with an existing sum when it was tested.",
        ],
        correctness:
            "Initially the empty set is Sidon. A candidate is accepted only after checking every sum n + s (including n + n) against the table, so the enlarged set still has distinct sums. A rejected candidate provably cannot be added, because the colliding sum already comes from two elements of the set. Hence the result is Sidon and no rejected value could have been included.",
        complexityRationale:
            "Adding the m-th element compares against at most m existing elements, so the total work is 1 + 2 + ... + m = O(m^2). The sums table holds one entry per unordered pair, also O(m^2).",
        uses: [
            "Designing distinct-sum codes and frequency hopping patterns",
            "Constructing difference sets for combinatorial designs",
            "Reducing ambiguity in time-of-arrival and ranging systems",
        ],
        references: [
            "Sidon, Ein Satz über trigonometrische Polynome und seine Anwendungen in der Theorie der Fourier-Reihen, 1932",
            "Erdős and Turán, On a problem of Sidon in additive number theory, 1941",
        ],
        workedExample:
            "Starting from {0}, candidate 1 is accepted, giving sums {0,1,2}. Candidate 2 would create 2 + 0 = 2, already present, so it is rejected. Candidate 3 is accepted, then 7, 12, and 20 join as well, so a limit of 24 produces {0, 1, 3, 7, 12, 20}.",
    },
};

export default module;

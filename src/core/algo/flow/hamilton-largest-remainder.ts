/**
 * hamilton-largest-remainder.ts – Hamilton's Largest Remainder Apportionment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Largest remainder, also called the Hamilton method, apportions seats in two
 * stages. First every party receives the floor of its exact quota
 *
 *     quota[i] = votes[i] · seats / totalVotes.
 *
 * Those floors usually leave seats unassigned. The leftover seats go one each
 * to the parties with the largest fractional remainders (ties broken by more
 * votes, then by index). Unlike divisor methods such as D'Hondt, which award
 * seats one at a time by highest average, this method fixes the quota first
 * and then repairs the rounding.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p log p) for p parties, dominated by the remainder sort
 *   Space: O(p) for quotas, floors, and remainders
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each party is a CELL labeled with its current seat count.
 *   - The party being examined is YELLOW (comparing).
 *   - Parties that receive a remainder seat are GREEN (sorted).
 *   - A party with no votes or no seat stays gray (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every party ends with either floor(quota) or ceil(quota) seats.
 *   - The final allocation always sums to the requested number of seats.
 *   - Remainders can be compared exactly with votes·seats mod totalVotes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Full result of one largest-remainder apportionment. */
export interface RemainderResult {
    allocation: number[];
    quotas: number[];
    bases: number[];
    remainders: number[];
    leftover: number;
}

/**
 * Apportion seats with Hamilton's largest remainder method.
 *
 * @param votes Vote totals per party.
 * @param seats Number of seats to distribute.
 * @returns Allocation plus the intermediate quotas and remainders.
 */
export function largestRemainder(votes: number[], seats: number): RemainderResult {
    const requested = Math.max(0, Math.floor(seats));
    const total = votes.reduce((sum, value) => sum + Math.max(0, value), 0);
    if (total <= 0 || votes.length === 0) {
        return {
            allocation: votes.map(() => 0),
            quotas: votes.map(() => 0),
            bases: votes.map(() => 0),
            remainders: votes.map(() => 0),
            leftover: 0,
        };
    }
    const quotas = votes.map((value) => (Math.max(0, value) * requested) / total);
    const bases = quotas.map((value) => Math.floor(value));
    const remainders = votes.map((value) => (Math.max(0, value) * requested) % total);
    const allocation = [...bases];
    const leftover = requested - bases.reduce((sum, value) => sum + value, 0);
    const order = votes
        .map((_, index) => index)
        .sort(
            (a, b) =>
                (remainders[b] ?? 0) - (remainders[a] ?? 0) ||
                (votes[b] ?? 0) - (votes[a] ?? 0) ||
                a - b,
        );
    for (let k = 0; k < leftover && order.length > 0; k += 1) {
        const index = order[k % order.length] as number;
        allocation[index] = (allocation[index] ?? 0) + 1;
    }
    return { allocation, quotas, bases, remainders, leftover };
}

const DEFAULT_VOTES = [34_000, 28_000, 21_000, 17_000];
const DEFAULT_SEATS = 10;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { votes?: number[]; seats?: number } | null) ?? {};
    const votes =
        Array.isArray(task.votes) && task.votes.length > 0 ? task.votes.map((v) => Math.max(0, v)) : DEFAULT_VOTES;
    const seats = typeof task.seats === "number" ? Math.max(0, Math.floor(task.seats)) : DEFAULT_SEATS;
    const total = votes.reduce((sum, value) => sum + value, 0);
    const result = largestRemainder(votes, seats);
    let step = 0;

    const cells = (states: Map<number, EntityState> = new Map()): VisualEntity[] =>
        votes.map((value, index) => ({
            id: `party-${index}`,
            type: "cell" as const,
            label: `P${index}: ${result.allocation[index] ?? 0}`,
            value: result.allocation[index] ?? 0,
            state: states.get(index) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                votes: value,
                seats: result.allocation[index] ?? 0,
                quota: result.quotas[index] ?? 0,
                remainder: result.remainders[index] ?? 0,
            },
        }));

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            seats,
            totalVotes: total,
            leftover: result.leftover,
            allocation: result.allocation,
            quotas: result.quotas.map((value) => Number(value.toFixed(3))),
        },
    });

    // Line 0: input.
    yield frame(
        `Votes [${votes.join(", ")}] for ${seats} seats; ${total} votes in total.`,
        0,
    );
    step += 1;

    // Line 1: quotas.
    const quotaStates = new Map<number, EntityState>();
    votes.forEach((_, index) => quotaStates.set(index, "comparing"));
    yield frame(
        `Exact quotas votes·seats/total: [${result.quotas.map((q) => q.toFixed(3)).join(", ")}].`,
        1,
        quotaStates,
    );
    step += 1;

    // Line 2: floors.
    yield frame(
        `Floor seats: [${result.bases.join(", ")}] totaling ${result.bases.reduce((s, v) => s + v, 0)}.`,
        2,
    );
    step += 1;

    // Line 3: remainders.
    const remainderStates = new Map<number, EntityState>();
    votes.forEach((_, index) => remainderStates.set(index, "highlight"));
    yield frame(
        `Remainders (in units of 1/total votes): [${result.remainders.join(", ")}]; ${result.leftover} seat(s) left over.`,
        3,
        remainderStates,
    );
    step += 1;

    // Line 4: ranking.
    const order = votes
        .map((_, index) => index)
        .sort(
            (a, b) =>
                (result.remainders[b] ?? 0) - (result.remainders[a] ?? 0) ||
                (votes[b] ?? 0) - (votes[a] ?? 0) ||
                a - b,
        );
    yield frame(
        `Ranked by remainder, then votes, then index: [${order.map((i) => `P${i}`).join(", ")}].`,
        4,
    );
    step += 1;

    // Line 5: award leftover seats one at a time.
    const awarded = [...result.bases];
    for (let k = 0; k < result.leftover && order.length > 0; k += 1) {
        const index = order[k % order.length] as number;
        awarded[index] = (awarded[index] ?? 0) + 1;
        const states = new Map<number, EntityState>();
        for (let i = 0; i <= k; i += 1) {
            states.set(order[i] as number, "sorted");
        }
        states.set(index, "comparing");
        yield frame(
            `Leftover seat ${k + 1}: P${index} has the next largest remainder and receives it.`,
            5,
            states,
        );
        step += 1;
    }

    // Line 6: final result.
    const allStates = new Map<number, EntityState>();
    votes.forEach((_, index) => allStates.set(index, "sorted"));
    yield frame(
        total > 0
            ? `Done: [${result.allocation.join(", ")}] totals ${result.allocation.reduce((s, v) => s + v, 0)} seats, each party within one seat of its quota.`
            : `Done: no votes were cast, so no seats are apportioned.`,
        6,
        allStates,
    );
}

/** The Largest Remainder module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every party the whole part of its exact quota, then hand the seats that rounding left behind to the parties that were rounded down the most. It is quota first, repair second, which is the opposite order from a divisor method.",
        invariants: [
            "The floor allocation never exceeds the seats requested.",
            "Leftover seats equal seats minus the sum of the floors, which is less than the number of parties.",
            "Each final seat count is either floor(quota) or ceil(quota).",
        ],
        correctness:
            "Every quota lies between its floor and floor plus one, so the floors are safe. The leftover is exactly the number needed to reach the total, and awarding one seat per party keeps every count within one of its quota. Sorting by exact remainder gives the seats to the parties farthest below their quota, which is the definition of the Hamilton method.",
        complexityRationale:
            "Computing quotas and floors is linear in the number of parties. Ranking the remainders costs O(p log p), and the final awards are O(p). Storage is a handful of arrays of length p.",
        uses: [
            "Legislative apportionment and seat allocation",
            "Proportional representation in multi-winner elections",
            "Rounding a vector of shares so the parts sum to a fixed total",
        ],
        references: [
            "Balinski and Young, Fair Representation: Meeting the Ideal of One Man, One Vote (1982)",
            "Hamilton, Report on the subject of manufactures (1791), seat-ratio proposal",
        ],
        workedExample:
            "With votes [34, 28, 21, 17] and 10 seats, total = 100 and quotas are 3.4, 2.8, 2.1, 1.7. Floors give 3+2+2+1 = 8, leaving 2 seats. Remainders are 0.4, 0.8, 0.1, 0.7, so the two extra seats go to P1 and P3, giving [3, 3, 2, 2].",
    },
    id: "hamilton-largest-remainder",
    name: "Hamilton Largest Remainder",
    category: "flow",
    complexity: { time: "O(p log p)", space: "O(p)" },
    defaultInput: { votes: DEFAULT_VOTES, seats: DEFAULT_SEATS },
    visualType: "grid",
    run,
    pseudocode: [
        "read votes and the number of seats",
        "compute total votes and each quota votes[i]·seats/total",
        "give every party floor(quota) seats",
        "compute remainders quota − floor(quota) and the leftover seats",
        "sort parties by remainder, then votes, then index",
        "award one extra seat to each of the first leftover parties",
        "done: allocation sums to seats and every party gets floor or ceil of its quota",
    ],
};

export default module;

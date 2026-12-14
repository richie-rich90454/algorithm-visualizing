/**
 * adams-apportionment.ts - Adams Method of Apportionment
 *
 * Adams's method is the divisor method that rounds every party's exact quota
 * UP to the next whole seat. A party holding s seats keeps claiming the next
 * one with priority votes / s, so the method is exactly: give every party one
 * seat as a floor, then hand out the remaining seats by largest priority. This
 * is the mirror image of D'Hondt, which rounds down and favors large parties;
 * Adams favors small parties and can break upper quota.
 *
 * Time O(seats * parties); space O(parties).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ApportionmentInput {
    parties?: string[];
    votes?: number[];
    seats?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ApportionmentInput | null) ?? {};
    const parties =
        Array.isArray(task.parties) && task.parties.length > 0
            ? task.parties.map((party) => String(party))
            : ["A", "B", "C"];
    const votes = parties.map((_, index) => {
        const vote = Number(task.votes?.[index]);
        return Number.isFinite(vote) && vote > 0 ? vote : 0;
    });
    const positive = votes.filter((vote) => vote > 0).length;
    const requested = Math.floor(Number(task.seats ?? 8)) || 0;
    const totalSeats = Math.max(positive, Math.min(60, Math.max(0, requested)));

    const won: number[] = votes.map((vote) => (vote > 0 ? 1 : 0));
    const priority = (index: number): number =>
        (won[index] ?? 0) > 0 ? (votes[index] ?? 0) / (won[index] ?? 1) : 0;
    const priorities = (): number[] => parties.map((_, index) => priority(index));

    const cells = (active: number, winner: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        parties.forEach((party, index) => {
            const rows: Array<[number, string, EntityState]> = [
                [0, party, index === active ? "comparing" : "unvisited"],
                [1, String(votes[index] ?? 0), "unvisited"],
                [2, String(won[index] ?? 0), index === winner ? "sorted" : "unvisited"],
                [3, priority(index).toFixed(2), index === active ? "comparing" : "unvisited"],
            ];
            for (const [row, label, state] of rows) {
                entities.push({
                    id: `cell-${index}-${row}`,
                    type: "cell" as const,
                    label,
                    value:
                        row === 0
                            ? party
                            : row === 1
                              ? (votes[index] ?? 0)
                              : row === 2
                                ? (won[index] ?? 0)
                                : priority(index),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col: index,
                        party,
                        seats: won[index] ?? 0,
                        priority: priority(index),
                    },
                });
            }
        });
        return entities;
    };

    const meta = (
        awarded: number,
        extra: Record<string, number | number[] | boolean | string> = {},
    ) => ({
        seats: [...won],
        awarded,
        priorities: priorities(),
        votes: [...votes],
        ...extra,
    });

    let step = 0;
    const baseSeats = won.reduce((sum, value) => sum + value, 0);
    let remaining = totalSeats - baseSeats;

    yield {
        stepNumber: step,
        entities: cells(-1, -1),
        edges: [],
        description: `Adams starts every party with one seat: ${baseSeats} awarded, ${remaining} left for ${totalSeats}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(baseSeats),
    };
    step += 1;

    while (remaining > 0) {
        const current = priorities();
        yield {
            stepNumber: step,
            entities: cells(-1, -1),
            edges: [],
            description: `Priorities votes / seats are ${current.map((value) => value.toFixed(2)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(totalSeats - remaining),
        };
        step += 1;

        let winner = 0;
        for (let index = 1; index < parties.length; index += 1) {
            if ((current[index] ?? 0) > (current[winner] ?? 0) + 1e-12) winner = index;
        }
        yield {
            stepNumber: step,
            entities: cells(winner, -1),
            edges: [],
            description: `${parties[winner]} has the largest priority ${(current[winner] ?? 0).toFixed(2)} and takes the next seat.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(totalSeats - remaining, { winner }),
        };
        step += 1;

        won[winner] = (won[winner] ?? 0) + 1;
        remaining -= 1;
        yield {
            stepNumber: step,
            entities: cells(-1, winner),
            edges: [],
            description: `${parties[winner]} now holds ${won[winner]} seats; its next priority is ${priority(winner).toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(totalSeats - remaining),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: cells(-1, -1),
            edges: [],
            description:
                remaining > 0
                    ? `${remaining} seats remain; repeat the largest-priority award.`
                    : "All seats are awarded.",
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(totalSeats, { remaining }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: cells(-1, -1),
        edges: [],
        description: `Done: ${parties.map((party, index) => `${party}=${won[index]}`).join(", ")} across ${totalSeats} seats.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(totalSeats, { complete: true }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Adams treats every party as if it were rounding its exact quota upward. A party with s seats still wants another one, and its claim is votes divided by s. Handing out seats to the largest claim, after giving everyone a first seat, is the same as choosing one common divisor and rounding each quota up to a whole number.",
        invariants: [
            "A party with positive votes never holds fewer than one seat.",
            "Every award increases the total by exactly one, so the total equals the number completed.",
            "A party's priority votes / seats strictly decreases as it gains seats.",
        ],
        correctness:
            "Write a_i for the seats of party i. Rounding up with a divisor d means a_i = ceil(p_i / d). Starting from one seat each, the next seat for party i is worth p_i / a_i because ceil crosses the next integer exactly when d falls below p_i / a_i. The greedy algorithm always takes the largest such threshold, which is the standard priority construction of a divisor method. Hence the final allocation is exactly ceil(p_i / d) for the divisor just below the last awarded priority, and Adams's method is defined as that rounding rule.",
        complexityRationale:
            "Each of the seats performs one linear scan over the parties to find the largest priority, for O(seats * parties) time. The state per party is a vote count and a seat count, so space is O(parties).",
        uses: [
            "Apportionment proposals that deliberately protect small parties",
            "Teaching the family of divisor methods and their rounding rules",
            "Allocating seats when every represented group needs at least one",
        ],
        references: [
            "Balinski and Young, Fair Representation: Meeting the Ideal of One Man, One Vote (2001)",
            "Pukelsheim, Proportional Representation: Apportionment Methods and Their Applications (2014)",
            "Adams, A New Method of Apportionment (1855)",
        ],
        workedExample:
            "Parties A, B, C with votes 100, 80, 30 and 8 seats. Everyone starts with one seat. Priorities are 100, 80, 30, so A takes seat 4 (priority 50), B takes seat 5 (40), A takes seat 6 (33.3), B takes seat 7 (26.7), and A takes seat 8 (33.3 beats C's 30). Final counts are A=4, B=3, C=1, which equal ceil of 100/30, 80/30, 30/30 with divisor 30.",
    },
    id: "adams-apportionment",
    name: "Adams Apportionment",
    category: "flow",
    complexity: { time: "O(seats * parties)", space: "O(parties)" },
    defaultInput: { parties: ["A", "B", "C"], votes: [100, 80, 30], seats: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "give every party with positive votes one seat as the floor",
        "compute each party's priority votes / seats",
        "award the next seat to the largest priority",
        "increase that party's seats and refresh its priority",
        "repeat while seats remain",
        "done: report seats per party",
    ],
};

export default module;

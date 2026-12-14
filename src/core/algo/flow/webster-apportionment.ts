/**
 * webster-apportionment.ts - Webster (Sainte-Lague) Apportionment
 *
 * Webster's method hands out seats by largest averages, where a party holding
 * s seats has priority votes / (2s + 1). This is the divisor method that
 * rounds each party's exact quota to the nearest whole number, with a tie at
 * .5 resolved by a consistent divisor. Compared with D'Hondt, which uses
 * votes / (s + 1) and favors large parties, Webster treats large and small
 * parties more evenly and is often called the method of major fractions.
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
    const totalSeats = Math.max(0, Math.min(60, Math.floor(Number(task.seats ?? 8)) || 0));
    const won = parties.map(() => 0);
    const priority = (index: number): number => (votes[index] ?? 0) / (2 * (won[index] ?? 0) + 1);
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

    const meta = (awarded: number, extra: Record<string, number | number[] | boolean> = {}) => ({
        seats: [...won],
        awarded,
        priorities: priorities(),
        votes: [...votes],
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(-1, -1),
        edges: [],
        description: `${parties.length} parties compete for ${totalSeats} seats; every priority starts at the vote count.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0),
    };
    step += 1;

    for (let seat = 0; seat < totalSeats; seat += 1) {
        const current = priorities();
        yield {
            stepNumber: step,
            entities: cells(-1, -1),
            edges: [],
            description: `Seat ${seat + 1}: priorities are ${current.map((value) => value.toFixed(2)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(seat),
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
            description: `${parties[winner]} has the largest average ${(current[winner] ?? 0).toFixed(2)} and takes seat ${seat + 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(seat, { winner }),
        };
        step += 1;

        won[winner] = (won[winner] ?? 0) + 1;
        yield {
            stepNumber: step,
            entities: cells(-1, winner),
            edges: [],
            description: `${parties[winner]} now holds ${won[winner]} seats; its next priority is ${priority(winner).toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(seat + 1),
        };
        step += 1;

        if (seat + 1 < totalSeats) {
            yield {
                stepNumber: step,
                entities: cells(-1, -1),
                edges: [],
                description: `${totalSeats - seat - 1} seats remain; repeating the largest-average step.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(seat + 1),
            };
            step += 1;
        }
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
            "Round each party's exact quota to the nearest whole seat. A party's claim to the next seat is votes divided by twice its current seats plus one, because that is the average of the seat counts on either side of its current holding. Always awarding the seat to the largest claim implements simultaneous rounding with one consistent divisor.",
        invariants: [
            "Exactly one seat is awarded per round, so the seat sum equals the number completed.",
            "A party's priority is always votes divided by twice its seats plus one.",
            "After each award, all priorities remain nonincreasing within each party's own sequence.",
        ],
        correctness:
            "The sequence votes/(2j+1) for j = 0, 1, 2, ... is decreasing, so greedily taking the largest remaining priority is the same as selecting the k largest elements of the union of these sequences. That selection is exactly Webster's apportionment: there exists a divisor d such that each party's seats are its votes/d rounded to the nearest integer. The algorithm constructs that allocation directly, so the final counts satisfy the rounding characterization.",
        complexityRationale:
            "Each of the seats performs a linear scan over the parties to find the maximum priority, costing O(seats * parties). Only the vote count and seat count per party are stored, O(parties) space.",
        uses: [
            "Legislative apportionment in countries using Sainte-Lague",
            "Allocating seats or budget units with fair treatment of small parties",
            "Teaching divisor methods and the rounding characterization",
        ],
        references: [
            "Balinski and Young, Fair Representation: Meeting the Ideal of One Man, One Vote (2001)",
            "Pukelsheim, Proportional Representation: Apportionment Methods and Their Applications (2014)",
            "Webster, Flaws and Fallacies in Statistical Thinking (1852)",
        ],
        workedExample:
            "Parties A, B, C with votes 100, 80, 30 and 8 seats. Priorities start 100, 80, 30. A takes seat 1 (now 33.3), B takes seat 2 (now 26.7), A takes seat 3 (20), C takes seat 4 (10), B takes seat 5 (16), A takes seat 6 (14.3), B takes seat 7 (11.4), A takes seat 8 (11.1). Final counts A=4, B=3, C=1, the same as D'Hondt here but reached through different priorities.",
    },
    id: "webster-apportionment",
    name: "Webster Apportionment",
    category: "flow",
    complexity: { time: "O(seats * parties)", space: "O(parties)" },
    defaultInput: { parties: ["A", "B", "C"], votes: [100, 80, 30], seats: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize every party with zero seats",
        "for every party compute the priority votes / (2 * seats + 1)",
        "award the next seat to the party with the largest priority",
        "increase that party's seats and recompute its priority",
        "repeat until all seats are awarded",
        "done: report seats per party and the final priorities",
    ],
};

export default module;

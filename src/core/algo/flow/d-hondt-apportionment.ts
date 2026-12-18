/**
 * d-hondt-apportionment.ts – D'Hondt (Jefferson) Apportionment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * D'Hondt allocates a fixed number of seats among parties in proportion to
 * their votes. Each party starts with zero seats and a quotient equal to its
 * votes. The next seat always goes to the largest quotient, after which that
 * party's quotient drops to votes / (seats + 1). Repeating this greedy step
 * produces the sequence of the largest averages, which is exactly the D'Hondt
 * allocation. It favors larger parties slightly compared with the largest
 * remainder method.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(seats · parties) with a linear scan, O(seats · log parties) with a heap
 *   Space: O(parties)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the party name, row 1 the votes, row 2 the seats won so far.
 *   - Row 3 is the current quotient, scaled by ten for readable labels.
 *   - The party with the largest quotient is YELLOW (comparing); winners turn
 *     GREEN (sorted) once they receive a seat.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly `seats` seats are distributed.
 *   - D'Hondt satisfies lower quota: a party with vote share p receives at
 *     least floor(p · seats).
 *   - Ties break toward the earlier party in the input order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ApportionmentInput {
    parties?: string[];
    votes?: number[];
    seats?: number;
}

/**
 * The D'Hondt generator.
 *
 * @param input `{ parties, votes, seats }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ApportionmentInput | null) ?? {};
    const parties = task.parties ?? ["A", "B", "C"];
    const votes = task.votes ?? [100, 80, 30];
    const requestedSeats = Number(task.seats ?? 8);
    const totalSeats = Number.isFinite(requestedSeats)
        ? Math.max(0, Math.floor(requestedSeats))
        : 8;

    const won = parties.map(() => 0);
    const quotient = (index: number): number => (votes[index] ?? 0) / ((won[index] ?? 0) + 1);
    const quotients = (): number[] => parties.map((_, index) => quotient(index));

    const cells = (active: number, winner: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        parties.forEach((party, index) => {
            const rows: Array<[number, string, EntityState]> = [
                [0, party, index === active ? "comparing" : "unvisited"],
                [1, String(votes[index] ?? 0), "unvisited"],
                [2, String(won[index] ?? 0), index === winner ? "sorted" : "unvisited"],
                [3, quotient(index).toFixed(2), index === active ? "comparing" : "unvisited"],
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
                                : quotient(index),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: index, party },
                });
            }
        });
        return entities;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(-1, -1),
        edges: [],
        description: `${parties.length} parties, ${totalSeats} seats to allocate, every quotient starts at the vote count.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { seats: won, awarded: 0 },
    };
    step += 1;

    for (let seat = 0; seat < totalSeats; seat += 1) {
        const current = quotients();
        yield {
            stepNumber: step,
            entities: cells(-1, -1),
            edges: [],
            description: `Seat ${seat + 1}: quotients are ${current.map((q) => q.toFixed(2)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { seats: [...won], awarded: seat },
        };
        step += 1;

        let winner = 0;
        for (let index = 1; index < parties.length; index += 1) {
            if ((current[index] ?? 0) > (current[winner] ?? 0)) {
                winner = index;
            }
        }

        yield {
            stepNumber: step,
            entities: cells(winner, -1),
            edges: [],
            description: `Awarding seat ${seat + 1} to ${parties[winner]} with quotient ${(current[winner] ?? 0).toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { seats: [...won], awarded: seat, winner },
        };
        step += 1;

        won[winner] = (won[winner] ?? 0) + 1;
        yield {
            stepNumber: step,
            entities: cells(-1, winner),
            edges: [],
            description: `${parties[winner]} now holds ${won[winner]} seats; its quotient drops to ${quotient(winner).toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { seats: [...won], awarded: seat + 1 },
        };
        step += 1;

        if (seat + 1 < totalSeats) {
            yield {
                stepNumber: step,
                entities: cells(-1, -1),
                edges: [],
                description: `Seats remaining: ${totalSeats - seat - 1}; repeating the greedy step.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { seats: [...won], awarded: seat + 1 },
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
        meta: { seats: [...won], awarded: totalSeats },
    };
}

/** The D'Hondt module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Hand out one seat at a time. A party's claim to the next seat is its votes divided by one more than the seats it already holds. Always giving the seat to the largest claim balances the final averages v_i / s_i as closely as possible.",
        invariants: [
            "The number of awarded seats equals the number of completed rounds.",
            "A party's quotient is always votes divided by seats won plus one.",
            "After each award the largest quotient belongs to the updated party's new value.",
        ],
        correctness:
            "The algorithm selects the k largest elements of the multiset {v_i / j : j = 1, 2, ...} for k seats, because each award takes the current maximum and replaces it with the next value in that party's decreasing sequence. The resulting seat counts are exactly the D'Hondt apportionment, the unique allocation whose quotients satisfy the Jefferson divisor condition.",
        complexityRationale:
            "Each of the seats performs a scan over the parties to find the maximum, O(seats · parties), or O(seats · log parties) with a heap. Only one seat counter and one quotient per party are stored, O(parties) space.",
        uses: [
            "Parliamentary and municipal elections in many countries",
            "Allocating committee seats or budget units by population",
            "Proportional resource distribution with a minimum for large blocs",
        ],
        references: [
            "Balinski and Young, Fair Representation: Meeting the Ideal of One Man, One Vote, 2001",
            "Pukelsheim, Proportional Representation: Apportionment Methods and Their Applications, 2014",
        ],
        workedExample:
            "Parties A, B, C with votes 100, 80, 30 and 8 seats. The quotients start 100, 80, 30. A takes seat 1 (now 50), A takes seat 2 (now 33.3), B takes seat 3 (now 40), B takes seat 4 (now 26.7), A takes seat 5 (25), B takes seat 6 (20), C takes seat 7 (30), A takes seat 8 (20). Final counts A=4, B=3, C=1.",
    },
    id: "d-hondt-apportionment",
    name: "D'Hondt Apportionment",
    category: "flow",
    complexity: { time: "O(seats·parties)", space: "O(parties)" },
    defaultInput: { parties: ["A", "B", "C"], votes: [100, 80, 30], seats: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize every party with zero seats",
        "for every party compute the quotient votes / (seats + 1)",
        "award the next seat to the party with the largest quotient",
        "increase that party's seats and recompute its quotient",
        "repeat until all seats are awarded",
        "done: report seats per party and the final quotients",
    ],
};

export default module;

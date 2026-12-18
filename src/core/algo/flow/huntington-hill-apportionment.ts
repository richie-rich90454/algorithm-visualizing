/**
 * huntington-hill-apportionment.ts – Huntington-Hill Apportionment
 *
 * Divide a fixed number of seats among states in proportion to their
 * populations. Huntington-Hill awards each seat to the state with the largest
 * priority p / sqrt(s·(s+1)), where s is the number of seats the state already
 * holds. The denominator is the geometric mean of s and s+1, so a state must
 * clear a slightly higher bar before it earns another seat. The method is also
 * called the equal-proportions method and is used to apportion the United
 * States House of Representatives.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(seats · states)
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per state, labeled with its current seat count.
 *   - The state receiving the next seat is YELLOW (comparing).
 *   - States that have already received attention are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every state starts with the same infinite priority for its first seat.
 *   - The allocation is deterministic once ties are broken.
 *   - The final allocation satisfies the Huntington-Hill rounding rule.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface ApportionmentInput {
    populations?: number[];
    seats?: number;
}

const DEFAULT_POPULATIONS = [100, 80, 60, 40];

/** Priority squared numerator p^2 and denominator s·(s+1), compared exactly. */
function beats(populationA: number, seatsA: number, populationB: number, seatsB: number): boolean {
    if (seatsA === 0 && seatsB === 0) {
        return populationA > populationB;
    }
    if (seatsA === 0) {
        return true;
    }
    if (seatsB === 0) {
        return false;
    }
    const left = populationA * populationA * (seatsB * (seatsB + 1));
    const right = populationB * populationB * (seatsA * (seatsA + 1));
    if (left !== right) {
        return left > right;
    }
    if (populationA !== populationB) {
        return populationA > populationB;
    }
    return false;
}

/** The Huntington-Hill generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ApportionmentInput | null) ?? {};
    const populations = task.populations ?? DEFAULT_POPULATIONS;
    const seatCount = Math.max(0, Math.trunc(task.seats ?? 12));
    const stateCount = populations.length;
    const allocations = new Array<number>(stateCount).fill(0);
    let assigned = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        active: number | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = populations.map((population, index) => ({
            id: `state-${index}`,
            type: "cell",
            label: `${index}:${allocations[index] ?? 0}`,
            value: allocations[index] ?? 0,
            state:
                index === active
                    ? "comparing"
                    : (allocations[index] ?? 0) > 0
                      ? "sorted"
                      : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { state: index, population, seats: allocations[index] ?? 0 },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                assigned,
                seats: seatCount,
                allocation: allocations.join(","),
                ...extra,
            },
        };
    };

    yield frame(`Zero seats for ${stateCount} states; ${seatCount} seats to apportion.`, 0, null);
    step += 1;

    yield frame("Entering the seat-by-seat loop.", 1, null);
    step += 1;

    let first = true;
    while (assigned < seatCount && stateCount > 0) {
        if (first) {
            const priorities = populations.map((population, index) => {
                const seats = allocations[index] ?? 0;
                return seats === 0
                    ? "infinity"
                    : (population / Math.sqrt(seats * (seats + 1))).toFixed(3);
            });
            yield frame(`Priorities p / sqrt(s(s+1)): [${priorities.join(", ")}].`, 2, null, {
                priorities: priorities.join(","),
            });
            step += 1;
            first = false;
        }

        let winner = 0;
        for (let index = 1; index < stateCount; index += 1) {
            if (
                beats(
                    populations[index] ?? 0,
                    allocations[index] ?? 0,
                    populations[winner] ?? 0,
                    allocations[winner] ?? 0,
                )
            ) {
                winner = index;
            }
        }

        const current = allocations[winner] ?? 0;
        yield frame(
            `Awarding seat ${assigned + 1} to state ${winner} with priority ${current === 0 ? "infinity" : ((populations[winner] ?? 0) / Math.sqrt(current * (current + 1))).toFixed(3)}.`,
            3,
            winner,
            {
                winner,
                priority:
                    current === 0
                        ? "infinity"
                        : (populations[winner] ?? 0) / Math.sqrt(current * (current + 1)),
            },
        );
        step += 1;

        allocations[winner] = current + 1;
        assigned += 1;
        yield frame(
            `State ${winner} now holds ${allocations[winner]} seat(s); allocation [${allocations.join(", ")}].`,
            4,
            winner,
            { winner },
        );
        step += 1;
    }

    yield frame(`Target of ${seatCount} seats reached.`, 5, null);
    step += 1;

    yield frame(
        `Done – Huntington-Hill allocation [${allocations.join(", ")}] for ${seatCount} seats.`,
        6,
        null,
        { finalAllocation: allocations.join(",") },
    );
}

/** The Huntington-Hill module, registered with the engine. */
const module: AlgorithmModule = {
    id: "huntington-hill-apportionment",
    name: "Huntington-Hill Apportionment",
    category: "flow",
    complexity: { time: "O(seats · states)", space: "O(states)" },
    defaultInput: { populations: DEFAULT_POPULATIONS, seats: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize seats per state to zero",
        "repeat until the target number of seats is assigned",
        "  for each state compute priority p / sqrt(s(s+1))",
        "  give the next seat to the largest priority (ties: population, then index)",
        "  increment that state's seat count",
        "stop when the seat count reaches the target",
        "done: the allocation is the Huntington-Hill apportionment",
    ],
    education: {
        intuition:
            "Apportionment asks how to split a fixed number of seats fairly among unequal populations. Huntington-Hill treats the next seat as a prize whose value depends on how many seats a state already has. A state with s seats must beat the geometric mean sqrt(s(s+1)) to deserve seat s+1, so small states are protected at the first seat and the process balances seats against population.",
        invariants: [
            "The sum of the allocations always equals the number of seats awarded so far.",
            "Each award increases exactly one allocation by one.",
            "The priority p / sqrt(s(s+1)) is strictly decreasing in s for fixed p.",
        ],
        correctness:
            "The greedy choice is exactly the Huntington-Hill rule: seat s+1 is justified for a state when its population per seat exceeds the geometric mean of s and s+1 seats. Because priorities decrease as seats grow, awarding the largest priority reproduces the unique allocation that the rule fixes, up to ties. Comparing squared priorities with cross multiplication avoids floating-point rounding errors.",
        complexityRationale:
            "Each of the seats requires a scan of the states, O(seats · states). The state array and allocations use O(states) space. Sorting priorities once would not improve the asymptotic cost for the small seat counts typical of apportionment.",
        uses: [
            "Allocating seats in legislative bodies",
            "Splitting a budget or quota among departments",
            "Proportional representation of electoral districts",
        ],
        references: [
            "Huntington, The Apportionment of Representatives in Congress, Transactions of the AMS 1928",
            "Balinski and Young, Fair Representation: Meeting the Ideal of One Man, One Vote, 2001",
        ],
        workedExample:
            "Populations 100, 80, 60, 40 with 12 seats. The first four seats go one to each state because all first-seat priorities are infinite. State 0 then has priority 100/sqrt(2) ≈ 70.7, state 1 has 80/sqrt(2) ≈ 56.6, and so on. The remaining seats follow the largest priority, yielding a final allocation that matches the Huntington-Hill rounding rule.",
    },
};

export default module;

/**
 * unit-commitment-dp.ts - Unit Commitment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A set of generators can be switched on or off each hour. Every on unit has
 * a capacity, a per-megawatt cost, and a startup cost, and the demand changes
 * over time. The DP keeps the cheapest way to end each hour with a given
 * on/off configuration:
 *
 *   dp[t][mask] = dispatch(mask, demand[t])
 *               + min over prev of dp[t-1][prev] + startup(prev, mask)
 *
 * Dispatch serves the demand from the cheapest on units first. A
 * configuration is feasible when its total capacity covers the demand.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * 4^n) with a simple mask-to-mask transition, O(T * 4^n)
 *          here because each pair of masks is examined once
 *   Space: O(T * 2^n), reducible to O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are hours and columns are the 2^n on/off masks.
 *   - The mask being filled is YELLOW (comparing).
 *   - The previous configuration is PURPLE (active).
 *   - An improved entry is GREEN (sorted); infeasible entries show ".".
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Shutting a unit down is free; starting one pays its startup cost.
 *   - The dispatch cost depends only on the mask and the current demand.
 *   - Every hour is a layer, so the problem is a shortest path in a DAG.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface GeneratorUnit {
    capacity: number;
    cost: number;
    startup: number;
}

interface CommitmentInput {
    demand: number[];
    generators: GeneratorUnit[];
}

const DEFAULT_DEMAND = [12, 8, 16, 9];
const DEFAULT_GENERATORS: GeneratorUnit[] = [
    { capacity: 6, cost: 3, startup: 2 },
    { capacity: 8, cost: 5, startup: 3 },
    { capacity: 10, cost: 8, startup: 4 },
];

function isOn(mask: number, unit: number): boolean {
    return ((mask >> unit) & 1) === 1;
}

function unitNames(mask: number, count: number): string {
    const names: string[] = [];
    for (let unit = 0; unit < count; unit += 1) {
        if (isOn(mask, unit)) names.push(`G${unit}`);
    }
    return names.length === 0 ? "none" : names.join(", ");
}

function maskBits(mask: number, count: number): string {
    let bits = "";
    for (let unit = count - 1; unit >= 0; unit -= 1) {
        bits += isOn(mask, unit) ? "1" : "0";
    }
    return bits;
}

/**
 * Cheapest dispatch cost for a mask, or infinity when capacity is short.
 *
 * @param mask On/off bitmask.
 * @param demand Megawatts needed this hour.
 * @param units Generator list.
 */
function dispatchCost(mask: number, demand: number, units: GeneratorUnit[]): number {
    const on: number[] = [];
    let capacity = 0;
    for (let unit = 0; unit < units.length; unit += 1) {
        if (isOn(mask, unit)) {
            on.push(unit);
            capacity += units[unit]?.capacity ?? 0;
        }
    }
    if (capacity < demand) return Number.POSITIVE_INFINITY;
    on.sort((a, b) => (units[a]?.cost ?? 0) - (units[b]?.cost ?? 0) || a - b);
    let remaining = demand;
    let cost = 0;
    for (const unit of on) {
        const u = units[unit];
        if (!u) continue;
        const output = Math.min(remaining, u.capacity);
        cost += output * u.cost;
        remaining -= output;
        if (remaining === 0) break;
    }
    return cost;
}

/**
 * Startup cost of moving from one configuration to another.
 *
 * @param prev Configuration at the previous hour.
 * @param mask Configuration at the current hour.
 * @param units Generator list.
 */
function startupCost(prev: number, mask: number, units: GeneratorUnit[]): number {
    let cost = 0;
    for (let unit = 0; unit < units.length; unit += 1) {
        if (isOn(mask, unit) && !isOn(prev, unit)) cost += units[unit]?.startup ?? 0;
    }
    return cost;
}

function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const values = table[row];
        if (!values) continue;
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col] ?? Number.POSITIVE_INFINITY;
            const finite = Number.isFinite(value);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: finite ? String(value) : ".",
                value: finite ? value : 0,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The unit commitment generator.
 *
 * @param input `{ demand, generators }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<CommitmentInput> | null) ?? {};
    const demand = task.demand ?? DEFAULT_DEMAND;
    const units = task.generators ?? DEFAULT_GENERATORS;
    const count = units.length;
    const masks = 1 << count;
    const hours = demand.length;

    const dp: number[][] = Array.from({ length: hours }, () =>
        new Array<number>(masks).fill(Number.POSITIVE_INFINITY),
    );
    let step = 0;

    if (hours === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "No hours to schedule: nothing to commit.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { masks },
        };
        return;
    }

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map(),
        `${count} generators give ${masks} on/off configurations; each column is one mask.`,
        { masks },
    );

    for (let mask = 0; mask < masks; mask += 1) {
        const generation = dispatchCost(mask, demand[0] ?? 0, units);
        if (!Number.isFinite(generation)) continue;
        const startup = startupCost(0, mask, units);
        dp[0]![mask] = startup + generation;
        yield frame(
            1,
            new Map([[`0,${mask}`, "sorted"]]),
            `Hour 0, mask ${maskBits(mask, count)} (${unitNames(mask, count)}): startup ${startup} + dispatch ${generation} = ${dp[0]![mask]}.`,
            { hour: 0, mask, generation, startup },
        );
    }

    for (let hour = 1; hour < hours; hour += 1) {
        const demandNow = demand[hour] ?? 0;
        yield frame(
            2,
            new Map(
                Array.from(
                    { length: masks },
                    (_, mask) => [`${hour},${mask}`, "active"] as [string, EntityState],
                ),
            ),
            `Hour ${hour}: demand ${demandNow} MW, fill the next layer.`,
            { hour, demand: demandNow },
        );

        for (let mask = 0; mask < masks; mask += 1) {
            const generation = dispatchCost(mask, demandNow, units);
            if (!Number.isFinite(generation)) continue;

            yield frame(
                3,
                new Map([[`${hour},${mask}`, "comparing"]]),
                `Mask ${maskBits(mask, count)} (${unitNames(mask, count)}) can cover ${demandNow} MW.`,
                { hour, mask },
            );
            yield frame(
                4,
                new Map([[`${hour},${mask}`, "highlight"]]),
                `Dispatch cost for this mask is ${generation}.`,
                { hour, mask, generation },
            );
            yield frame(
                5,
                new Map([[`${hour},${mask}`, "active"]]),
                "Try every previous configuration that was reachable.",
                { hour, mask },
            );

            let best = Number.POSITIVE_INFINITY;
            for (let prev = 0; prev < masks; prev += 1) {
                const previous = dp[hour - 1]?.[prev] ?? Number.POSITIVE_INFINITY;
                if (!Number.isFinite(previous)) continue;
                const startup = startupCost(prev, mask, units);
                const candidate = previous + startup + generation;
                best = Math.min(best, candidate);
                yield frame(
                    6,
                    new Map([
                        [`${hour - 1},${prev}`, "active"],
                        [`${hour},${mask}`, "comparing"],
                    ]),
                    `From ${maskBits(prev, count)}: ${previous} + startup ${startup} + dispatch ${generation} = ${candidate}.`,
                    { hour, mask, prev, startup, candidate },
                );
            }

            dp[hour]![mask] = best;
            yield frame(
                3,
                new Map([[`${hour},${mask}`, "sorted"]]),
                `Best for mask ${maskBits(mask, count)} at hour ${hour} is ${best}.`,
                { hour, mask, best },
            );
        }
    }

    let answer = Number.POSITIVE_INFINITY;
    let bestMask = 0;
    for (let mask = 0; mask < masks; mask += 1) {
        const value = dp[hours - 1]?.[mask] ?? Number.POSITIVE_INFINITY;
        if (value < answer) {
            answer = value;
            bestMask = mask;
        }
    }

    yield frame(
        7,
        new Map([[`${hours - 1},${bestMask}`, "sorted"]]),
        `Cheapest final configuration is ${maskBits(bestMask, count)} with cost ${answer}.`,
        { answer, bestMask },
    );
    yield frame(8, new Map(), `Done: the cheapest commitment schedule costs ${answer}.`, {
        answer,
    });
}

/** The unit commitment module, registered with the engine. */
const module: AlgorithmModule = {
    id: "unit-commitment-dp",
    name: "Unit Commitment",
    category: "dynamic-programming",
    complexity: { time: "O(T * 4^n)", space: "O(T * 2^n)" },
    defaultInput: { demand: DEFAULT_DEMAND, generators: DEFAULT_GENERATORS },
    visualType: "grid",
    run,
    pseudocode: [
        "enumerate every on/off mask of the n generators",
        "dp[0][mask] <- startup(mask) + dispatch(mask, demand[0]) for feasible masks",
        "for hour t <- 1 to T-1:",
        "  for each feasible mask at hour t: dp[t][mask] <- min over prev of its cost",
        "    generation <- dispatch cost of mask for demand[t]",
        "    for each previous mask prev with dp[t-1][prev] finite:",
        "      candidate <- dp[t-1][prev] + startup(prev, mask) + generation",
        "answer <- min over mask of dp[T-1][mask]",
        "done: answer is the cheapest commitment schedule",
    ],
    education: {
        intuition:
            "Each hour you choose which generators are on. A choice fixes the dispatch cost for that hour and the startup cost of units that were off before. Because the cost so far is all that matters, keeping the cheapest value per configuration in each hour is enough.",
        invariants: [
            "dp[t][mask] is the cheapest total cost through hour t ending with exactly that mask on.",
            "Every transition pays the startup cost of newly switched units and the full dispatch cost.",
            "Infeasible masks (capacity below demand) stay at infinity.",
        ],
        correctness:
            "Any schedule is a path through the hour layers, and every path is generated by some sequence of transitions. The DP keeps the minimum over all paths reaching each state, so induction on the hour proves each entry optimal. The answer takes the best final state.",
        complexityRationale:
            "There are T layers with 2^n states each, and every state examines up to 2^n predecessors, giving O(T * 4^n) time. Storing the layers costs O(T * 2^n), and only the previous layer is needed for the transitions.",
        uses: [
            "Power generation scheduling with startup and fuel costs",
            "Switching servers or production lines on and off over time",
            "Any layered plan where a configuration has a cost and a switching cost",
        ],
        references: [
            "Wood and Wollenberg, Power Generation, Operation, and Control",
            "Bellman, Dynamic Programming (1957)",
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
        ],
        workedExample:
            "With demand 12, 8, 16, 9 MW and the three sample units, the cheapest schedule is 011, 011, 111, 011 for a total of 192: units G0 and G1 run most hours, and G2 joins for the 16 MW peak.",
    },
};

export default module;

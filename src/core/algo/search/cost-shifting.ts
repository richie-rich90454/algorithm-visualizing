/**
 * cost-shifting.ts – Cost Shifting Lower Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cost shifting (also called max-sum diffusion) tightens a lower bound on a
 * weighted constraint problem by moving cost between constraints and unary
 * terms without changing the total cost of any assignment. For a binary
 * constraint it repeatedly takes the cheapest partner cost for a fixed value
 * of one variable, subtracts it from that row of the constraint table, and
 * adds it to the unary cost of that value.
 *
 * After the shifts, the sum of the smallest unary cost per variable plus the
 * smallest entry of every constraint is a valid lower bound. On problems with
 * cycles this bound can be strictly below the optimum, which is exactly what
 * makes it useful inside branch-and-bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes * constraints * domain^2), constant for binary domains
 *   Space: O(variables + constraints) for the cost tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The constraint being shifted is YELLOW (comparing).
 *   - The variable whose unary cost receives a shift is PINK (highlight).
 *   - Variables already visited in this pass are BLUE (visited).
 *   - Everything else stays GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every shift preserves the total cost of every assignment.
 *   - The reported bound never exceeds the true minimum.
 *   - More passes can only tighten the bound, never loosen it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BinaryCost {
    i: number;
    j: number;
    table: number[];
}

const DEFAULT_INPUT = {
    variables: 4,
    passes: 2,
    unary: [
        [0, 6],
        [4, 0],
        [0, 5],
        [3, 0],
    ],
    binary: [
        { i: 0, j: 1, table: [0, 5, 5, 0] },
        { i: 1, j: 2, table: [0, 4, 4, 0] },
        { i: 2, j: 3, table: [0, 3, 3, 0] },
        { i: 3, j: 0, table: [0, 2, 2, 0] },
    ],
};

function variableBars(states: Map<number, EntityState>, variables: number): VisualEntity[] {
    return Array.from({ length: variables }, (_, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `x${index}`,
        value: index,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function lowerBoundOf(unary: number[][], binary: BinaryCost[]): number {
    let total = 0;
    for (const row of unary) total += Math.min(row[0] as number, row[1] as number);
    for (const cost of binary) total += Math.min(...cost.table);
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            variables?: number;
            passes?: number;
            unary?: number[][];
            binary?: Array<{ i?: number; j?: number; table?: number[] }>;
        } | null) ?? {};
    const variables =
        typeof task.variables === "number" && Number.isFinite(task.variables)
            ? Math.max(1, Math.min(8, Math.floor(task.variables)))
            : DEFAULT_INPUT.variables;
    const unary: number[][] = Array.from({ length: variables }, (_, index) => {
        const row = Array.isArray(task.unary) ? task.unary[index] : undefined;
        return Array.isArray(row) &&
            row.length === 2 &&
            row.every((v) => typeof v === "number" && Number.isFinite(v))
            ? [row[0] as number, row[1] as number]
            : [0, 0];
    });
    const rawBinary = Array.isArray(task.binary) ? task.binary : DEFAULT_INPUT.binary;
    const binary: BinaryCost[] = [];
    for (const raw of rawBinary) {
        if (
            !raw ||
            typeof raw.i !== "number" ||
            typeof raw.j !== "number" ||
            !Array.isArray(raw.table)
        )
            continue;
        const i = Math.floor(raw.i);
        const j = Math.floor(raw.j);
        if (i === j || i < 0 || j < 0 || i >= variables || j >= variables) continue;
        if (
            raw.table.length !== 4 ||
            !raw.table.every((v) => typeof v === "number" && Number.isFinite(v))
        )
            continue;
        binary.push({ i, j, table: [...raw.table] });
    }
    const passes =
        typeof task.passes === "number" && Number.isFinite(task.passes)
            ? Math.max(1, Math.min(4, Math.floor(task.passes)))
            : DEFAULT_INPUT.passes;

    let step = 0;

    yield {
        stepNumber: step,
        entities: variableBars(new Map(), variables),
        edges: [],
        description: `Cost shifting over ${variables} variables and ${binary.length} constraints.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            variables,
            lowerBound: lowerBoundOf(unary, binary),
            unary: unary.map((row) => [...row]),
            binary: binary.map((cost) => [...cost.table]),
        },
    };
    step += 1;

    for (let pass = 0; pass < passes; pass += 1) {
        const visited = new Map<number, EntityState>();
        yield {
            stepNumber: step,
            entities: variableBars(visited, variables),
            edges: [],
            description: `Pass ${pass + 1} of ${passes}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { pass, lowerBound: lowerBoundOf(unary, binary) },
        };
        step += 1;

        for (let index = 0; index < binary.length; index += 1) {
            const cost = binary[index] as BinaryCost;
            yield {
                stepNumber: step,
                entities: variableBars(
                    new Map<number, EntityState>([
                        [cost.i, "comparing"],
                        [cost.j, "comparing"],
                    ]),
                    variables,
                ),
                edges: [],
                description: `Shift constraint x${cost.i}-x${cost.j}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { pass, constraint: index, lowerBound: lowerBoundOf(unary, binary) },
            };
            step += 1;

            for (let value = 0; value < 2; value += 1) {
                const row = unary[cost.j] as number[];
                const amount = Math.min(
                    (row[0] as number) + (cost.table[value * 2] as number),
                    (row[1] as number) + (cost.table[value * 2 + 1] as number),
                );
                yield {
                    stepNumber: step,
                    entities: variableBars(
                        new Map<number, EntityState>([[cost.i, "highlight"]]),
                        variables,
                    ),
                    edges: [],
                    description: `For x${cost.i} = ${value} the cheapest partner cost is ${amount}.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { pass, constraint: index, value, amount },
                };
                step += 1;
                if (amount !== 0) {
                    cost.table[value * 2] = (cost.table[value * 2] as number) - amount;
                    cost.table[value * 2 + 1] = (cost.table[value * 2 + 1] as number) - amount;
                    (unary[cost.i] as number[])[value] =
                        ((unary[cost.i] as number[])[value] as number) + amount;
                    yield {
                        stepNumber: step,
                        entities: variableBars(
                            new Map<number, EntityState>([[cost.i, "sorted"]]),
                            variables,
                        ),
                        edges: [],
                        description: `Moved ${amount} into unary x${cost.i} = ${value}.`,
                        codeLineNumber: 4,
                        layout: "array",
                        meta: { pass, constraint: index, value, amount },
                    };
                    step += 1;
                }
            }

            for (let value = 0; value < 2; value += 1) {
                const row = unary[cost.i] as number[];
                const amount = Math.min(
                    (row[0] as number) + (cost.table[value] as number),
                    (row[1] as number) + (cost.table[2 + value] as number),
                );
                if (amount !== 0) {
                    cost.table[value] = (cost.table[value] as number) - amount;
                    cost.table[2 + value] = (cost.table[2 + value] as number) - amount;
                    (unary[cost.j] as number[])[value] =
                        ((unary[cost.j] as number[])[value] as number) + amount;
                }
                yield {
                    stepNumber: step,
                    entities: variableBars(
                        new Map<number, EntityState>([[cost.j, "visited"]]),
                        variables,
                    ),
                    edges: [],
                    description: `From x${cost.j} = ${value}: measured ${amount} and shifted it.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { pass, constraint: index, value, amount },
                };
                step += 1;
            }
        }
    }

    const bound = lowerBoundOf(unary, binary);
    yield {
        stepNumber: step,
        entities: variableBars(
            new Map<number, EntityState>(
                Array.from({ length: variables }, (_, index) => [index, "sorted"]),
            ),
            variables,
        ),
        edges: [],
        description: `Sum of unary minima and constraint minima gives ${bound}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            lowerBound: bound,
            unary: unary.map((row) => [...row]),
            binary: binary.map((cost) => [...cost.table]),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: variableBars(
            new Map<number, EntityState>(
                Array.from({ length: variables }, (_, index) => [index, "sorted"]),
            ),
            variables,
        ),
        edges: [],
        description: `Done: the cost-shifting lower bound is ${bound}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { lowerBound: bound },
    };
}

const module: AlgorithmModule = {
    id: "cost-shifting",
    name: "Cost Shifting Lower Bound",
    category: "searching",
    complexity: { time: "O(passes * constraints * domain^2)", space: "O(variables + constraints)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with unary and binary costs",
        "repeat for a fixed number of passes:",
        "pick the next constraint between variables i and j",
        "for each value a of i: measure the cheapest cost of j paired with a",
        "move that amount from the constraint into the unary cost of i at a",
        "for each value b of j: measure and move the same way from j's side",
        "after all shifts, add the smallest unary and constraint costs",
        "done: report the lower bound",
    ],
    education: {
        intuition:
            "A lower bound is only useful if it is cheap and safe. Cost shifting rearranges the same total cost so that each constraint exposes a small unavoidable part as a unary term. Whatever remains in the constraint has a zero in every row and column, so the leftover minima are weak; collecting the unary minima gives a bound that is much tighter than the raw minimum of each table.",
        invariants: [
            "For every assignment the sum of unary and constraint costs is unchanged.",
            "The bound equals the sum of unary minima plus constraint minima.",
            "Every assignment costs at least the bound.",
        ],
        correctness:
            "A shift subtracts amount from one row or column of a constraint and adds the same amount to the matching unary value. For any assignment, exactly one entry of that row or column is used, so its total is preserved. Since every assignment costs at least the minimum of each unary table plus the minimum of each constraint table, their sum is a valid lower bound on the optimum.",
        complexityRationale:
            "Each pass visits every constraint once, and each constraint does a constant amount of work for a binary domain. That gives O(passes * constraints) shifts, with O(variables + constraints) storage for the tables.",
        uses: [
            "Lower bounds inside branch-and-bound for weighted CSP",
            "Dual bounds for MAP inference in graphical models",
            "Quality assessment of heuristics in combinatorial optimization",
        ],
        references: [
            "Schlesinger and Flach, Transforming an Arbitrary Min-Sum Problem into a Min-Sum Problem on a Tree, 2000",
            "Werner, A Linear Programming Approach to Max-Sum Problem, IEEE TPAMI, 2007",
        ],
        workedExample:
            "A four-variable cycle with unary costs [0, 6], [4, 0], [0, 5], [3, 0] and pairwise tables [0, 5, 5, 0] starts with a weak bound. Shifting the first constraint moves 4 into x0 = 0 and 5 into x1 = 1, exposing the unavoidable cost while keeping every assignment's total unchanged.",
    },
};

export default module;

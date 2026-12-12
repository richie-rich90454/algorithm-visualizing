/**
 * diet-problem-dp.ts - Minimum-Cost Diet (Stigler Diet) by Dynamic Programming.
 *
 * Chooses how many servings of each food to eat so that every nutrient
 * requirement is met at the lowest possible cost. Because nutrients beyond the
 * requirement are wasted, coverage is capped at the requirement, which turns
 * the problem into a small unbounded covering knapsack over a 2-D state.
 *
 * Time O(F * r0 * r1), space O(r0 * r1) for the cost table and its history.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Food {
    name: string;
    cost: number;
    nutrients: [number, number];
}

const INF = Number.POSITIVE_INFINITY;

const DEFAULT_FOODS: Food[] = [
    { name: "Oats", cost: 1, nutrients: [2, 1] },
    { name: "Beans", cost: 2, nutrients: [1, 3] },
    { name: "Milk", cost: 3, nutrients: [2, 2] },
];

/** Clamp a raw requirement to a small nonnegative integer that fits the grid. */
function requirement(value: unknown, fallback: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(6, Math.floor(n)));
}

/** Clamp a nutrient amount to a small nonnegative integer. */
function amount(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(6, Math.floor(n)));
}

/** Normalize raw food records, dropping entries without a usable cost. */
function normalizeFoods(raw: unknown): Food[] {
    if (!Array.isArray(raw)) return DEFAULT_FOODS;
    const foods: Food[] = [];
    raw.forEach((entry, index) => {
        const record = (entry as { name?: unknown; cost?: unknown; nutrients?: unknown } | null) ?? {};
        const cost = Number(record.cost);
        if (!Number.isFinite(cost) || cost < 0) return;
        const nutrients = Array.isArray(record.nutrients) ? record.nutrients : [];
        foods.push({
            name: typeof record.name === "string" && record.name.length > 0 ? record.name : `Food ${index + 1}`,
            cost: Math.floor(cost),
            nutrients: [amount(nutrients[0]), amount(nutrients[1])],
        });
    });
    return foods.length > 0 ? foods : DEFAULT_FOODS;
}

function cellLabel(value: number): string {
    return value === INF ? "inf" : String(value);
}

function makeCells(
    table: number[][],
    states: Map<string, EntityState>,
    rows: number,
    cols: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const value = table[row]?.[col] ?? INF;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: cellLabel(value),
                value: value === INF ? "inf" : value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, covered0: row, covered1: col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { foods?: unknown; requirements?: unknown } | null) ?? {};
    const foods = normalizeFoods(task.foods);
    const requirementList = Array.isArray(task.requirements) ? task.requirements : [];
    const r0 = requirement(requirementList[0], 4);
    const r1 = requirement(requirementList[1], 4);

    const rows = r0 + 1;
    const cols = r1 + 1;
    const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(INF));
    const prev: Array<Array<[number, number] | null>> = Array.from({ length: rows }, () =>
        new Array<[number, number] | null>(cols).fill(null),
    );
    const used: Array<Array<number | null>> = Array.from({ length: rows }, () =>
        new Array<number | null>(cols).fill(null),
    );

    let step = 0;
    const emit = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states, rows, cols),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, requirements: [r0, r1], ...meta },
    });

    yield emit(
        `Diet problem: meet (${r0}, ${r1}) nutrients using ${foods.length} foods at minimum cost.`,
        0,
        new Map(),
        { foods: foods.map((f) => f.name) },
    );

    dp[0]![0] = 0;
    yield emit(
        "Initialize the cost table: zero coverage costs 0, every other pair is unreachable.",
        1,
        new Map([["0,0", "sorted"]]),
        { food: "none", value: 0 },
    );

    for (let f = 0; f < foods.length; f += 1) {
        const food = foods[f]!;
        yield emit(
            `Food ${f + 1} (${food.name}): cost ${food.cost}, nutrients (${food.nutrients[0]}, ${food.nutrients[1]}).`,
            2,
            new Map(),
            { food: food.name, cost: food.cost },
        );
        for (let c0 = 0; c0 <= r0; c0 += 1) {
            for (let c1 = 0; c1 <= r1; c1 += 1) {
                const base = dp[c0]?.[c1] ?? INF;
                if (base === INF) continue;
                yield emit(
                    `Visit coverage (${c0}, ${c1}) with current cost ${base}.`,
                    3,
                    new Map([[`${c0},${c1}`, "active"]]),
                    { food: food.name, current: [c0, c1], value: base },
                );
                const candidate = base + food.cost;
                const n0 = Math.min(r0, c0 + food.nutrients[0]);
                const n1 = Math.min(r1, c1 + food.nutrients[1]);
                yield emit(
                    `Candidate ${base} + ${food.cost} = ${candidate} for capped state (${n0}, ${n1}).`,
                    4,
                    new Map([
                        [`${c0},${c1}`, "active"],
                        [`${n0},${n1}`, "comparing"],
                    ]),
                    { food: food.name, candidate, target: [n0, n1] },
                );
                if (candidate < (dp[n0]?.[n1] ?? INF)) {
                    dp[n0]![n1] = candidate;
                    prev[n0]![n1] = [c0, c1];
                    used[n0]![n1] = f;
                    yield emit(
                        `Relax (${n0}, ${n1}) to ${candidate} by adding one ${food.name}.`,
                        5,
                        new Map([[`${n0},${n1}`, "comparing"]]),
                        { food: food.name, target: [n0, n1], value: candidate },
                    );
                } else {
                    yield emit(
                        `No improvement at (${n0}, ${n1}): ${dp[n0]?.[n1] ?? INF} beats ${candidate}.`,
                        5,
                        new Map([[`${n0},${n1}`, "idle"]]),
                        { food: food.name, target: [n0, n1], value: dp[n0]?.[n1] ?? INF },
                    );
                }
            }
        }
    }

    const answer = dp[r0]?.[r1] ?? INF;
    const servings = new Array<number>(foods.length).fill(0);
    let cr = r0;
    let cc = r1;
    let guard = 0;
    while (guard < rows * cols && !(cr === 0 && cc === 0)) {
        const foodIndex = used[cr]?.[cc];
        const back = prev[cr]?.[cc];
        if (foodIndex === null || foodIndex === undefined || back === null) break;
        servings[foodIndex] = (servings[foodIndex] ?? 0) + 1;
        cr = back[0];
        cc = back[1];
        guard += 1;
    }
    const plan = foods.map((food, index) => `${food.name} x${servings[index] ?? 0}`);
    const finalStates = new Map<string, EntityState>([["0,0", "path"]]);
    if (answer !== INF) finalStates.set(`${r0},${r1}`, "sorted");
    yield emit(
        answer === INF
            ? `Done: the foods cannot meet (${r0}, ${r1}); the diet is infeasible.`
            : `Done: cheapest diet costs ${answer} as ${plan.join(", ")}.`,
        6,
        finalStates,
        { answer: answer === INF ? -1 : answer, plan, servings },
    );
}

const module: AlgorithmModule = {
    id: "diet-problem-dp",
    name: "Diet Problem (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(F·r0·r1)", space: "O(r0·r1)" },
    defaultInput: { foods: DEFAULT_FOODS, requirements: [4, 4] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the cost table dp over covered nutrient pairs, capped at the requirements",
        "dp[0][0] <- 0; every other state <- infinity",
        "for each food f with cost and nutrient vector",
        "  visit covered pairs (c0, c1) in increasing order",
        "    candidate <- dp[c0][c1] + cost(f)",
        "    relax dp[min(r0, c0+n0)][min(r1, c1+n1)] with candidate",
        "done: dp[r0][r1] is the cheapest cost; predecessors give the servings",
    ],
    education: {
        intuition:
            "A diet is a multiset of servings. Once a nutrient is at its requirement, extra servings of it cannot help, so each state only needs the coverage pair capped at the requirement. The table answers the cheapest way to reach each capped coverage, and trying foods one at a time lets a food be reused as often as needed.",
        invariants: [
            "dp[c0][c1] is the cheapest cost of any multiset whose coverage is at least (c0, c1), capped at the requirements.",
            "Every finite entry was produced from a smaller-or-equal coverage state plus one serving, so it corresponds to a real diet.",
            "Capping never loses optimality because nutrients beyond the requirement add no value.",
        ],
        correctness:
            "Take an optimal diet and look at its last serving, of food f. Removing it leaves a diet that covers some state (c0, c1), and the capped state after adding f is exactly the one the algorithm relaxes. By induction over the number of servings, dp never exceeds the true optimum, and every dp entry is realized by the stored predecessors, so it never falls below it either. Hence dp[r0][r1] equals the minimum cost.",
        complexityRationale:
            "There are F foods and (r0+1)(r1+1) coverage states, and each state is relaxed once per food, so the time is O(F·r0·r1). The cost table plus the predecessor and food tables each hold O(r0·r1) entries, giving O(r0·r1) space.",
        uses: [
            "Least-cost feed and fertilizer blending in agriculture",
            "Menu and ration planning under nutritional constraints",
            "A small integer-programming model for covering constraints",
        ],
        references: [
            "Stigler, The Cost of Subsistence, Journal of Farm Economics, 1945",
            "Dantzig, Linear Programming and Extensions, Princeton University Press, 1963",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "With Oats (cost 1, nutrients 2 and 1), Beans (2, 1 and 3), Milk (3, 2 and 2) and requirements (4, 4), four Oats cost 4 and cover (8, 4); two Oats plus one Beans also cost 4 and cover (5, 5). No cost-3 combination reaches both requirements, so the optimum is 4.",
    },
};

export default module;

/**
 * peephole-optimization-dp.ts - Peephole Optimization.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A peephole optimizer scans a short window of instructions and replaces
 * patterns with cheaper equivalents. Choosing overlapping rewrites is a DP
 * over the position in the instruction stream:
 *
 *   dp[i] = min( cost(instr[i]) + dp[i+1],
 *                min over rules matching at i of rule.cost + dp[i + len] )
 *
 * dp[i] is the cheapest cost of optimizing the suffix that starts at i, so the
 * choices stored along the way rebuild the optimized program.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * R * L) - n positions, R rules, L pattern length
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the original instruction stream.
 *   - Row 1 holds dp values (BLUE once final).
 *   - Row 2 shows the rewrite chosen at each position (PINK).
 *   - The matched window is YELLOW, the current position is GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Rule {
    pattern: string[];
    replacement: string[];
    cost: number;
}

const DEFAULT_INSTRUCTIONS = ["LOAD", "CONST", "ADD", "STORE", "LOAD", "CONST", "MUL", "STORE"];

const DEFAULT_COSTS: Record<string, number> = {
    LOAD: 2,
    CONST: 1,
    ADD: 1,
    MUL: 2,
    STORE: 2,
};

const DEFAULT_RULES: Rule[] = [
    { pattern: ["CONST", "ADD"], replacement: ["INC"], cost: 1 },
    { pattern: ["LOAD", "CONST", "MUL"], replacement: ["LOADMUL"], cost: 2 },
    { pattern: ["ADD", "STORE"], replacement: ["ADDSTORE"], cost: 2 },
    { pattern: ["LOAD", "STORE"], replacement: [], cost: 0 },
];

/**
 * Build the display cells.
 *
 * @param instructions Original instruction stream.
 * @param dp Best suffix costs; NaN means not computed yet.
 * @param choices Rewrite chosen at each position, if decided.
 * @param position Current position.
 * @param states Optional id -> state overrides.
 */
function makeCells(
    instructions: string[],
    dp: number[],
    choices: (string | null)[],
    position: number,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    instructions.forEach((instruction, index) => {
        const id = `ins-${index}`;
        cells.push({
            id,
            type: "cell" as const,
            label: instruction,
            value: instruction,
            state: states.get(id) ?? (index === position ? "active" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    });
    dp.forEach((value, index) => {
        const id = `dp-${index}`;
        const filled = Number.isFinite(value);
        cells.push({
            id,
            type: "cell" as const,
            label: filled ? value.toFixed(0) : "?",
            value: filled ? value : "?",
            state: states.get(id) ?? (filled ? "sorted" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index },
        });
    });
    choices.forEach((choice, index) => {
        if (choice === null) return;
        const id = `choice-${index}`;
        cells.push({
            id,
            type: "cell" as const,
            label: choice,
            value: choice,
            state: states.get(id) ?? "path",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 2, col: index },
        });
    });
    return cells;
}

/**
 * The peephole optimizer generator.
 *
 * @param input `{ instructions, costs, rules }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            instructions?: string[];
            costs?: Record<string, number>;
            rules?: Rule[];
        } | null) ?? {};
    const instructions =
        Array.isArray(task.instructions) && task.instructions.length > 0
            ? task.instructions.map((instruction) => String(instruction))
            : DEFAULT_INSTRUCTIONS;
    const costs = task.costs ?? DEFAULT_COSTS;
    const rules = (Array.isArray(task.rules) ? task.rules : DEFAULT_RULES)
        .filter((rule) => Array.isArray(rule.pattern) && rule.pattern.length > 0)
        .map((rule) => ({
            pattern: rule.pattern.map((token) => String(token)),
            replacement: Array.isArray(rule.replacement)
                ? rule.replacement.map((token) => String(token))
                : [],
            cost: Number.isFinite(rule.cost) ? Math.max(0, Number(rule.cost)) : 0,
        }));
    const n = instructions.length;
    const dp = new Array<number>(n + 1).fill(Number.NaN);
    const choices = new Array<string | null>(n + 1).fill(null);
    let step = 0;

    const frame = (
        line: number,
        position: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(instructions, dp, choices, position, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, position, ...meta },
    });

    const costOf = (instruction: string): number => costs[instruction] ?? 1;

    yield frame(
        0,
        -1,
        `${n} instructions and ${rules.length} rewrite rules; dp[i] is the best cost of the suffix from i.`,
    );

    dp[n] = 0;
    choices[n] = "end";
    yield frame(
        1,
        n,
        "Base case: dp[n] = 0 because the empty suffix costs nothing.",
        {},
        new Map([[`dp-${n}`, "sorted"]]),
    );

    for (let i = n - 1; i >= 0; i -= 1) {
        yield frame(2, i, `Optimize the suffix starting at instruction ${i}: ${instructions[i]}.`);

        const single = costOf(instructions[i] ?? "");
        dp[i] = single + (dp[i + 1] ?? 0);
        choices[i] = "keep";
        yield frame(
            3,
            i,
            `Leaving ${instructions[i]} alone costs ${single} + ${dp[i + 1] ?? 0} = ${dp[i]}.`,
            { candidate: dp[i] ?? 0 },
            new Map([
                [`ins-${i}`, "comparing"],
                [`dp-${i + 1}`, "highlight"],
                [`dp-${i}`, "active"],
            ]),
        );

        for (const rule of rules) {
            const matches =
                i + rule.pattern.length <= n &&
                rule.pattern.every((token, offset) => instructions[i + offset] === token);
            if (!matches) continue;
            const matched = new Map<string, EntityState>([[`dp-${i}`, "active"]]);
            rule.pattern.forEach((_, offset) => matched.set(`ins-${i + offset}`, "comparing"));
            yield frame(
                4,
                i,
                `Rule ${rule.pattern.join(" ")} -> ${rule.replacement.join(" ") || "nothing"} matches at ${i}.`,
                { rule: rule.pattern.join(" ") },
                matched,
            );
            const candidate = rule.cost + (dp[i + rule.pattern.length] ?? 0);
            if (candidate < (dp[i] ?? Number.POSITIVE_INFINITY)) {
                dp[i] = candidate;
                choices[i] = `${rule.pattern.join("+")}=>${rule.replacement.join("+") || "drop"}`;
            }
            yield frame(
                6,
                i,
                `Candidate cost ${rule.cost} + ${dp[i + rule.pattern.length] ?? 0} = ${candidate}; dp[${i}] is now ${dp[i]}.`,
                { candidate, best: dp[i] ?? 0 },
            );
        }

        yield frame(5, i, `Keep the best choice at ${i}: ${choices[i]} with cost ${dp[i]}.`, {
            best: dp[i] ?? 0,
        });
    }

    yield frame(
        7,
        0,
        `Minimum cost ${dp[0]} after applying the recorded rewrites.`,
        { answer: dp[0] ?? 0 },
        new Map([[`dp-0`, "sorted"]]),
    );
}

/** The peephole optimization module, registered with the engine. */
const module: AlgorithmModule = {
    id: "peephole-optimization-dp",
    name: "Peephole Optimization",
    category: "dynamic-programming",
    complexity: { time: "O(n * R * L)", space: "O(n)" },
    defaultInput: { instructions: DEFAULT_INSTRUCTIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the instruction stream, per-instruction costs, and rewrite rules",
        "dp[n] <- 0, nothing left to optimize",
        "for i <- n-1 down to 0",
        "dp[i] <- cost(instruction[i]) + dp[i+1], leaving the instruction alone",
        "for each rule whose pattern matches at i",
        "record the choice that produced dp[i]",
        "dp[i] <- min(dp[i], rule.cost + dp[i + pattern length])",
        "done: dp[0] is the minimum cost; follow the choices to rebuild the code",
    ],
    education: {
        intuition:
            "Rewrites can overlap, so greedily applying the first match can block a better combination. The cheapest way to optimize a suffix depends only on the position where it starts, which gives one DP state per position and lets each rule compete on equal footing.",
        invariants: [
            "When position i is processed, every dp entry to its right is final.",
            "dp[i] never exceeds the cost of leaving instruction i untouched.",
            "choices[i] names a rewrite that achieves dp[i].",
        ],
        correctness:
            "Any optimized program starting at i either leaves instruction i alone, or applies some rule whose pattern begins at i. In the first case the rest is an optimized suffix from i+1; in the second the rule covers the next L instructions and the rest is an optimized suffix from i+L. Taking the minimum over these disjoint cases is the recurrence, and induction from the base dp[n] = 0 proves dp[i] is optimal. The stored choices witness an optimal program.",
        complexityRationale:
            "Each of the n positions examines every rule once, and matching a rule compares at most L tokens, so time is O(n * R * L). The dp and choice arrays hold n + 1 entries, giving O(n) space.",
        uses: [
            "Peephole and superoptimizer passes in compiler back ends",
            "Instruction compression in embedded code generators",
            "Teaching weighted interval selection over a linear code stream",
        ],
        references: [
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, Chapter 9",
            "McKeeman, Peephole optimization, Communications of the ACM, 1965",
        ],
        workedExample:
            "For LOAD CONST ADD STORE with costs 2, 1, 1, 2, the rule CONST ADD -> INC saves one unit, so the suffix DP picks INC and the total drops from 6 to 5.",
    },
};

export default module;

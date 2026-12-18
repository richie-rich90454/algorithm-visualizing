/**
 * target-string-ways.ts - Number of Ways to Form a Target String
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dictionary is given as a list of words of equal length, so column i holds
 * one character per word. Spell a target string by taking characters from
 * columns in increasing order, at most one character per column:
 *
 *   for each column i, for j from min(i, m) down to 1:
 *       dp[j] += dp[j-1] * count of target[j-1] in column i
 *
 * Why DP works: processing columns left to right, dp[j] counts the ways to
 * spell the first j target characters. A new column either is unused or
 * supplies the next character, and iterating j downward prevents a column from
 * being used twice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(columns * m)
 *   Space: O(m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The dp entry being updated is YELLOW (comparing).
 *   - The entry it reads is BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[0] = 1 is the empty prefix.
 *   - Downward iteration keeps each column used at most once.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a row of bar entities for the dp array.
 *
 * @param values The dp values.
 * @param states Optional index to state overrides.
 * @returns Bar entities carrying index metadata.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Number of Ways to Form a Target String generator.
 *
 * @param input `{ target, words }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { target?: string; words?: string[] } | null) ?? {};
    const target = String(task.target ?? "aba").slice(0, 100);
    const words = (Array.isArray(task.words) ? task.words : ["aba", "abb", "bab"])
        .slice(0, 50)
        .map((w) => String(w).slice(0, 100));
    const m = target.length;
    const width = words[0]?.length ?? 0;
    const columns = width;
    let step = 0;

    if (m === 0 || columns === 0 || width <= 0) {
        yield {
            stepNumber: step,
            entities: makeBars([1]),
            edges: [],
            description: "Empty target or dictionary: there is nothing to spell.",
            codeLineNumber: 0,
            layout: "array",
            meta: { target, columns },
        };
        return;
    }

    const dp: number[] = new Array<number>(m + 1).fill(0);
    dp[0] = 1;

    yield {
        stepNumber: step,
        entities: makeBars(dp),
        edges: [],
        description: `Spell "${target}" from ${columns} column(s) of ${words.length} word(s). dp[0] = 1.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { target, columns },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(dp, new Map<number, EntityState>([[0, "active"]])),
        edges: [],
        description:
            "dp[j] counts ways to spell the first j target characters with the columns seen so far.",
        codeLineNumber: 1,
        layout: "array",
        meta: { target, columns },
    };
    step += 1;

    for (let i = 0; i < columns; i += 1) {
        const counts = new Map<string, number>();
        for (const word of words) {
            const ch = word[i];
            if (ch === undefined) {
                continue;
            }
            counts.set(ch, (counts.get(ch) ?? 0) + 1);
        }
        const summary = [...counts.entries()]
            .sort((x, y) => x[0].localeCompare(y[0]))
            .map(([ch, count]) => `${ch}:${count}`)
            .join(" ");

        yield {
            stepNumber: step,
            entities: makeBars(dp),
            edges: [],
            description: `Column ${i} holds ${summary}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { target, columns, column: i, summary },
        };
        step += 1;

        const upper = Math.min(i + 1, m);
        for (let j = upper; j >= 1; j -= 1) {
            const ch = target[j - 1] ?? "";
            const count = counts.get(ch) ?? 0;
            if (count === 0) {
                continue;
            }
            yield {
                stepNumber: step,
                entities: makeBars(
                    dp,
                    new Map<number, EntityState>([
                        [j, "comparing"],
                        [j - 1, "active"],
                    ]),
                ),
                edges: [],
                description: `Column ${i} can supply "${ch}" ${count} way(s) for dp[${j}] from dp[${j - 1}] = ${dp[j - 1]}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { target, columns, column: i, j, count },
            };
            step += 1;

            dp[j] = (dp[j] ?? 0) + (dp[j - 1] ?? 0) * count;
            yield {
                stepNumber: step,
                entities: makeBars(dp, new Map<number, EntityState>([[j, "sorted"]])),
                edges: [],
                description: `dp[${j}] = ${dp[j]} after using column ${i}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { target, columns, column: i, j },
            };
            step += 1;
        }
    }

    const answer = dp[m] ?? 0;
    yield {
        stepNumber: step,
        entities: makeBars(dp, new Map<number, EntityState>([[m, "sorted"]])),
        edges: [],
        description: `Answer: "${target}" can be formed ${answer} way(s).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { target, columns, answer },
    };
}

/** The Target String Ways module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Walk the dictionary columns left to right. dp[j] counts how many ways the first j target characters have been spelled so far. When a column contains the next needed character c times, each existing way spawns c new ways, so dp[j] grows by dp[j-1] times c. Updating j from high to low stops one column from being reused.",
        invariants: [
            "dp[j] counts ways to spell target[:j] using processed columns.",
            "dp[0] = 1 represents the empty prefix.",
            "Downward iteration ensures each column contributes at most one character.",
        ],
        correctness:
            "After processing a column, any way to spell target[:j] either did not use the column, leaving dp[j], or used it for target[j-1], which requires an earlier way for target[:j-1] and one of the c matching characters. These cases partition the possibilities, so the update is exact. Induction over columns proves the final dp[m] is the number of ways.",
        complexityRationale:
            "Each column touches at most m dp entries and counting its characters costs O(words), so the dominant work is O(columns*m) time. The dp array needs O(m) space.",
        uses: [
            "Counting alignments of a pattern to a word list",
            "Combinatorial text generation",
            "A template for column-by-column counting DP",
        ],
        references: [
            "LeetCode problem 1639, Number of Ways to Form a Target String Given a Dictionary",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "For target aba with words aba, abb, and bab, column 0 offers a twice, column 1 offers b twice, and column 2 offers a once. Multiplying the choices gives 2 * 2 * 1 = 4 ways.",
    },
    id: "target-string-ways",
    name: "Number of Ways to Form a Target String",
    category: "dynamic-programming",
    complexity: { time: "O(columns·m)", space: "O(m)" },
    defaultInput: { target: "aba", words: ["aba", "abb", "bab"] },
    visualType: "array",
    run,
    pseudocode: [
        "set up dp[0] <- 1 and dp[j] <- 0 for j > 0",
        "dp[j] counts ways to spell the first j target characters with processed columns",
        "for each dictionary column i, count how often each character appears",
        "for j from min(i+1, m) down to 1, if target[j-1] is in the column",
        "dp[j] <- dp[j] + dp[j-1] * count of that character",
        "answer <- dp[m]",
    ],
};

export default module;

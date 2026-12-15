/**
 * maximum-score-words-formed-by-letters.ts - Maximum Score Words Formed by Letters
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a list of words, a multiset of available letters, and a score for each
 * letter, choose a subset of words that can be spelled without exceeding the
 * letter supply and maximize the total score. Each word may be used at most
 * once.
 *
 * The subset is a bitmask. The letter usage of a mask is the usage of the mask
 * without its lowest word plus the letters of that word, so every mask is
 * built from a smaller one:
 *
 *   used[mask]  = used[mask - low] + letters(words[low])
 *   value[mask] = value[mask - low] + score(words[low])  when used fits
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * (n + L))
 *   Space: O(2^n * L)
 *   where L is the total length of all words.
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows list every letter with its used count and available count.
 *   - Letters of the word just added are YELLOW (comparing).
 *   - A subset whose letters fit is GREEN (sorted); an overfull one is gray.
 *   - The current mask, word, score, and best score sit in the footer rows.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - used[mask] counts exactly the letters of the words in mask.
 *   - value[mask] is only meaningful when used[mask] fits the supply.
 *   - best is nondecreasing as masks are processed.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for a small matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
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
 * Subset DP over words with a letter budget.
 *
 * @param input `{ words, letters, scores }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { words?: string[]; letters?: string[]; scores?: Record<string, number> } | null) ?? {};
    const words = (
        Array.isArray(task.words) ? task.words : ["ab", "bc", "cd"]
    )
        .slice(0, 8)
        .map((word) => String(word).slice(0, 8));
    const letters = (Array.isArray(task.letters) ? task.letters : ["a", "b", "c", "d"])
        .slice(0, 16)
        .map((letter) => String(letter).slice(0, 1));
    const supplied = task.scores ?? { a: 1, b: 2, c: 3, d: 4 };
    const scoreOf = (letter: string): number => Math.floor(Number(supplied[letter] ?? 0)) || 0;

    const available = new Map<string, number>();
    for (const letter of letters) available.set(letter, (available.get(letter) ?? 0) + 1);
    const alphabet = [...available.keys()].sort();
    const n = words.length;
    const totalMasks = 1 << n;
    const used: Array<Map<string, number>> = Array.from({ length: totalMasks }, () => new Map());
    const value: number[] = new Array<number>(totalMasks).fill(0);
    let best = 0;
    let step = 0;

    const wordScore = (word: string): number => {
        let total = 0;
        for (const letter of word) total += scoreOf(letter);
        return total;
    };

    const frame = (
        line: number,
        mask: number,
        word: string,
        usage: Map<string, number>,
        fits: boolean,
        score: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const matrix: Array<Array<number | string>> = [["letter", "used", "available"]];
        for (const letter of alphabet) {
            matrix.push([letter, usage.get(letter) ?? 0, available.get(letter) ?? 0]);
        }
        matrix.push(["mask", mask, totalMasks - 1]);
        matrix.push(["word", word || "-", ""]);
        matrix.push(["score", score, fits ? "fits" : "over"]);
        matrix.push(["best", best, ""]);
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { words: n, mask, best, ...meta },
        };
    };

    yield frame(
        0,
        -1,
        "",
        new Map(),
        true,
        0,
        new Map(),
        `Budget ${alphabet.map((letter) => `${letter}:${available.get(letter)}`).join(" ")} over ${n} word(s); best starts at 0.`,
    );

    yield frame(
        1,
        0,
        "",
        new Map(),
        true,
        0,
        new Map(),
        `Mask 0 uses no letters and scores 0.`,
    );

    for (let mask = 1; mask < totalMasks; mask += 1) {
        yield frame(
            2,
            mask,
            "",
            new Map(),
            true,
            0,
            new Map(),
            `Process subset mask ${mask} of ${totalMasks - 1}.`,
        );

        let low = 0;
        while (((mask >> low) & 1) === 0) low += 1;
        const prev = mask ^ (1 << low);
        const word = words[low] ?? "";
        yield frame(
            3,
            mask,
            word,
            used[prev] ?? new Map(),
            true,
            0,
            new Map(),
            `Lowest word is "${word}" (bit ${low}); the rest is mask ${prev}.`,
            { low, prev },
        );

        const usage = new Map(used[prev] ?? new Map<string, number>());
        for (const letter of word) usage.set(letter, (usage.get(letter) ?? 0) + 1);
        used[mask] = usage;
        const letterStates = new Map<string, EntityState>();
        alphabet.forEach((letter, index) => {
            if (word.includes(letter)) letterStates.set(`${index + 1},1`, "comparing");
            else if ((usage.get(letter) ?? 0) > 0) letterStates.set(`${index + 1},1`, "active");
        });
        yield frame(
            4,
            mask,
            word,
            usage,
            true,
            0,
            letterStates,
            `Add the letters of "${word}" to the usage of mask ${prev}.`,
        );

        let fits = true;
        for (const [letter, count] of usage) {
            if (count > (available.get(letter) ?? 0)) fits = false;
        }
        const gained = wordScore(word);
        const score = fits ? (value[prev] ?? 0) + gained : 0;
        yield frame(
            5,
            mask,
            word,
            usage,
            fits,
            score,
            fits ? new Map([[`${alphabet.length + 1},2`, "sorted"]]) : new Map(),
            fits
                ? `The letters fit: value[${mask}] = value[${prev}] + ${gained} = ${score}.`
                : `The letters of "${word}" exceed the budget, so mask ${mask} is rejected.`,
            { gained },
        );

        if (fits) {
            value[mask] = score;
            if (score > best) best = score;
        }
        yield frame(
            6,
            mask,
            word,
            usage,
            fits,
            score,
            new Map([[`${alphabet.length + 4},1`, "highlight"]]),
            `Best score after mask ${mask} is ${best}.`,
        );
    }

    yield frame(
        7,
        totalMasks - 1,
        "",
        new Map(),
        true,
        best,
        new Map([[`${alphabet.length + 4},1`, "sorted"]]),
        `Done: the maximum score is ${best}.`,
        { answer: best },
    );
}

/** The maximum-score subset module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-score-words-formed-by-letters",
    name: "Maximum Score Words Formed by Letters",
    category: "dynamic-programming",
    complexity: { time: "O(2^n * (n + L))", space: "O(2^n * L)" },
    defaultInput: {
        words: ["ab", "bc", "cd"],
        letters: ["a", "b", "c", "d"],
        scores: { a: 1, b: 2, c: 3, d: 4 },
    },
    visualType: "grid",
    run,
    pseudocode: [
        "available <- counts of letters; best <- 0",
        "used[0] <- empty and value[0] <- 0",
        "for mask <- 1 to 2^n - 1:",
        "low <- lowest set bit; prev <- mask without low",
        "used[mask] <- used[prev] + letters of words[low]",
        "if used[mask] fits available: value[mask] <- value[prev] + score(words[low])",
        "best <- max(best, value[mask])",
        "done: best is the maximum score over all usable subsets",
    ],
    education: {
        intuition:
            "A selection of words is a subset, and the only thing a subset consumes is letters. Building subsets by adding one word at a time lets each mask reuse the letter count of a smaller mask instead of recounting from scratch. Checking the budget once per mask then decides whether the subset is feasible and what it scores.",
        invariants: [
            "used[mask] is the exact letter multiset of the words in mask.",
            "value[mask] is the score of mask when mask fits the budget, and 0 otherwise.",
            "best equals the maximum value over every feasible mask processed so far.",
        ],
        correctness:
            "Every nonempty mask has a unique lowest set bit, so the recurrence reaches it from exactly one smaller mask and adds exactly one word. Induction on the mask value shows used[mask] is the true multiset and value[mask] the true score whenever the letters fit. The loop visits every subset, so best at the end is the maximum feasible score.",
        complexityRationale:
            "There are 2^n masks. Copying and checking the letter usage costs O(L) per mask, where L is the total word length, and computing each word score adds O(n) per mask in the worst case. The usage maps for all masks take O(2^n * L) space.",
        uses: [
            "Budgeted selection problems such as loadout or inventory planning",
            "Feature subset scoring under resource constraints",
            "Teaching bitmask dynamic programming over subsets",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "LeetCode problem 1255, Maximum Score Words Formed by Letters",
        ],
        workedExample:
            "With words ab, bc, cd, letters a, b, c, d, and scores 1, 2, 3, 4, the masks ab and cd together use each letter once and score 3 + 7 = 10. Any mask containing both ab and bc needs two b's and is rejected, so 10 is the maximum.",
    },
};

export default module;

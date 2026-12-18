/**
 * wordle-solver.ts - Entropy-Guided Wordle Solver
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wordle hides a five-letter word and answers each guess with a pattern of
 * green (right letter, right place), yellow (right letter, wrong place), and
 * gray (letter not available). This solver keeps the set of words that are
 * still consistent with every answer so far. Before each guess it scores every
 * word in the dictionary by the expected information (Shannon entropy) of the
 * answer pattern it would produce over the surviving candidates, then plays
 * the highest-scoring word. Ties go to the earlier word in the list, so the
 * play is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(attempts * words * candidates * word length)
 *   Space: O(words + candidates) for the dictionary and the survivor set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per attempt, one cell per letter of the guess.
 *   - Green answers are green cells, yellows are comparing, grays are idle.
 *   - The metadata reports the chosen entropy and the survivor count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const WORD_LENGTH = 5;
const MAX_ATTEMPTS = 6;

const DEFAULT_WORDS = [
    "crane",
    "slate",
    "audio",
    "house",
    "spice",
    "flame",
    "brick",
    "ghost",
    "plant",
    "wound",
];

/**
 * Score one guess against a secret: 2 green, 1 yellow, 0 gray.
 * Greens are assigned first, then yellows consume the remaining letter counts.
 */
export function feedback(secret: string, guess: string): number[] {
    const result = Array.from({ length: WORD_LENGTH }, () => 0);
    const remaining = new Map<string, number>();
    for (let i = 0; i < WORD_LENGTH; i += 1) {
        const letter = secret[i] ?? "";
        if (letter !== (guess[i] ?? "")) {
            remaining.set(letter, (remaining.get(letter) ?? 0) + 1);
        }
    }
    for (let i = 0; i < WORD_LENGTH; i += 1) {
        const letter = guess[i] ?? "";
        if (letter === (secret[i] ?? "")) {
            result[i] = 2;
            continue;
        }
        const count = remaining.get(letter) ?? 0;
        if (count > 0) {
            result[i] = 1;
            remaining.set(letter, count - 1);
        }
    }
    return result;
}

/** Expected information in bits from guessing `guess` over `candidates`. */
export function entropy(guess: string, candidates: string[]): number {
    if (candidates.length === 0) return 0;
    const buckets = new Map<string, number>();
    for (const word of candidates) {
        const key = feedback(word, guess).join("");
        buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    let total = 0;
    for (const count of buckets.values()) {
        const probability = count / candidates.length;
        total -= probability * Math.log2(probability);
    }
    return total;
}

/** Keep the words whose answer pattern to `guess` matches `pattern`. */
export function filterCandidates(candidates: string[], guess: string, pattern: number[]): string[] {
    return candidates.filter((word) => {
        const answer = feedback(word, guess);
        return answer.every((value, index) => value === pattern[index]);
    });
}

interface Attempt {
    guess: string;
    pattern: number[] | null;
}

/** Build the six-by-five board, coloring answered rows by their pattern. */
function makeCells(attempts: Attempt[]): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < MAX_ATTEMPTS; row += 1) {
        const attempt = attempts[row];
        for (let col = 0; col < WORD_LENGTH; col += 1) {
            const letter = attempt?.guess[col] ?? "";
            let state: EntityState = "idle";
            if (attempt && attempt.pattern) {
                const value = attempt.pattern[col] ?? 0;
                state = value === 2 ? "sorted" : value === 1 ? "comparing" : "unvisited";
            } else if (attempt) {
                state = "active";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: letter.toUpperCase(),
                value: letter,
                state,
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

function patternText(pattern: number[] | null): string {
    if (!pattern) return "";
    return pattern.map((value) => (value === 2 ? "G" : value === 1 ? "Y" : "_")).join("");
}

/** The Wordle solver generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { secret?: string; words?: string[]; maxAttempts?: number } | null) ?? {};
    const words =
        Array.isArray(task.words) && task.words.length > 0
            ? task.words
                  .map((word) => String(word).toLowerCase())
                  .filter((word) => word.length === WORD_LENGTH)
            : DEFAULT_WORDS;
    const secret = typeof task.secret === "string" ? task.secret.toLowerCase() : "spice";
    const maxAttempts = Math.min(
        MAX_ATTEMPTS,
        Math.max(
            1,
            typeof task.maxAttempts === "number" ? Math.floor(task.maxAttempts) : MAX_ATTEMPTS,
        ),
    );

    const attempts: Attempt[] = [];
    let candidates = [...words];
    let step = 0;
    let solved = false;
    let lastEntropy = 0;

    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(attempts),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: MAX_ATTEMPTS,
            cols: WORD_LENGTH,
            attempt: attempts.length,
            candidatesLeft: candidates.length,
            entropy: lastEntropy,
            solved,
            ...meta,
        },
    });

    yield frame(`Loaded ${words.length} words; the secret word is hidden among them.`, 0, {});
    yield frame(`Start with all ${candidates.length} words as candidates.`, 1, {});

    for (
        let attemptIndex = 0;
        attemptIndex < maxAttempts && !solved && candidates.length > 0;
        attemptIndex += 1
    ) {
        attempts.push({ guess: "", pattern: null });
        yield frame(`Attempt ${attemptIndex + 1}: choose a guess from the dictionary.`, 2, {});

        const tried = new Set(attempts.slice(0, -1).map((attempt) => attempt.guess));
        const pool = candidates.length <= 2 ? candidates : words.filter((word) => !tried.has(word));
        const scored = pool.map((word) => ({ word, score: entropy(word, candidates) }));
        const entropies: Record<string, number> = {};
        for (const entry of scored) entropies[entry.word] = Number(entry.score.toFixed(3));
        let best = scored[0]!;
        for (const entry of scored) {
            if (entry.score > best.score + 1e-12) best = entry;
        }
        lastEntropy = best.score;
        yield frame(
            `Score every guess by expected information; the best is "${best.word}" at ${best.score.toFixed(3)} bits.`,
            3,
            { entropies },
        );

        const current = attempts[attempts.length - 1]!;
        current.guess = best.word;
        yield frame(`Play "${best.word}".`, 4, { guess: best.word });

        const pattern = feedback(secret, best.word);
        current.pattern = pattern;
        yield frame(
            `Answer for "${best.word}": ${patternText(pattern)} (green, yellow, gray).`,
            5,
            { guess: best.word, pattern: patternText(pattern) },
        );

        candidates = filterCandidates(candidates, best.word, pattern);
        solved = pattern.every((value) => value === 2);
        yield frame(`${candidates.length} word(s) remain consistent with every answer.`, 6, {
            guess: best.word,
            pattern: patternText(pattern),
        });
        yield frame(
            solved
                ? `Solved "${best.word}" in ${attemptIndex + 1} attempt(s).`
                : `Not solved yet; continue with ${candidates.length} candidate(s).`,
            7,
            { guess: best.word, pattern: patternText(pattern) },
        );
    }

    yield frame(
        solved
            ? `Done: found "${secret}" in ${attempts.length} attempt(s).`
            : `Done: the secret was not found; ${candidates.length} candidate(s) remain.`,
        8,
        { secretRevealed: solved ? secret : "" },
    );
}

const module: AlgorithmModule = {
    id: "wordle-solver",
    name: "Wordle Solver",
    category: "game",
    complexity: { time: "O(attempts * words * candidates * 5)", space: "O(words + candidates)" },
    defaultInput: { secret: "spice", words: DEFAULT_WORDS, maxAttempts: MAX_ATTEMPTS },
    visualType: "grid",
    run,
    pseudocode: [
        "load the word list and the hidden secret word",
        "candidates ← all words in the list",
        "for attempt 1 to 6:",
        "for each guess: compute the answer distribution over candidates",
        "pick the guess with the maximum expected information",
        "submit the guess and read the green, yellow, gray pattern",
        "keep only candidates whose pattern matches the answer",
        "stop when the secret is found",
        "done: report the attempts used and the remaining candidates",
    ],
    education: {
        intuition:
            "Every guess is a question whose answer splits the remaining candidates into groups. The best question is the one whose answer is hardest to predict, because it removes the most uncertainty on average. Shannon entropy measures exactly that, so the solver plays the word with the highest entropy and then discards every candidate that would have produced a different answer.",
        invariants: [
            "The secret word is always among the candidates until it is guessed.",
            "Every candidate produces the same answer pattern for every completed guess.",
            "Greens are assigned before yellows, so repeated letters are counted correctly.",
            "Entropy is zero when all candidates answer a guess the same way.",
        ],
        correctness:
            "The answer pattern is a deterministic function of the secret, so filtering by the observed pattern can never remove the secret; the invariant holds by induction. A pattern of five greens means the guess equals the secret. Because each attempt strictly reduces the candidate set or solves the puzzle, the loop terminates. The entropy choice does not affect correctness, only the expected number of attempts, and it maximizes the expected drop in log-likelihood over the candidate distribution.",
        complexityRationale:
            "For each attempt the solver scores every dictionary word against every surviving candidate, and each comparison touches five letters, giving O(words * candidates * 5) per attempt and the stated total. The dictionary and survivor set are the only stored data.",
        uses: [
            "Playing Wordle and similar word-guessing games",
            "Teaching information gain and greedy decision making",
            "Active learning, where the same rule picks the most informative label query",
        ],
        references: [
            "Shannon, A Mathematical Theory of Communication, Bell System Technical Journal, 1948",
            "Wardle, Wordle, 2021",
            "3Blue1Brown, Solving Wordle using Information Theory, 2022",
        ],
        workedExample:
            "With candidates crane, slate, and spice, guessing slate splits them into three different patterns, so its entropy is log2(3) ≈ 1.585 bits. If the answer is spice the pattern marks s yellow, l gray, a gray, t gray, e green. Filtering leaves only spice, which is solved on the next attempt.",
    },
};

export default module;

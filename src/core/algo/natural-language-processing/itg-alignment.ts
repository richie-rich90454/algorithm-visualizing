/**
 * itg-alignment.ts - Inversion Transduction Grammar Alignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An inversion transduction grammar generates a pair of sentences together:
 * a span pair either emits one matched word pair, or splits into two span
 * pairs concatenated straight or inverted. Maximizing the number of matched
 * dictionary pairs over all parses gives a word alignment that is guaranteed
 * to be hierarchically consistent, which is why ITG alignments are used as
 * priors in statistical machine translation.
 *
 *   A -> [A A]   straight concatenation
 *   A -> <A A>   inverted concatenation
 *   A -> (s, t)  terminal pair from the dictionary
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 m^2 (n + m)) over all span pairs and their splits
 *   Space: O(n^2 m^2) for the memoized best parse per span pair
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Source words are nodes S0.. and target words T0.., laid out as a graph.
 *   - The span pair being solved is YELLOW (comparing); words already aligned
 *     are GREEN (sorted).
 *   - meta carries the dictionary, the current span, and the memo table.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualEdge,
    VisualFrame,
} from "@/types";

interface Task {
    source: string[];
    target: string[];
    dictionary: Array<[string, string]>;
}

const DEFAULT_TASK: Task = {
    source: ["the", "red", "car"],
    target: ["el", "coche", "rojo"],
    dictionary: [
        ["the", "el"],
        ["red", "rojo"],
        ["car", "coche"],
    ],
};

function normalize(input: unknown): Task {
    const task =
        (input as { source?: unknown; target?: unknown; dictionary?: unknown } | null) ?? {};
    const words = (value: unknown, fallback: string[]): string[] =>
        Array.isArray(value)
            ? (value as unknown[])
                  .filter((word): word is string => typeof word === "string" && word.length > 0)
                  .slice(0, 5)
            : [...fallback];
    const source = words(task.source, DEFAULT_TASK.source);
    const target = words(task.target, DEFAULT_TASK.target);
    const dictionary = Array.isArray(task.dictionary)
        ? (task.dictionary as unknown[])
              .filter(
                  (pair): pair is [string, string] =>
                      Array.isArray(pair) &&
                      pair.length === 2 &&
                      typeof pair[0] === "string" &&
                      typeof pair[1] === "string",
              )
              .map(([s, t]): [string, string] => [s, t])
        : DEFAULT_TASK.dictionary.map(([s, t]): [string, string] => [s, t]);
    return {
        source: source.length > 0 ? source : [...DEFAULT_TASK.source],
        target: target.length > 0 ? target : [...DEFAULT_TASK.target],
        dictionary:
            dictionary.length > 0
                ? dictionary
                : DEFAULT_TASK.dictionary.map(([s, t]): [string, string] => [s, t]),
    };
}

type Split =
    | { kind: "empty" }
    | { kind: "terminal" }
    | { kind: "straight"; i: number; j: number }
    | { kind: "inverted"; i: number; j: number };

interface Cell {
    score: number;
    split: Split;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { source, target, dictionary } = normalize(input);
    const n = source.length;
    const m = target.length;
    const pairs = new Set(dictionary.map(([s, t]) => `${s}|${t}`));

    const best = new Map<string, Cell>();
    const key = (i1: number, i2: number, j1: number, j2: number): string =>
        `${i1},${i2},${j1},${j2}`;
    const get = (i1: number, i2: number, j1: number, j2: number): Cell =>
        best.get(key(i1, i2, j1, j2)) ?? { score: 0, split: { kind: "empty" } };

    let span: [number, number, number, number] = [0, 0, 0, 0];
    let alignment: Array<[number, number]> = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const [i1, i2, j1, j2] = span;
        const entities: VisualEntity[] = [];
        const alignedSources = new Set(alignment.map(([s]) => s));
        const alignedTargets = new Set(alignment.map(([, t]) => t));
        source.forEach((word, index) => {
            let state: EntityState = "idle";
            if (alignedSources.has(index)) state = "sorted";
            else if (index >= i1 && index < i2) state = "comparing";
            entities.push({
                id: `S-${index}`,
                type: "node",
                label: word,
                value: word,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { side: "source", index },
            });
        });
        target.forEach((word, index) => {
            let state: EntityState = "idle";
            if (alignedTargets.has(index)) state = "sorted";
            else if (index >= j1 && index < j2) state = "comparing";
            entities.push({
                id: `T-${index}`,
                type: "node",
                label: word,
                value: word,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { side: "target", index },
            });
        });
        const edges: VisualEdge[] = alignment
            .filter(([s, t]) => s < i2 && t < j2)
            .map(([s, t]) => ({
                id: `align-${s}-${t}`,
                sourceId: `S-${s}`,
                targetId: `T-${t}`,
                label: "",
                state: "path",
                directed: false,
            }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                source: source.join(" "),
                target: target.join(" "),
                dictionary: dictionary.map(([s, t]) => `${s}=${t}`),
                span: span.join(","),
                spanScore: get(i1, i2, j1, j2).score,
                memo: [...best.entries()].map(
                    ([entry, cell]) => `${entry}:${cell.score}:${cell.split.kind}`,
                ),
                alignment: alignment.map(([s, t]) => `${s}-${t}`),
                ...extra,
            },
        };
    };

    yield frame(
        `Align source "${source.join(" ")}" with target "${target.join(" ")}" using ${dictionary.length} dictionary pair(s).`,
        0,
    );

    for (let lenS = 0; lenS <= n; lenS += 1) {
        for (let lenT = 0; lenT <= m; lenT += 1) {
            for (let i1 = 0; i1 + lenS <= n; i1 += 1) {
                const i2 = i1 + lenS;
                for (let j1 = 0; j1 + lenT <= m; j1 += 1) {
                    const j2 = j1 + lenT;
                    span = [i1, i2, j1, j2];
                    yield frame(
                        `Span pair [${i1},${i2}) x [${j1},${j2}) with lengths ${lenS} and ${lenT}.`,
                        1,
                        { lenS, lenT },
                    );
                    if (lenS === 0 || lenT === 0) {
                        best.set(key(i1, i2, j1, j2), { score: 0, split: { kind: "empty" } });
                        continue;
                    }

                    let score = 0;
                    let choice: Split = { kind: "empty" };

                    if (lenS === 1 && lenT === 1) {
                        const match = pairs.has(`${source[i1]}|${target[j1]}`);
                        yield frame(
                            `Terminal ${source[i1]} ~ ${target[j1]}: ${match ? "dictionary match" : "no match"}.`,
                            2,
                            { terminal: match },
                        );
                        if (match) {
                            score = 1;
                            choice = { kind: "terminal" };
                        }
                    }

                    yield frame(`Try every split of the source and target spans.`, 3);
                    const candidates: Array<{
                        kind: "straight" | "inverted";
                        i: number;
                        j: number;
                        score: number;
                    }> = [];
                    const consider = (i: number, j: number): void => {
                        candidates.push({
                            kind: "straight",
                            i,
                            j,
                            score: get(i1, i, j1, j).score + get(i, i2, j, j2).score,
                        });
                        candidates.push({
                            kind: "inverted",
                            i,
                            j,
                            score: get(i1, i, j, j2).score + get(i, i2, j1, j).score,
                        });
                    };
                    for (let i = i1 + 1; i < i2; i += 1) {
                        for (let j = j1; j <= j2; j += 1) consider(i, j);
                    }
                    for (let j = j1 + 1; j < j2; j += 1) {
                        for (let i = i1; i <= i2; i += 1) consider(i, j);
                    }
                    const bestOf = (
                        kind: "straight" | "inverted",
                    ): { i: number; j: number; score: number } =>
                        candidates
                            .filter((candidate) => candidate.kind === kind)
                            .reduce(
                                (best, candidate) =>
                                    candidate.score > best.score ? candidate : best,
                                { i: -1, j: -1, score: -1 },
                            );
                    const bestStraight = bestOf("straight");
                    const bestInverted = bestOf("inverted");

                    yield frame(
                        `Best straight split ${bestStraight.i >= 0 ? `at (${bestStraight.i}, ${bestStraight.j})` : "none"} scores ${Math.max(0, bestStraight.score)}.`,
                        4,
                        { straight: Math.max(0, bestStraight.score) },
                    );
                    yield frame(
                        `Best inverted split ${bestInverted.i >= 0 ? `at (${bestInverted.i}, ${bestInverted.j})` : "none"} scores ${Math.max(0, bestInverted.score)}.`,
                        4,
                        { inverted: Math.max(0, bestInverted.score) },
                    );

                    if (bestStraight.score > score && bestStraight.i >= 0) {
                        score = bestStraight.score;
                        choice = { kind: "straight", i: bestStraight.i, j: bestStraight.j };
                    }
                    if (bestInverted.score > score && bestInverted.i >= 0) {
                        score = bestInverted.score;
                        choice = { kind: "inverted", i: bestInverted.i, j: bestInverted.j };
                    }
                    best.set(key(i1, i2, j1, j2), { score, split: choice });
                    yield frame(`Keep score ${score} with a ${choice.kind} parse.`, 4, {
                        choice: choice.kind,
                    });
                }
            }
        }
    }

    span = [0, n, 0, m];
    const stack: Array<[number, number, number, number]> = [[0, n, 0, m]];
    while (stack.length > 0) {
        const [i1, i2, j1, j2] = stack.pop() as [number, number, number, number];
        span = [i1, i2, j1, j2];
        const cell = get(i1, i2, j1, j2);
        yield frame(`Backtrack span [${i1},${i2}) x [${j1},${j2}): ${cell.split.kind}.`, 5, {
            backtrack: cell.split.kind,
        });
        if (cell.split.kind === "terminal") {
            alignment = [...alignment, [i1, j1] as [number, number]];
        } else if (cell.split.kind === "straight") {
            stack.push([cell.split.i, i2, cell.split.j, j2]);
            stack.push([i1, cell.split.i, j1, cell.split.j]);
        } else if (cell.split.kind === "inverted") {
            stack.push([cell.split.i, i2, j1, cell.split.j]);
            stack.push([i1, cell.split.i, cell.split.j, j2]);
        }
    }
    alignment = alignment.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    span = [0, n, 0, m];
    yield frame(
        `Done: alignment {${alignment.map(([s, t]) => `${source[s]}-${target[t]}`).join(", ")}} with score ${get(0, n, 0, m).score}.`,
        6,
        { score: get(0, n, 0, m).score },
    );
}

const module: AlgorithmModule = {
    id: "itg-alignment",
    name: "ITG Word Alignment",
    category: "natural-language-processing",
    complexity: { time: "O(n^2 m^2 (n + m))", space: "O(n^2 m^2)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "graph",
    run,
    pseudocode: [
        "input: source words, target words, and a bilingual dictionary",
        "for every pair of spans over source and target, in increasing length",
        "start with the terminal score if the span is a single matching pair",
        "try every split of the source and target spans",
        "score the straight concatenation of the two sub-spans; score the inverted concatenation of the two sub-spans; keep the best score and remember the split and orientation",
        "backtrack from the full span, collecting matched word pairs",
        "done: return the alignment and its score",
    ],
    education: {
        intuition:
            "Word order differs between languages, but usually in nested chunks: an adjective and noun swap together, a whole phrase moves as a unit. ITG captures exactly that by building the alignment recursively, either keeping the two halves in order or swapping them. Finding the best such parse is a dynamic program over rectangles of the source-by-target grid.",
        invariants: [
            "Every span pair is solved after all of its proper sub-spans.",
            "The score of a span pair is the maximum number of matches over all ITG parses of it.",
            "Every alignment pair uses one source word and one target word at most once.",
            "Backtracking visits exactly the spans that make up the winning parse.",
        ],
        correctness:
            "The grammar generates every hierarchically consistent alignment exactly once, and the recurrence takes the maximum over the terminal, straight, and inverted productions. By induction on the total span length, each sub-span stores its optimal score, so combining them considers every parse of the larger span and keeps the best. The backtrack follows the stored choice for each span, so it reconstructs a parse whose terminals are precisely the alignment pairs, and its score equals the optimum.",
        complexityRationale:
            "There are O(n^2 m^2) span pairs. For each, the split search tries O(n m) pairs of cut points and each candidate does constant work, giving O(n^2 m^2 (n + m)) overall once the one-sided splits are counted. The memo table stores one cell per span pair, O(n^2 m^2) space.",
        uses: [
            "Word alignment priors for statistical machine translation",
            "Bilingual lexicon induction",
            "Reordering constraints in parsing-based translation",
        ],
        references: [
            "D. Wu, 'Stochastic Inversion Transduction Grammars and Bilingual Parsing of Parallel Corpora', Computational Linguistics, 1997",
            "P. Koehn, Statistical Machine Translation, Chapter 4",
            "Zens and Ney, 'A Comparative Study of Many-to-Many Word Alignment for Statistical Machine Translation', 2008",
        ],
        workedExample:
            "Aligning the red car with el coche rojo, the dictionary has the-el, red-rojo, car-coche. A straight parse can match the-el and then leave the remaining span to an inverted parse that matches red-rojo and car-coche, giving all three pairs. The DP finds this split because the inverted half scores two against one for any straight alternative.",
    },
};

export default module;

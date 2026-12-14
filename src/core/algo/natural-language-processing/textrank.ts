/**
 * textrank.ts - TextRank Keyword Extraction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TextRank turns a text into a graph and ranks its words with the PageRank
 * recursion. Every content word is a vertex; two words that appear within a
 * window of W tokens are joined by an edge whose weight counts how often they
 * co-occur. A word becomes important when many important words point at it:
 *
 *   score[v] = (1 - d) / |V| + d * sum over neighbors u of
 *              ( w(u, v) / outWeight(u) ) * score[u]
 *
 * Repeating that update until it stops changing yields a stationary score for
 * every word, and the highest scores are the keywords of the text.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * E) for I iterations over E weighted edges
 *   Space: O(V + E) for the graph and the score vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One graph node per content word, labeled with its current score.
 *   - Co-occurrence edges carry their accumulated weight.
 *   - The word with the largest change is PURPLE (pivot); its neighbors are
 *     YELLOW (comparing); settled nodes are GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    text?: string;
    window?: number;
    damping?: number;
}

const STOPWORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "has", "he",
    "in", "is", "it", "its", "of", "on", "or", "that", "the", "their", "they", "this",
    "to", "was", "were", "will", "with", "we", "you", "i", "she", "his", "her", "them",
]);

const DEFAULT_TEXT =
    "The cat sat on the mat. The dog sat on the log. The cat chased the dog.";

function normalize(input: unknown): { text: string; window: number; damping: number } {
    const task = (input as Task | null) ?? {};
    const text = typeof task.text === "string" && task.text.length > 0 ? task.text : DEFAULT_TEXT;
    const window = Number.isFinite(task.window) ? Math.max(1, Math.min(5, Math.floor(task.window as number))) : 2;
    const damping = Number.isFinite(task.damping)
        ? Math.max(0.01, Math.min(0.99, task.damping as number))
        : 0.85;
    return { text: text.slice(0, 400), window, damping };
}

const round = (value: number): number => Number(value.toFixed(9));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { text, window, damping } = normalize(input);
    const tokens = (text.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(
        (token) => !STOPWORDS.has(token),
    );
    const words = [...new Set(tokens)].sort();
    const index = new Map(words.map((word, position) => [word, position]));
    const weight = new Map<string, number>();
    const edgeKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const weights: number[][] = words.map(() => words.map(() => 0));
    let scores = words.map(() => (words.length > 0 ? 1 / words.length : 0));
    let active: string[] = [];
    let pivot: string | null = null;
    let iteration = 0;
    let delta = Number.POSITIVE_INFINITY;
    let converged = false;
    const maxIterations = 100;
    const epsilon = 1e-10;
    const ranking: string[] = [];
    let step = 0;

    const edges = (): VisualEdge[] =>
        [...weight.entries()]
            .filter(([, value]) => value > 0)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([key, value]) => {
                const [a, b] = key.split("|") as [string, string];
                return {
                    id: `edge-${key}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: String(value),
                    state: a === pivot || b === pivot ? "comparing" : "idle",
                    directed: false,
                };
            });

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = words.map((word, position) => {
            const state: EntityState =
                word === pivot
                    ? "pivot"
                    : active.includes(word)
                      ? "comparing"
                      : converged
                        ? "sorted"
                        : "idle";
            return {
                id: `node-${word}`,
                type: "node",
                label: `${word}:${(scores[position] ?? 0).toFixed(4)}`,
                value: round(scores[position] ?? 0),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: position, score: round(scores[position] ?? 0) },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges(),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                words,
                tokens,
                scores: scores.map(round),
                weights: words.map((_, r) => words.map((__, c) => weights[r]?.[c] ?? 0)),
                pairs: [...weight.entries()]
                    .filter(([, value]) => value > 0)
                    .sort(([a], [b]) => (a < b ? -1 : 1))
                    .map(([key, value]) => `${key}:${value}`),
                damping,
                window,
                iteration,
                delta: Number.isFinite(delta) ? round(delta) : -1,
                converged,
                ranking,
                ...extra,
            },
        };
    };

    yield frame(`Input text with ${tokens.length} content token(s) after stopword removal.`, 0);

    yield frame(`Vocabulary of ${words.length} word(s): ${words.join(", ") || "empty"}.`, 1);

    for (let i = 0; i < tokens.length; i += 1) {
        const current = tokens[i] as string;
        for (let j = i + 1; j <= Math.min(i + window, tokens.length - 1); j += 1) {
            const other = tokens[j] as string;
            if (other === current) continue;
            const key = edgeKey(current, other);
            weight.set(key, (weight.get(key) ?? 0) + 1);
            const a = index.get(current) ?? 0;
            const b = index.get(other) ?? 0;
            weights[a]![b] = (weights[a]?.[b] ?? 0) + 1;
            weights[b]![a] = (weights[b]?.[a] ?? 0) + 1;
            pivot = current;
            active = [current, other];
            yield frame(
                `Co-occurrence (${current}, ${other}) within the window: edge weight is now ${weight.get(key)}.`,
                2,
            );
        }
    }
    pivot = null;
    active = [];

    yield frame(`Initialize every score to 1/|V| = ${(words.length > 0 ? 1 / words.length : 0).toFixed(6)}.`, 3);

    while (!converged && iteration < maxIterations) {
        iteration += 1;
        yield frame(`Iteration ${iteration}: start a Jacobi sweep.`, 4);

        const outWeight = words.map((_, position) =>
            words.reduce((sum, __, other) => sum + (weights[position]?.[other] ?? 0), 0),
        );
        const next = words.map((_, position) => {
            let inflow = 0;
            for (let other = 0; other < words.length; other += 1) {
                const w = weights[position]?.[other] ?? 0;
                const out = outWeight[other] ?? 0;
                if (w > 0 && out > 0) inflow += (w / out) * (scores[other] ?? 0);
            }
            return (1 - damping) / Math.max(1, words.length) + damping * inflow;
        });

        delta = 0;
        let pivotIndex = 0;
        next.forEach((value, position) => {
            const change = Math.abs(value - (scores[position] ?? 0));
            if (change > delta) {
                delta = change;
                pivotIndex = position;
            }
        });
        pivot = words[pivotIndex] ?? null;
        active = words.filter((word) => {
            const position = index.get(word) ?? 0;
            return Math.abs((next[position] ?? 0) - (scores[position] ?? 0)) > epsilon;
        });
        scores = next;
        yield frame(`Update every score from the previous vector; largest change ${delta.toExponential(3)}.`, 5);
        yield frame(`Max change delta = ${delta.toExponential(3)} against epsilon ${epsilon.toExponential(1)}.`, 6);
        converged = delta < epsilon;
    }

    active = [];
    yield frame(
        converged
            ? `Scores stopped changing after ${iteration} iteration(s).`
            : `Iteration cap ${maxIterations} reached before convergence.`,
        7,
        { converged },
    );

    ranking.push(
        ...words
            .map((word, position) => ({ word, score: scores[position] ?? 0 }))
            .sort((a, b) => b.score - a.score || (a.word < b.word ? -1 : 1))
            .map((entry) => entry.word),
    );
    yield frame(`Rank the words by score: ${ranking.join(", ") || "none"}.`, 8);

    pivot = ranking[0] ?? null;
    yield frame(
        `Done: keyword ranking starts with ${ranking.slice(0, 3).join(", ") || "nothing"}.`,
        9,
        { top: ranking.slice(0, 3) },
    );
}

const module: AlgorithmModule = {
    id: "textrank",
    name: "TextRank Keyword Extraction",
    category: "natural-language-processing",
    complexity: { time: "O(I*E)", space: "O(V+E)" },
    defaultInput: { text: DEFAULT_TEXT, window: 2, damping: 0.85 },
    visualType: "graph",
    run,
    pseudocode: [
        "input: text, window W, damping d",
        "tokenize and drop stopwords, keeping content words",
        "for each position i and each j up to i+W, add one to edge (word_i, word_j)",
        "initialize score[v] = 1/|V| for every vertex",
        "repeat until the scores converge",
        "   for each v: new[v] = (1-d)/|V| + d * sum over neighbors u of w(u,v)/out(u) * score[u]",
        "   delta = max |new[v] - score[v]|; then score = new",
        "until delta < epsilon",
        "rank vertices by score",
        "done: report the keywords in rank order",
    ],
    education: {
        intuition:
            "Words that keep company with other important words are themselves important, the same idea that ranks web pages by their links. Building a graph of nearby words turns that idea into a fixed-point equation: each word hands its score to its neighbors in proportion to how strongly they are linked, keeps a little for itself through the damping factor, and the process settles. The words left holding the most score are the ones the text keeps returning to.",
        invariants: [
            "Every edge weight is a positive integer count of co-occurrences.",
            "After initialization the scores sum to one, and each Jacobi sweep preserves that sum.",
            "The score of a word depends only on the previous sweep, never on the order of updates.",
            "Convergence is declared only when the largest single change falls below epsilon.",
        ],
        correctness:
            "The update is the PageRank fixed-point equation on the word graph. The transition matrix is column-stochastic after normalizing each vertex's edge weights by its out-weight, and the damping term makes it a contraction with factor d in the one-norm on the subspace of zero-sum vectors. Banach's fixed-point theorem then guarantees a unique stationary vector and linear convergence of the Jacobi iteration from any start. That vector is exactly the limit the algorithm computes, so the reported scores are the stationary importance of each word, and sorting them gives the keyword ranking.",
        complexityRationale:
            "Building the graph inspects at most W neighbors per token, O(n W) work. Each sweep visits every directed edge once, so I sweeps cost O(I E), and the scores, weights, and edges occupy O(V + E) space.",
        uses: [
            "Keyword and keyphrase extraction from documents",
            "Extractive summarization by ranking sentences instead of words",
            "Building term graphs for topic search and recommendation",
        ],
        references: [
            "R. Mihalcea, P. Tarau, TextRank: Bringing Order into Texts, EMNLP, 2004",
            "L. Page, S. Brin, R. Motwani, T. Winograd, The PageRank Citation Ranking, 1999",
            "M. Bianchini, M. Gori, F. Scarselli, Inside PageRank, ACM Transactions on Internet Technology, 2005",
        ],
        workedExample:
            "For \"cat sat mat, dog sat log\" with window 2, sat is adjacent to cat, mat, dog, and log, so it has the highest out-degree. After a few sweeps sat collects score from all four neighbors while each of them receives only part of sat's score, so sat ends first. Ties between equally connected words are broken alphabetically, which keeps the ranking reproducible.",
    },
};

export default module;

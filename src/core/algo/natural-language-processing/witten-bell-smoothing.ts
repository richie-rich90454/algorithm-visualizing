/**
 * witten-bell-smoothing.ts - Witten-Bell Smoothing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Witten-Bell interpolates a conditional distribution with a lower-order one,
 * weighting the escape mass by how many *distinct* continuations a context has
 * rather than by a fixed discount. For a context u seen N_u times with T_u
 * distinct successors,
 *
 *   P(s | u) = count(u, s) / (N_u + T_u)     for a seen successor s
 *   escape   = T_u / (N_u + T_u)
 *   P(w | u) = escape · P_unigram(w)          for an unseen w
 *
 * The intuition is that each new type is worth one "reserved" observation: a
 * context that keeps producing new words reserves more mass for the unknown, a
 * context that repeats the same word reserves little. The unigram model here is
 * itself smoothed as P1(w) = count(w) / (N + V) with vocabulary size V.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T corpus tokens plus O(S) for S successors
 *   Space: O(V + S) for the count tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per successor: its word, count, and conditional probability.
 *   - A trailing row shows the escape mass, and a final row the query word.
 *   - The successor being scored is YELLOW (comparing); scored ones GREEN
 *     (sorted); the escape and query rows PINK (pivot).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    corpus?: string[];
    context?: string;
    query?: string;
}

const DEFAULT_CORPUS = ["the", "cat", "sat", "on", "the", "mat", "the", "cat", "ate", "the", "rat", "the", "dog", "sat"];
const DEFAULT_CONTEXT = "the";
const DEFAULT_QUERY = "sat";

interface Successor {
    word: string;
    count: number;
    prob: number;
}

const round6 = (value: number): number => Number(value.toFixed(6));

function normalize(input: unknown): { tokens: string[]; context: string; query: string } {
    const task = (input as Task | null) ?? {};
    const tokens = Array.isArray(task.corpus)
        ? task.corpus
              .filter((token): token is string => typeof token === "string")
              .map((token) => token.toLowerCase())
              .slice(0, 400)
        : [];
    return {
        tokens: tokens.length > 0 ? tokens : [...DEFAULT_CORPUS],
        context: typeof task.context === "string" && task.context.length > 0 ? task.context.toLowerCase() : DEFAULT_CONTEXT,
        query: typeof task.query === "string" && task.query.length > 0 ? task.query.toLowerCase() : DEFAULT_QUERY,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tokens, context, query } = normalize(input);
    const unigram = new Map<string, number>();
    const bigram = new Map<string, number>();
    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i] as string;
        unigram.set(token, (unigram.get(token) ?? 0) + 1);
        if (i + 1 < tokens.length) {
            const pair = `${token} ${tokens[i + 1]}`;
            bigram.set(pair, (bigram.get(pair) ?? 0) + 1);
        }
    }
    const n = tokens.length;
    const vocab = unigram.size;

    const successors: Successor[] = [];
    let contextTotal = 0;
    let contextTypes = 0;
    let escape = 0;
    let p1 = 0;
    let pQuery = 0;
    let seen = false;
    let current = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        successors.forEach((successor, index) => {
            entities.push({
                id: `word-${index}`,
                type: "cell",
                label: successor.word,
                value: successor.word,
                state: index === current ? "comparing" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0 },
            });
            entities.push({
                id: `count-${index}`,
                type: "cell",
                label: String(successor.count),
                value: successor.count,
                state: index === current ? "comparing" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 1 },
            });
            entities.push({
                id: `prob-${index}`,
                type: "cell",
                label: successor.prob.toFixed(4),
                value: successor.prob,
                state: index === current ? "comparing" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 2 },
            });
        });
        const base = successors.length;
        entities.push({
            id: "escape",
            type: "cell",
            label: `escape ${escape.toFixed(4)}`,
            value: escape,
            state: "pivot",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: base, col: 0 },
        });
        entities.push({
            id: "query",
            type: "cell",
            label: `P(${query}|${context}) ${pQuery.toFixed(4)}`,
            value: pQuery,
            state: "pivot",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: base + 1, col: 0 },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                context,
                query,
                tokens: n,
                vocab,
                contextTotal,
                contextTypes,
                successors: successors.map((item) => `${item.word}:${item.count}:${round6(item.prob)}`),
                escape: round6(escape),
                unigramProb: round6(p1),
                queryProb: round6(pQuery),
                seen,
                ...extra,
            },
        };
    };

    yield frame(`Corpus of ${n} token(s); context "${context}", query "${query}".`, 0);
    yield frame(`Counted ${unigram.size} distinct token type(s) and ${bigram.size} distinct bigram(s).`, 1);

    const successorCounts = new Map<string, number>();
    for (const [pair, count] of bigram) {
        const [left, right] = pair.split(" ");
        if (left === context) {
            successorCounts.set(right as string, (successorCounts.get(right as string) ?? 0) + count);
            contextTotal += count;
        }
    }
    contextTypes = successorCounts.size;
    yield frame(
        `Context "${context}" occurs ${contextTotal} time(s) as a prefix with ${contextTypes} distinct successor(s).`,
        2,
    );

    const denominator = contextTotal + contextTypes;
    const ordered = [...successorCounts.keys()].sort();
    for (let index = 0; index < ordered.length; index += 1) {
        const word = ordered[index] as string;
        const count = successorCounts.get(word) as number;
        const prob = denominator > 0 ? count / denominator : 0;
        successors.push({ word, count, prob });
        current = index;
        yield frame(`P(${word}|${context}) = ${count} / (${contextTotal} + ${contextTypes}) = ${prob.toFixed(6)}.`, 3);
    }
    current = -1;

    escape = denominator > 0 ? contextTypes / denominator : 0;
    yield frame(`Escape mass = ${contextTypes} / ${denominator} = ${escape.toFixed(6)}.`, 4);

    const queryCount = unigram.get(query) ?? 0;
    p1 = n + vocab > 0 ? queryCount / (n + vocab) : 0;
    yield frame(`Unigram P1(${query}) = ${queryCount} / (${n} + ${vocab}) = ${p1.toFixed(6)}.`, 5);

    const seenCount = successorCounts.get(query) ?? 0;
    seen = seenCount > 0;
    pQuery = denominator > 0 ? (seen ? seenCount / denominator : escape * p1) : 0;
    yield frame(
        seen
            ? `"${query}" was seen after "${context}": P = ${seenCount} / ${denominator} = ${pQuery.toFixed(6)}.`
            : `"${query}" was not seen after "${context}": P = escape · P1 = ${escape.toFixed(6)} · ${p1.toFixed(6)} = ${pQuery.toFixed(6)}.`,
        6,
    );

    yield frame(
        `Done: P(${query}|${context}) = ${pQuery.toFixed(6)} with ${contextTypes} successor type(s) and escape ${escape.toFixed(6)}.`,
        7,
        { finalQueryProb: round6(pQuery) },
    );
}

const module: AlgorithmModule = {
    id: "witten-bell-smoothing",
    name: "Witten-Bell Smoothing",
    category: "natural-language-processing",
    complexity: { time: "O(T + S)", space: "O(V + S)" },
    defaultInput: { corpus: DEFAULT_CORPUS, context: DEFAULT_CONTEXT, query: DEFAULT_QUERY },
    visualType: "grid",
    run,
    pseudocode: [
        "input: corpus, a context u, and a query word w",
        "count every token and every bigram in the corpus",
        "N_u <- bigrams starting with u; T_u <- distinct successors of u",
        "for each successor s of u: P(s|u) <- count(u, s) / (N_u + T_u)",
        "escape <- T_u / (N_u + T_u)",
        "P1(w) <- unigram count of w / (N + V)",
        "P(w|u) <- count(u, w)/(N_u + T_u) if seen, otherwise escape · P1(w)",
        "done: report the distribution and P(w|u)",
    ],
    education: {
        intuition:
            "A context that keeps surprising you with new words should reserve more probability for words it has never shown; a context that repeats one word should not. Witten-Bell turns that into a count: every distinct successor is worth one reserved slot, so the denominator is the number of observations plus the number of types. Seen successors split the observations, and the reserved slots are handed to the lower-order model for anything unseen.",
        invariants: [
            "The probabilities of the successors plus the escape mass sum to one whenever N_u > 0.",
            "The escape mass T_u / (N_u + T_u) lies in [0, 1] and grows with the number of types.",
            "Every seen successor has positive probability, so no count is wasted.",
            "With T_u types each seen once, every successor gets the same probability.",
        ],
        correctness:
            "For a context, the conditional probabilities are counts divided by a common denominator plus a residual. Summing over the T_u successors gives (N_u)/(N_u + T_u), and adding the escape T_u/(N_u + T_u) gives exactly one, so the distribution is normalized. Unseen words receive the residual weighted by the already-normalized unigram model, which keeps the total at one and assigns positive mass to every word with a positive unigram count. Because a new type increases both the numerator of the escape and the denominator, the method is self-adjusting rather than tuned by a fixed discount.",
        complexityRationale:
            "Counting is one pass over the tokens and the bigrams, and scoring is one pass over the successors of the chosen context. The count tables hold at most one entry per type, so time is O(T + S) and space O(V + S).",
        uses: [
            "Smoothing n-gram language models before backoff or interpolation",
            "Speech-recognition and machine-translation language models",
            "Text prediction with small training corpora",
            "A baseline compared against Kneser-Ney and Katz backoff",
        ],
        references: [
            "I. H. Witten and T. C. Bell, The Zero-Frequency Problem: Estimating the Probabilities of Novel Events in Adaptive Text Compression, IEEE Transactions on Information Theory, 1991",
            "S. Chen and J. Goodman, An Empirical Study of Smoothing Techniques for Language Modeling, Computer Speech and Language, 1999",
            "C. Manning and H. Schutze, Foundations of Statistical Natural Language Processing, chapter 6",
        ],
        workedExample:
            "In the default corpus the context \"the\" is followed five times by four distinct words: cat twice and mat, rat, dog once each. The denominator is 5 + 4 = 9, so cat gets 2/9 and each other successor 1/9, while the escape mass is 4/9. Querying \"sat\", which never follows \"the\", backs off: its unigram probability is 2/22, so the smoothed conditional is 4/9 · 2/22 = 0.0404.",
    },
};

export default module;

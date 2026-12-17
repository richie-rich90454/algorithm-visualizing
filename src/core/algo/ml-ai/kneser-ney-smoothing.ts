/**
 * kneser-ney-smoothing.ts - Kneser-Ney Bigram Smoothing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A raw bigram model assigns zero probability to any word pair it never saw,
 * which is disastrous for language modeling. Kneser-Ney fixes this with two
 * ideas. First, it subtracts a fixed discount from every observed count and
 * gives the freed mass to unseen continuations. Second, the backoff
 * distribution is not the raw unigram count but the continuation count: how
 * many distinct contexts a word can follow. Words that appear in many
 * different contexts are therefore judged more likely in a new one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T + C * V) for T tokens, C contexts, and V vocabulary words
 *   Space: O(T + V) for the counts and the displayed distributions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per vocabulary word shows its probability under the context
 *     currently being smoothed.
 *   - The current context and the interpolation weight are reported in meta.
 *   - Frames step through the discounted mass, the backoff addition, and the
 *     final normalized distribution.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const START = "<s>";
const END = "</s>";

interface KneserInput {
    corpus?: string[];
    discount?: number;
}

function makeBars(
    vocabulary: string[],
    values: number[],
    active: number,
    kind: string,
): VisualEntity[] {
    return vocabulary.map((word, index) => {
        const value = values[index] ?? 0;
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${word}:${value.toFixed(3)}`,
            value,
            state: (index === active ? "comparing" : value > 0 ? "visited" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, word, value, kind },
        };
    });
}

/** The Kneser-Ney bigram smoothing generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KneserInput | null) ?? {};
    const corpus = Array.isArray(task.corpus)
        ? task.corpus.filter((word): word is string => typeof word === "string" && word.length > 0)
        : ["the", "cat", "sat", "on", "the", "mat", "the", "cat", "saw", "the", "dog"];
    const discount =
        typeof task.discount === "number" && task.discount > 0 && task.discount < 1
            ? task.discount
            : 0.75;

    const tokens = [START, ...corpus, END];
    const vocabulary = Array.from(new Set(tokens.slice(1))).sort();

    const bigrams = new Map<string, Map<string, number>>();
    const contextTotals = new Map<string, number>();
    const continuation = new Map<string, number>();
    const seenPairs = new Set<string>();

    for (let i = 1; i < tokens.length; i += 1) {
        const context = tokens[i - 1] ?? START;
        const word = tokens[i] ?? END;
        let row = bigrams.get(context);
        if (!row) {
            row = new Map<string, number>();
            bigrams.set(context, row);
        }
        row.set(word, (row.get(word) ?? 0) + 1);
        contextTotals.set(context, (contextTotals.get(context) ?? 0) + 1);
        const key = `${context}\u0000${word}`;
        if (!seenPairs.has(key)) {
            seenPairs.add(key);
            continuation.set(word, (continuation.get(word) ?? 0) + 1);
        }
    }

    const totalContinuation = seenPairs.size;
    const distinctWords = continuation.size;
    const lowerOrder = vocabulary.map((word) => {
        if (totalContinuation === 0) {
            return 1 / Math.max(1, vocabulary.length);
        }
        const lambda = (discount * distinctWords) / totalContinuation;
        return (
            Math.max((continuation.get(word) ?? 0) - discount, 0) / totalContinuation +
            lambda / Math.max(1, vocabulary.length)
        );
    });

    const contexts = Array.from(contextTotals.keys()).sort();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(
            vocabulary,
            vocabulary.map(() => 0),
            -1,
            "setup",
        ),
        edges: [],
        description: `Tokenized ${corpus.length} corpus words into ${tokens.length} tokens with start and end markers.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { tokens: tokens.slice(0, 12), vocabulary, discount },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, lowerOrder, -1, "lower-order"),
        edges: [],
        description: `Counted ${seenPairs.size} distinct bigrams across ${contexts.length} contexts; unigram continuation probabilities shown.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            vocabulary,
            discount,
            distinctBigrams: seenPairs.size,
            contexts: contexts.length,
            lowerOrder: lowerOrder.map((value) => Number(value.toFixed(6))),
        },
    };
    step += 1;

    for (const context of contexts) {
        const row = bigrams.get(context) ?? new Map<string, number>();
        const total = contextTotals.get(context) ?? 0;
        const distinct = row.size;
        const lambda = total > 0 ? (discount * distinct) / total : 0;
        const counts = vocabulary.map((word) => row.get(word) ?? 0);
        const discounted = counts.map(
            (count) => Math.max(count - discount, 0) / Math.max(1, total),
        );
        const interpolated = discounted.map(
            (value, index) => value + lambda * (lowerOrder[index] ?? 0),
        );
        const sum = interpolated.reduce((acc, value) => acc + value, 0);
        const normalized = interpolated.map((value) => (sum > 0 ? value / sum : 0));
        const active = counts.findIndex((count) => count > 0);

        yield {
            stepNumber: step,
            entities: makeBars(
                vocabulary,
                counts.map((count) => count / Math.max(1, total)),
                active,
                "counts",
            ),
            edges: [],
            description: `Context "${context}" occurs ${total} times and is followed by ${distinct} distinct words.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { context, total, distinct, discount, counts, vocabulary },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(
                vocabulary,
                counts.map((count) => count / Math.max(1, total)),
                active,
                "lambda",
            ),
            edges: [],
            description: `Interpolation weight lambda = ${discount} * ${distinct} / ${total} = ${lambda.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { context, total, distinct, lambda, discount },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(vocabulary, discounted, active, "discounted"),
            edges: [],
            description: `Discounted mass for "${context}": max(count - ${discount}, 0) divided by ${total}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                context,
                discounted: discounted.map((value) => Number(value.toFixed(6))),
                vocabulary,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(vocabulary, interpolated, active, "interpolated"),
            edges: [],
            description: `Added lambda times the lower-order probability to every word after "${context}".`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                context,
                lambda,
                probabilities: interpolated.map((value) => Number(value.toFixed(6))),
                vocabulary,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(vocabulary, normalized, active, "normalized"),
            edges: [],
            description: `Normalized distribution for "${context}" sums to ${normalized.reduce((acc, value) => acc + value, 0).toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                context,
                sum: normalized.reduce((acc, value) => acc + value, 0),
                probabilities: normalized.map((value) => Number(value.toFixed(6))),
                vocabulary,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, lowerOrder, -1, "done"),
        edges: [],
        description: `Finished smoothing ${contexts.length} context distributions over ${vocabulary.length} vocabulary words.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { contexts: contexts.length, vocabulary, discount },
    };
}

/** The Kneser-Ney bigram smoothing module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Absolute discounting assumes every observed count is a little too high: subtract a fixed amount and redistribute the total saved mass to unseen events. Kneser-Ney adds a key twist for the backoff distribution. A word's chance in a new context depends on how many different contexts it has followed before, not on how often it appeared overall, because a word that only ever follows one phrase should not get credit in another.",
        invariants: [
            "Every context distribution is nonnegative and sums to one after normalization.",
            "The interpolation weight for a context is the discount times its number of distinct continuations divided by its total count.",
            "The lower-order distribution uses continuation counts, so it sums to one over the vocabulary.",
        ],
        correctness:
            "For a context with total count c and d distinct continuations, the observed words keep max(count - D, 0)/c and the remaining mass is D*d/c. Multiplying that mass by a properly normalized lower-order distribution preserves the sum to one. The continuation counts sum to the number of distinct bigram types, so the unigram interpolation is itself normalized. Applying the recursion from bigrams to unigrams therefore yields a valid probability distribution for every context.",
        complexityRationale:
            "Building the counts scans the token stream once. Each context then evaluates one probability per vocabulary word, giving O(C * V) additional work. The counts use O(T) space and the displayed vocabulary is O(V).",
        uses: [
            "N-gram language models for speech recognition and machine translation",
            "Smoothing in text prediction where unseen bigrams are common",
            "A baseline that neural language models are often compared against",
        ],
        references: [
            "Kneser and Ney, Improved Backing-off for M-gram Language Modeling, ICASSP 1995",
            "Chen and Goodman, An Empirical Study of Smoothing Techniques for Language Modeling, 1999",
        ],
        workedExample:
            "On the corpus 'the cat sat on the mat the cat saw the dog', the context 'the' has total 4 and four distinct continuations. With discount 0.75 its lambda is 0.75. The word 'cat' keeps (2 - 0.75)/4 of the mass, while a word never seen after 'the' receives 0.75 times its continuation-based unigram probability.",
    },
    id: "kneser-ney-smoothing",
    name: "Kneser-Ney Smoothing",
    category: "ml-ai",
    complexity: { time: "O(T + C * V)", space: "O(T + V)" },
    defaultInput: {
        corpus: ["the", "cat", "sat", "on", "the", "mat", "the", "cat", "saw", "the", "dog"],
        discount: 0.75,
    },
    visualType: "array",
    run,
    pseudocode: [
        "tokenize the corpus and pad it with start and end markers",
        "count every bigram and the distinct contexts of each word",
        "for each context seen in the corpus",
        "set lambda = discount times distinct continuations over context total",
        "for each word: discounted = max(count - discount, 0) over context total",
        "add lambda times the lower-order continuation probability and normalize",
        "done: report the smoothed probabilities",
    ],
};

export default module;

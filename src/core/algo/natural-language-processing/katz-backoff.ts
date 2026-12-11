/**
 * katz-backoff.ts - Katz backoff n-gram smoothing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Katz backoff answers "what comes after this context?" by trusting bigram
 * counts when they exist and falling back to unigram probabilities when they
 * do not. Observed continuations lose a fixed discount from their counts, and
 * the discounted mass is redistributed to unseen words through a backoff
 * weight alpha, chosen so the whole distribution sums to one. This is the
 * classic smoothing step for n-gram language models.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T + V) for T tokens and V vocabulary size
 *   Space: O(V) for the counts and probability table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per vocabulary word shows its probability after the context.
 *   - Observed continuations are GREEN (sorted); backed-off words PINK.
 *   - The most likely next word is the PIVOT bar.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface KatzInput {
    corpus: string[];
    context: string;
    discount: number;
}

/** Tokenize one line into lowercase words. */
function tokenize(line: string): string[] {
    return line.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

/** Build one bar per vocabulary word. */
function makeBars(
    vocabulary: string[],
    probabilities: number[],
    states: Map<string, EntityState>,
    bigramAfterContext: Map<string, number>,
    unigram: Map<string, number>,
): VisualEntity[] {
    return vocabulary.map((word, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: word,
        value: probabilities[index] ?? 0,
        state: states.get(word) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            word,
            probability: probabilities[index] ?? 0,
            bigramCount: bigramAfterContext.get(word) ?? 0,
            unigramCount: unigram.get(word) ?? 0,
        },
    }));
}

/**
 * The Katz backoff generator.
 *
 * @param input `{ corpus, context, discount }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<KatzInput> | null) ?? {};
    const corpus = Array.isArray(task.corpus) && task.corpus.length > 0
        ? task.corpus
        : ["the cat sat", "the cat ran", "the dog sat", "a cat sat"];
    const context = task.context ?? "the";
    const discount = Math.max(0, task.discount ?? 0.3);

    const sentences = corpus.map(tokenize);
    const tokens = sentences.flat();
    const vocabulary = [...new Set(tokens)].sort();
    const N = tokens.length;

    const unigram = new Map<string, number>();
    for (const token of tokens) {
        unigram.set(token, (unigram.get(token) ?? 0) + 1);
    }
    const bigramAfterContext = new Map<string, number>();
    for (const sentence of sentences) {
        for (let i = 0; i + 1 < sentence.length; i += 1) {
            if (sentence[i] === context) {
                const next = sentence[i + 1]!;
                bigramAfterContext.set(next, (bigramAfterContext.get(next) ?? 0) + 1);
            }
        }
    }
    const contextTotal = [...bigramAfterContext.values()].reduce((sum, value) => sum + value, 0);
    const unigramProbability = (word: string): number => (N === 0 ? 0 : (unigram.get(word) ?? 0) / N);
    const probabilities = new Array<number>(vocabulary.length).fill(0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, probabilities, new Map(), bigramAfterContext, unigram),
        edges: [],
        description: `Corpus of ${N} tokens, vocabulary of ${vocabulary.length}; context "${context}".`,
        codeLineNumber: 0,
        layout: "array",
        meta: { context, vocabulary, discount, probabilities: probabilities.slice(), sum: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, vocabulary.map(unigramProbability), new Map(), bigramAfterContext, unigram),
        edges: [],
        description: `Unigram probabilities: ${vocabulary.map((word) => `${word}=${unigramProbability(word).toFixed(3)}`).join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { context, vocabulary, discount, unigram: vocabulary.map(unigramProbability), probabilities: probabilities.slice(), sum: 0 },
    };
    step += 1;

    const bigramStates = new Map<string, EntityState>();
    for (const word of bigramAfterContext.keys()) {
        bigramStates.set(word, "comparing");
    }
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, vocabulary.map(unigramProbability), bigramStates, bigramAfterContext, unigram),
        edges: [],
        description: `Bigrams after "${context}": ${[...bigramAfterContext].map(([word, count]) => `${word}=${count}`).join(", ") || "none"}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: {
            context,
            vocabulary,
            discount,
            bigramCounts: vocabulary.map((word) => bigramAfterContext.get(word) ?? 0),
            probabilities: probabilities.slice(),
            sum: 0,
        },
    };
    step += 1;

    const discounted = new Map<string, number>();
    for (const [word, count] of bigramAfterContext) {
        discounted.set(word, contextTotal === 0 ? 0 : Math.max(count - discount, 0) / contextTotal);
    }
    const discountedStates = new Map<string, EntityState>();
    for (const word of discounted.keys()) {
        discountedStates.set(word, "active");
    }
    const discountedVector = vocabulary.map((word) => discounted.get(word) ?? 0);
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, discountedVector, discountedStates, bigramAfterContext, unigram),
        edges: [],
        description: `Discounted bigrams: ${[...discounted].map(([word, value]) => `${word}=${value.toFixed(3)}`).join(", ") || "none"}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { context, vocabulary, discount, probabilities: discountedVector.slice(), sum: discountedVector.reduce((sum, value) => sum + value, 0) },
    };
    step += 1;

    const leftover = 1 - discountedVector.reduce((sum, value) => sum + value, 0);
    const leftoverStates = new Map<string, EntityState>();
    for (const word of discounted.keys()) {
        leftoverStates.set(word, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, discountedVector, leftoverStates, bigramAfterContext, unigram),
        edges: [],
        description: `Leftover mass to redistribute: ${leftover.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { context, vocabulary, discount, leftover, probabilities: discountedVector.slice(), sum: discountedVector.reduce((sum, value) => sum + value, 0) },
    };
    step += 1;

    let seenMass = 0;
    for (const word of bigramAfterContext.keys()) {
        seenMass += unigramProbability(word);
    }
    const alpha = 1 - seenMass > 0 ? leftover / (1 - seenMass) : 0;
    const final = vocabulary.map((word) =>
        bigramAfterContext.has(word) ? discounted.get(word) ?? 0 : alpha * unigramProbability(word),
    );
    const backoffStates = new Map<string, EntityState>();
    for (const word of vocabulary) {
        backoffStates.set(word, bigramAfterContext.has(word) ? "sorted" : "highlight");
    }
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, final, backoffStates, bigramAfterContext, unigram),
        edges: [],
        description: `Backoff weight alpha = ${alpha.toFixed(3)} applied to unseen words.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { context, vocabulary, discount, alpha, probabilities: final.slice(), sum: final.reduce((sum, value) => sum + value, 0) },
    };
    step += 1;

    const total = final.reduce((sum, value) => sum + value, 0);
    const normalizedStates = new Map<string, EntityState>();
    for (const word of vocabulary) {
        normalizedStates.set(word, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, final, normalizedStates, bigramAfterContext, unigram),
        edges: [],
        description: `Normalization check: probabilities sum to ${total.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { context, vocabulary, discount, alpha, probabilities: final.slice(), sum: total },
    };
    step += 1;

    let topIndex = 0;
    for (let i = 1; i < final.length; i += 1) {
        if ((final[i] ?? 0) > (final[topIndex] ?? 0)) {
            topIndex = i;
        }
    }
    const topStates = new Map<string, EntityState>();
    for (const word of vocabulary) {
        topStates.set(word, "highlight");
    }
    topStates.set(vocabulary[topIndex] ?? "", "pivot");
    yield {
        stepNumber: step,
        entities: makeBars(vocabulary, final, topStates, bigramAfterContext, unigram),
        edges: [],
        description: `Done: most likely next word after "${context}" is "${vocabulary[topIndex] ?? ""}" with probability ${(final[topIndex] ?? 0).toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            context,
            vocabulary,
            discount,
            alpha,
            probabilities: final.slice(),
            sum: total,
            topWord: vocabulary[topIndex] ?? "",
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    id: "katz-backoff",
    name: "Katz Backoff Smoothing",
    category: "natural-language-processing",
    complexity: { time: "O(T + V)", space: "O(V)" },
    defaultInput: {
        corpus: ["the cat sat", "the cat ran", "the dog sat", "a cat sat"],
        context: "the",
        discount: 0.3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "tokenize the corpus and collect the vocabulary",
        "count unigram occurrences of every word",
        "count bigram occurrences after the context word",
        "discount each observed bigram by subtracting d from its count",
        "sum the leftover probability mass",
        "compute the backoff weight alpha for unseen words",
        "assign observed words their discounted probability and unseen words alpha times unigram",
        "done: report the next-word distribution, which sums to one",
    ],
    education: {
        intuition:
            "A bigram model is confident when a pair was seen and helpless when it was not. Katz backoff keeps the confident part, shaves a little probability off every seen pair, and hands the shaved mass to the unseen words in proportion to how common they are overall. One weight alpha makes the books balance.",
        invariants: [
            "Observed continuations get exactly the discounted bigram estimate.",
            "Unseen continuations share the leftover mass in proportion to their unigram probability.",
            "When at least one word is unseen the final distribution sums to one.",
        ],
        correctness:
            "The discounted estimates sum to one minus the leftover mass. The unseen words currently hold unigram mass equal to one minus the unigram mass of seen words, so scaling them by alpha equal to leftover over that remainder restores total mass one. Every seen word keeps its discounted estimate and every unseen word receives alpha times its unigram probability, so the result is a valid probability distribution that agrees with the bigram evidence where available.",
        complexityRationale:
            "Tokenizing and counting touch each token once, and building the vocabulary and probability vectors touches each distinct word once, giving O(T + V) time. The count maps and probability array each hold O(V) entries.",
        uses: [
            "Smoothing n-gram language models for speech and text generation",
            "Spelling correction and predictive keyboards",
            "Teaching discounting and backoff in probabilistic models",
        ],
        references: [
            "Katz, Estimation of Probabilities from Sparse Data for the Language Model Component of a Speech Recognizer, IEEE Transactions on Acoustics, Speech, and Signal Processing, 1987",
            "Chen and Goodman, An Empirical Study of Smoothing Techniques for Language Modeling, Computer Speech and Language, 1999",
        ],
        workedExample:
            "After \"the\", cat was seen twice and dog once in four sentences, so with discount 0.3 their discounted probabilities are 0.567 and 0.233. The remaining 0.2 mass is spread over sat, ran, the, and a in proportion to their unigram frequencies, and the distribution sums to one.",
    },
};

export default module;

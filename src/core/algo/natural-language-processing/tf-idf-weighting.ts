/**
 * tf-idf-weighting.ts - Term Frequency times Inverse Document Frequency
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TF-IDF turns a bag of documents into a weighted document-term matrix. A term
 * that appears often in one document gets a high term frequency, but a term
 * that appears in many documents is down-weighted by its inverse document
 * frequency, because it carries little discriminating power. The product is a
 * score that ranks how characteristic a term is of a document.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T + D * V) for T tokens, D documents, and V vocabulary size
 *   Space: O(D * V) for the weight matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are documents, columns are vocabulary terms.
 *   - The cell being computed is YELLOW (comparing).
 *   - Nonzero weights are GREEN (sorted); zero weights stay IDLE.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TfIdfInput {
    documents: string[];
}

/** Tokenize one document into lowercase alphanumeric terms. */
function tokenize(document: string): string[] {
    return document.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

/** Build a grid of cells from a value matrix. */
function makeCells(
    rows: number,
    cols: number,
    vocabulary: string[],
    values: number[][],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = values[r]?.[c] ?? 0;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${vocabulary[c] ?? ""} ${value.toFixed(2)}`,
                value,
                state: states.get(`${r}-${c}`) ?? (value > 0 ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    return entities;
}

/**
 * The TF-IDF generator.
 *
 * @param input `{ documents }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<TfIdfInput> | null) ?? {};
    const documents = Array.isArray(task.documents) && task.documents.length > 0
        ? task.documents
        : ["the cat sat", "the dog sat", "the cat ran"];

    const tokenized = documents.map(tokenize);
    const vocabulary = [...new Set(tokenized.flat())].sort();
    const V = vocabulary.length;
    const D = documents.length;
    const index = new Map(vocabulary.map((term, position) => [term, position]));

    const df = new Array<number>(V).fill(0);
    const idf = new Array<number>(V).fill(0);
    const weights: number[][] = Array.from({ length: D }, () => new Array<number>(V).fill(0));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(D, V, vocabulary, weights, new Map()),
        edges: [],
        description: `Weight ${D} document(s) over a ${V}-term vocabulary.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: D, cols: V, vocabulary, weightMatrix: weights.map((row) => row.slice()) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(D, V, vocabulary, weights, new Map()),
        edges: [],
        description: `Vocabulary (${V}): ${vocabulary.join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: D, cols: V, vocabulary, weightMatrix: weights.map((row) => row.slice()) },
    };
    step += 1;

    for (const terms of tokenized) {
        for (const term of new Set(terms)) {
            const position = index.get(term) ?? 0;
            df[position] = (df[position] ?? 0) + 1;
        }
    }
    const dfGrid = Array.from({ length: D }, () => df.map((count) => count));
    yield {
        stepNumber: step,
        entities: makeCells(D, V, vocabulary, dfGrid, new Map()),
        edges: [],
        description: `Document frequency counted: ${vocabulary.map((term, c) => `${term}=${df[c]}`).join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: D, cols: V, vocabulary, documentFrequency: df.slice(), weightMatrix: weights.map((row) => row.slice()) },
    };
    step += 1;

    for (let c = 0; c < V; c += 1) {
        idf[c] = Math.log((1 + D) / (1 + (df[c] ?? 0))) + 1;
    }
    const idfGrid = Array.from({ length: D }, () => idf.slice());
    yield {
        stepNumber: step,
        entities: makeCells(D, V, vocabulary, idfGrid, new Map()),
        edges: [],
        description: `Inverse document frequency: ${vocabulary.map((term, c) => `${term}=${(idf[c] ?? 0).toFixed(3)}`).join(", ")}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { rows: D, cols: V, vocabulary, idf: idf.slice(), weightMatrix: weights.map((row) => row.slice()) },
    };
    step += 1;

    for (let d = 0; d < D; d += 1) {
        const terms = tokenized[d] ?? [];
        const counts = new Map<string, number>();
        for (const term of terms) {
            counts.set(term, (counts.get(term) ?? 0) + 1);
        }
        const tf = new Array<number>(V).fill(0);
        for (let c = 0; c < V; c += 1) {
            tf[c] = terms.length === 0 ? 0 : (counts.get(vocabulary[c] ?? "") ?? 0) / terms.length;
        }
        const tfGrid = Array.from({ length: D }, (_unused, r) => (r === d ? tf : weights[r] ?? new Array<number>(V).fill(0)));
        const tfStates = new Map<string, EntityState>();
        for (let c = 0; c < V; c += 1) {
            tfStates.set(`${d}-${c}`, "comparing");
        }
        yield {
            stepNumber: step,
            entities: makeCells(D, V, vocabulary, tfGrid, tfStates),
            edges: [],
            description: `Document ${d}: term frequencies over ${terms.length} token(s).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: D, cols: V, vocabulary, document: d, termFrequency: tf.slice(), weightMatrix: weights.map((row) => row.slice()) },
        };
        step += 1;

        for (let c = 0; c < V; c += 1) {
            weights[d]![c] = (tf[c] ?? 0) * (idf[c] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeCells(D, V, vocabulary, weights, new Map()),
            edges: [],
            description: `Document ${d}: weight = tf times idf for every term.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { rows: D, cols: V, vocabulary, document: d, weightMatrix: weights.map((row) => row.slice()) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(D, V, vocabulary, weights, new Map()),
        edges: [],
        description: `Done: ${D} by ${V} TF-IDF weight matrix.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: D, cols: V, vocabulary, idf: idf.slice(), weightMatrix: weights.map((row) => row.slice()), done: true },
    };
}

const module: AlgorithmModule = {
    id: "tf-idf-weighting",
    name: "TF-IDF Weighting",
    category: "natural-language-processing",
    complexity: { time: "O(T + D * V)", space: "O(D * V)" },
    defaultInput: { documents: ["the cat sat", "the dog sat", "the cat ran"] },
    visualType: "grid",
    run,
    pseudocode: [
        "tokenize every document into lowercase terms",
        "build the sorted vocabulary of distinct terms",
        "count in how many documents each term appears",
        "compute idf = log((1 + N) / (1 + df)) + 1",
        "compute tf = term count / document length",
        "weight = tf times idf for every document and term",
        "done: emit the document-term weight matrix",
    ],
    education: {
        intuition:
            "A word that repeats inside one document describes that document, but a word that appears in every document describes nothing in particular. TF-IDF multiplies the local frequency by a global rarity factor, so the highest scores go to terms that are both frequent here and rare elsewhere.",
        invariants: [
            "Every weight is nonnegative because tf, df, and idf are nonnegative.",
            "A term absent from a document has weight zero in that document.",
            "idf is strictly decreasing in document frequency.",
        ],
        correctness:
            "For each cell the algorithm independently computes tf from the document's own token counts and idf from the number of documents containing the term, then multiplies them. Because both factors are computed from exact counts and combined per cell, the resulting matrix equals the definition of the TF-IDF score for every document-term pair.",
        complexityRationale:
            "Tokenizing touches every token once, counting document frequency visits each distinct term per document, and filling the matrix visits D times V cells, so the total is O(T + D * V). The matrix itself needs O(D * V) space.",
        uses: [
            "Ranking search results and building inverted indexes",
            "Feature extraction for text classifiers",
            "Keyword and topic salience scoring in documents",
        ],
        references: [
            "Salton and Buckley, Term-Weighting Approaches in Automatic Text Retrieval, Information Processing and Management, 1988",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, Cambridge University Press, 2008",
        ],
        workedExample:
            "With documents \"the cat sat\" and \"the dog sat\", the term \"the\" appears in both documents so its idf is low, while \"cat\" appears in one so its idf is high. Inside the first document both have the same tf, so \"cat\" ends up weighted more strongly than \"the\".",
    },
};

export default module;

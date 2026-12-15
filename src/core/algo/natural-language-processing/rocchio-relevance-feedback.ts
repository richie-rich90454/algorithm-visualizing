/**
 * rocchio-relevance-feedback.ts - Rocchio Query Expansion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * After a first search the user marks some results relevant and others not.
 * Rocchio folds that feedback back into the query vector:
 *
 *   q' = alpha * q + beta * centroid(relevant) - gamma * centroid(non-relevant)
 *
 * The first term keeps the original intent, the second pulls the query toward
 * the language of documents the user liked, and the third pushes it away from
 * documents the user rejected. Documents are then re-ranked by cosine
 * similarity to the expanded query. With beta and gamma set to zero the query
 * is unchanged, up to the scale factor alpha.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T + D * V) for T tokens, D documents, and V vocabulary terms
 *   Space: O(D * V) for the document-term matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns are vocabulary terms, rows are the query, the two centroids, and
 *     the expanded query.
 *   - The row and term being updated are YELLOW (comparing).
 *   - Finished rows are GREEN (sorted); untouched rows stay GRAY.
 *   - The final frame reports the ranking before and after expansion.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    documents: string[];
    query: string;
    relevant: number[];
    nonRelevant: number[];
    alpha: number;
    beta: number;
    gamma: number;
}

const DEFAULT_TASK: Task = {
    documents: [
        "vector space model retrieval",
        "vector ranking with cosine similarity",
        "graph coloring register allocation",
        "retrieval model for text ranking",
        "protein folding lattice",
    ],
    query: "vector retrieval",
    relevant: [0, 3],
    nonRelevant: [2],
    alpha: 1,
    beta: 0.75,
    gamma: 0.25,
};

function tokenize(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const documents =
        Array.isArray(task.documents) && task.documents.length > 0
            ? task.documents.map((document) => String(document)).slice(0, 8)
            : [...DEFAULT_TASK.documents];
    const judged = (values: unknown, size: number): number[] =>
        Array.isArray(values)
            ? [...new Set(values.map((value) => Math.floor(Number(value))).filter((value) => value >= 0 && value < size))].sort(
                  (a, b) => a - b,
              )
            : [];
    const relevant = judged(task.relevant, documents.length);
    const relevantSet = new Set(relevant.length > 0 ? relevant : DEFAULT_TASK.relevant.filter((i) => i < documents.length));
    const nonRelevant = judged(task.nonRelevant, documents.length).filter((index) => !relevantSet.has(index));
    return {
        documents,
        query: typeof task.query === "string" && task.query.length > 0 ? task.query : DEFAULT_TASK.query,
        relevant: [...relevantSet].sort((a, b) => a - b),
        nonRelevant: nonRelevant.length > 0 ? nonRelevant : DEFAULT_TASK.nonRelevant.filter((i) => i < documents.length && !relevantSet.has(i)),
        alpha: Number.isFinite(task.alpha) ? Number(task.alpha) : DEFAULT_TASK.alpha,
        beta: Number.isFinite(task.beta) ? Number(task.beta) : DEFAULT_TASK.beta,
        gamma: Number.isFinite(task.gamma) ? Number(task.gamma) : DEFAULT_TASK.gamma,
    };
}

function cosine(a: number[], b: number[]): number {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let index = 0; index < a.length; index += 1) {
        const x = a[index] ?? 0;
        const y = b[index] ?? 0;
        dot += x * y;
        normA += x * x;
        normB += y * y;
    }
    return normA === 0 || normB === 0 ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function rank(documents: number[][], query: number[]): number[] {
    return documents
        .map((vector, index) => ({ index, score: cosine(vector, query) }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map((entry) => entry.index);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { documents, query, relevant, nonRelevant, alpha, beta, gamma } = normalize(input);
    const tokenized = documents.map(tokenize);
    const queryTokens = tokenize(query);
    const vocabulary = [...new Set([...tokenized.flat(), ...queryTokens])].sort();
    const position = new Map(vocabulary.map((term, index) => [term, index]));
    const width = vocabulary.length;

    const vectorize = (tokens: string[]): number[] => {
        const vector = new Array<number>(width).fill(0);
        for (const token of tokens) {
            const index = position.get(token);
            if (index !== undefined) vector[index] = (vector[index] ?? 0) + 1;
        }
        return vector;
    };

    const docVectors = tokenized.map(vectorize);
    const queryVector = vectorize(queryTokens);
    const relevantCentroid = new Array<number>(width).fill(0);
    const nonRelevantCentroid = new Array<number>(width).fill(0);
    const expanded = new Array<number>(width).fill(0);
    const before = rank(docVectors, queryVector);
    let step = 0;

    const rows = [queryVector, relevantCentroid, nonRelevantCentroid, expanded];

    const frame = (
        description: string,
        line: number,
        activeRow: number,
        activeTerm: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const names = ["query", "relevant", "non-relevant", "expanded"];
        for (let row = 0; row < rows.length; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const value = rows[row]?.[col] ?? 0;
                let state: EntityState = "idle";
                if (row === activeRow && col === activeTerm) state = "comparing";
                else if (row < activeRow || (row === activeRow && col < activeTerm)) state = "sorted";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: `${vocabulary[col] ?? ""}:${value.toFixed(2)}`,
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, rowName: names[row] ?? "", term: vocabulary[col] ?? "" },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: rows.length,
                cols: width,
                vocabulary: [...vocabulary],
                query: queryVector.map((value) => Number(value.toFixed(6))),
                relevantCentroid: relevantCentroid.map((value) => Number(value.toFixed(6))),
                nonRelevantCentroid: nonRelevantCentroid.map((value) => Number(value.toFixed(6))),
                expanded: expanded.map((value) => Number(value.toFixed(6))),
                rankingBefore: [...before],
                ...extra,
            },
        };
    };

    yield frame(`Tokenize ${documents.length} document(s) and the query "${query}".`, 0, -1, -1, {
        queryTerms: queryTokens,
    });
    yield frame(`Vocabulary has ${width} term(s): ${vocabulary.join(", ")}.`, 1, -1, -1);
    for (let index = 0; index < relevant.length; index += 1) {
        const documentIndex = relevant[index] as number;
        const vector = docVectors[documentIndex] as number[];
        for (let term = 0; term < width; term += 1) {
            relevantCentroid[term] = (relevantCentroid[term] ?? 0) + (vector[term] ?? 0);
        }
        yield frame(`Add relevant document ${documentIndex} to its centroid.`, 2, 1, -1, { documentIndex });
    }
    for (let term = 0; term < width; term += 1) {
        relevantCentroid[term] = (relevantCentroid[term] ?? 0) / Math.max(1, relevant.length);
    }
    yield frame("Divide the relevant centroid by the number of relevant documents.", 2, 1, -1);
    for (let index = 0; index < nonRelevant.length; index += 1) {
        const documentIndex = nonRelevant[index] as number;
        const vector = docVectors[documentIndex] as number[];
        for (let term = 0; term < width; term += 1) {
            nonRelevantCentroid[term] = (nonRelevantCentroid[term] ?? 0) + (vector[term] ?? 0);
        }
        yield frame(`Add non-relevant document ${documentIndex} to its centroid.`, 3, 2, -1, { documentIndex });
    }
    for (let term = 0; term < width; term += 1) {
        nonRelevantCentroid[term] = (nonRelevantCentroid[term] ?? 0) / Math.max(1, nonRelevant.length);
    }
    yield frame("Divide the non-relevant centroid by the number of judged documents.", 3, 2, -1);

    for (let term = 0; term < width; term += 1) {
        expanded[term] = alpha * (queryVector[term] ?? 0);
        yield frame(`Scale the query term ${vocabulary[term]} by alpha = ${alpha}.`, 4, 3, term, { term });
    }
    for (let term = 0; term < width; term += 1) {
        expanded[term] = (expanded[term] ?? 0) + beta * (relevantCentroid[term] ?? 0);
        yield frame(`Add beta = ${beta} times the relevant centroid for ${vocabulary[term]}.`, 5, 3, term, { term });
    }
    for (let term = 0; term < width; term += 1) {
        expanded[term] = (expanded[term] ?? 0) - gamma * (nonRelevantCentroid[term] ?? 0);
        yield frame(`Subtract gamma = ${gamma} times the non-relevant centroid for ${vocabulary[term]}.`, 6, 3, term, {
            term,
        });
    }

    const after = rank(docVectors, expanded);
    yield frame(`Rank the documents by cosine similarity to the expanded query: [${after.join(", ")}].`, 7, -1, -1, {
        rankingAfter: after,
    });
    yield frame(`Return the expanded query and the new ranking.`, 8, -1, -1, {
        rankingAfter: after,
        alpha,
        beta,
        gamma,
    });
}

const module: AlgorithmModule = {
    id: "rocchio-relevance-feedback",
    name: "Rocchio Relevance Feedback",
    category: "natural-language-processing",
    complexity: { time: "O(T + D * V)", space: "O(D * V)" },
    defaultInput: DEFAULT_TASK,
    visualType: "grid",
    run,
    pseudocode: [
        "tokenize the documents, the query, and the relevance judgments",
        "build the vocabulary and each document's term vector",
        "average the vectors of the relevant documents",
        "average the vectors of the non-relevant documents",
        "scale the query vector by alpha",
        "add beta times the relevant centroid",
        "subtract gamma times the non-relevant centroid",
        "rank the documents by similarity to the new query",
        "return the expanded query and the ranking",
    ],
    education: {
        intuition:
            "Rocchio treats a query as a point in the same space as the documents. If the documents the user liked sit in one direction, moving the query toward their centroid should retrieve more of the same; if the rejected documents sit in another, moving away avoids repeating the mistake. The three weights let a searcher decide how much to trust the original wording versus the feedback.",
        invariants: [
            "With beta = gamma = 0 the expanded query is alpha times the original, so the ranking is unchanged for alpha > 0.",
            "Each centroid is the arithmetic mean of the vectors it summarizes.",
            "Cosine similarity ignores magnitude, so scaling the query does not change the ranking.",
        ],
        correctness:
            "The update is a linear combination of three vectors, so each coordinate of the expanded query equals alpha times the query coordinate plus beta times the relevant mean minus gamma times the non-relevant mean. Because cosine similarity is invariant to positive scaling, the alpha term only matters relative to the feedback terms. Ranking by the recomputed similarity is therefore exactly the ranking of the documents against the intended expanded query.",
        complexityRationale:
            "Tokenizing and counting costs one pass over the text. Forming the centroids touches each judged document once, and the three updates touch each vocabulary term a constant number of times. Ranking scores every document against the query, which is D dot products of length V, giving O(T + D * V) time and O(D * V) space for the matrix.",
        uses: [
            "Interactive search engines that refine a query from click feedback",
            "Document classification with centroid-based prototypes",
            "Bootstrapping a query from a handful of labeled examples",
        ],
        references: [
            "Rocchio, J. J., 'Relevance Feedback in Information Retrieval', in The SMART Retrieval System, 1971",
            "Manning, C. D., Raghavan, P., and Schutze, H., Introduction to Information Retrieval, Cambridge University Press, 2008",
            "Salton, G. and Buckley, C., 'Improving Retrieval Performance by Relevance Feedback', Journal of the American Society for Information Science, 1990",
        ],
        workedExample:
            "With query vector (1, 1, 0), a relevant centroid (1, 0, 2), a non-relevant centroid (0, 2, 0), and weights alpha = 1, beta = 0.75, gamma = 0.25, the expanded query is (1 + 0.75, 1 - 0.5, 1.5) = (1.75, 0.5, 1.5). The third term, absent from the original query, now comes from the documents the user liked.",
    },
};

export default module;

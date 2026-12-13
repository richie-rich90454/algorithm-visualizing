/**
 * colbert.ts - ColBERT Late-Interaction Retrieval Scoring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ColBERT-style retriever embeds the query and the document token by token
 * and keeps every token vector. Relevance is scored with late interaction:
 * each query token takes its maximum cosine similarity over all document
 * tokens (MaxSim), and those maxima are summed. Token-level matching is
 * therefore preserved instead of being squeezed into one pooled vector.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(q * d * e) for q query tokens, d document tokens, embedding size e
 *   Space: O(q * d) for the similarity matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One matrix cell per query-document token pair holds its cosine score.
 *   - The row being scored is highlighted; the MaxSim cell is marked.
 *   - Meta records the running relevance score and the chosen token pair.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TokenEmbedding {
    token?: string;
    vector?: number[];
}

/** Unit-normalize a vector; a zero vector stays zero. */
function normalize(vector: number[]): number[] {
    let norm = 0;
    for (const value of vector) {
        norm += value * value;
    }
    norm = Math.sqrt(norm);
    return norm > 0 ? vector.map((value) => value / norm) : vector.map(() => 0);
}

/** Dot product of two equal-length vectors. */
function dot(left: number[], right: number[]): number {
    let total = 0;
    const length = Math.min(left.length, right.length);
    for (let i = 0; i < length; i += 1) {
        total += (left[i] ?? 0) * (right[i] ?? 0);
    }
    return total;
}

/** Build the similarity matrix cells. */
function makeCells(
    queryTokens: string[],
    documentTokens: string[],
    scores: Array<Array<number | null>>,
    activeRow: number,
    bestColumn: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < queryTokens.length; row += 1) {
        for (let col = 0; col < documentTokens.length; col += 1) {
            const score = scores[row]?.[col] ?? null;
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === activeRow && col === bestColumn) {
                state = "highlight";
            } else if (row === activeRow) {
                state = "comparing";
            } else if (score !== null) {
                state = "visited";
            }
            entities.push({
                id: `sim-${row}-${col}`,
                type: "cell",
                label: score === null ? "-" : score.toFixed(3),
                value: score ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    query: queryTokens[row] ?? "",
                    document: documentTokens[col] ?? "",
                },
            });
        }
    }
    return entities;
}

/** The ColBERT scoring generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { query?: TokenEmbedding[]; document?: TokenEmbedding[] } | null) ?? {};
    const rawQuery = Array.isArray(task.query) && task.query.length > 0
        ? task.query
        : [
              { token: "what", vector: [1, 0.2] },
              { token: "is", vector: [0.3, 1] },
              { token: "ai", vector: [0.8, 0.6] },
          ];
    const rawDocument = Array.isArray(task.document) && task.document.length > 0
        ? task.document
        : [
              { token: "what", vector: [0.9, 0.1] },
              { token: "is", vector: [0.2, 0.9] },
              { token: "artificial", vector: [0.7, 0.7] },
              { token: "intelligence", vector: [0.6, 0.8] },
          ];
    const queryTokens = rawQuery.map((item, index) => item.token ?? `q${index}`);
    const documentTokens = rawDocument.map((item, index) => item.token ?? `d${index}`);
    const queryVectors = rawQuery.map((item) => normalize(Array.isArray(item.vector) ? item.vector.map(Number) : []));
    const documentVectors = rawDocument.map((item) =>
        normalize(Array.isArray(item.vector) ? item.vector.map(Number) : []),
    );
    const rows = queryVectors.length;
    const cols = documentVectors.length;
    const scores: Array<Array<number | null>> = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => null),
    );
    let relevance = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(queryTokens, documentTokens, scores, -1, -1, false),
        edges: [],
        description: `Normalize ${rows} query token vectors and ${cols} document token vectors to unit length.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { rows, cols, relevance: 0, queryTokens: [...queryTokens], documentTokens: [...documentTokens] },
    };
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        const queryVector = queryVectors[row] ?? [];
        for (let col = 0; col < cols; col += 1) {
            scores[row]![col] = dot(queryVector, documentVectors[col] ?? []);
        }
        yield {
            stepNumber: step,
            entities: makeCells(queryTokens, documentTokens, scores, row, -1, false),
            edges: [],
            description: `Query token "${queryTokens[row] ?? ""}": cosine similarity against every document token.`,
            codeLineNumber: 1,
            layout: "matrix",
            meta: { rows, cols, relevance, activeRow: row },
        };
        step += 1;

        let bestColumn = 0;
        let bestScore = Number.NEGATIVE_INFINITY;
        for (let col = 0; col < cols; col += 1) {
            const score = scores[row]?.[col] ?? 0;
            if (score > bestScore) {
                bestScore = score;
                bestColumn = col;
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(queryTokens, documentTokens, scores, row, bestColumn, false),
            edges: [],
            description: `MaxSim for "${queryTokens[row] ?? ""}" is ${bestScore.toFixed(4)} at document token "${documentTokens[bestColumn] ?? ""}".`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: { rows, cols, relevance, activeRow: row, bestColumn, maxSim: bestScore },
        };
        step += 1;

        relevance += bestScore;
        yield {
            stepNumber: step,
            entities: makeCells(queryTokens, documentTokens, scores, row, bestColumn, false),
            edges: [],
            description: `Add ${bestScore.toFixed(4)} to the relevance score, now ${relevance.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { rows, cols, relevance, activeRow: row, maxSim: bestScore },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(queryTokens, documentTokens, scores, -1, -1, false),
        edges: [],
        description: `Late-interaction score after all query tokens: ${relevance.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "matrix",
        meta: { rows, cols, relevance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(queryTokens, documentTokens, scores, -1, -1, true),
        edges: [],
        description: `Done: the query-document relevance is ${relevance.toFixed(4)} from the summed MaxSim scores.`,
        codeLineNumber: 5,
        layout: "matrix",
        meta: { rows, cols, relevance, done: true },
    };
}

/** The ColBERT module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of compressing a whole document into one vector, keep a vector for every token. A query token then finds its best match anywhere in the document, and the query score is the sum of those best matches. This late interaction lets an exact term match dominate even when the surrounding text is long.",
        invariants: [
            "Every token embedding has unit length before scoring, unless it was the zero vector.",
            "Each similarity lies between minus one and one because both vectors are unit length.",
            "The MaxSim of a query token is at least as large as every similarity in its row.",
        ],
        correctness:
            "Cosine similarity equals the dot product of unit vectors, so each matrix entry is computed exactly. For each query row the scan keeps a column attaining the row maximum, and the running relevance is the sum of those maxima. After the last row the reported score therefore equals the definition of late-interaction relevance, the sum over query tokens of the maximum document similarity.",
        complexityRationale:
            "Each of the q times d token pairs costs one dot product of length e, so scoring is O(q * d * e). The similarity matrix holds q times d entries, and the token vectors add O((q + d) * e) space.",
        uses: [
            "Passage and document ranking in search engines",
            "Question answering over retrieved evidence",
            "Multimodal retrieval where tokens come from text and image patches",
        ],
        references: [
            "Khattab and Zaharia, ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT, SIGIR 2020",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, for vector-space scoring",
        ],
        workedExample:
            "With three query tokens and four document tokens, the token \"is\" has its largest cosine similarity against the document token \"is\", while \"ai\" matches \"intelligence\" best. Summing the three row maxima gives the document relevance, and a document whose best matches are weaker in every row scores lower.",
    },
    id: "colbert",
    name: "ColBERT Late Interaction",
    category: "ml-ai",
    complexity: { time: "O(q * d * e)", space: "O(q * d)" },
    defaultInput: {
        query: [
            { token: "what", vector: [1, 0.2] },
            { token: "is", vector: [0.3, 1] },
            { token: "ai", vector: [0.8, 0.6] },
        ],
        document: [
            { token: "what", vector: [0.9, 0.1] },
            { token: "is", vector: [0.2, 0.9] },
            { token: "artificial", vector: [0.7, 0.7] },
            { token: "intelligence", vector: [0.6, 0.8] },
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "normalize every query and document token embedding to unit length",
        "for each query token, compute cosine similarity with every document token",
        "take the maximum similarity over document tokens (MaxSim)",
        "add the maximum to the running relevance score",
        "after all query tokens, report the late-interaction score",
        "done: report the score matrix and the final relevance",
    ],
};

export default module;

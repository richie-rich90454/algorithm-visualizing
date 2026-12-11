/**
 * bm25-ranking.ts - Rank documents with BM25.
 *
 * BM25 scores a document for a query by summing, over the query terms, an
 * inverse document frequency weight times a saturated term-frequency factor.
 * The factor grows with the term frequency but levels off (k1) and is scaled
 * down for documents longer than average (b), so repeated words help less and
 * long documents do not win by sheer size.
 *
 *   Time:  O(T · N · L) for T terms, N documents, L average length
 *   Space: O(N · L) for the tokenized corpus
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const K1 = 1.5;
const B = 0.75;

function tokenize(text: string): string[] {
    return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function cell(index: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `doc-${index}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { documents?: string[]; query?: string } | null) ?? {};
    const documents = Array.isArray(task.documents) && task.documents.length > 0
        ? task.documents.map((doc) => String(doc))
        : [
            "the quick brown fox jumps over the lazy dog",
            "the quick fox",
            "a lazy dog sleeps",
            "quick brown foxes",
        ];
    const query = typeof task.query === "string" && task.query.trim().length > 0 ? task.query : "quick fox";

    const corpus = documents.map(tokenize);
    const lengths = corpus.map((tokens) => tokens.length);
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const avgdl = documents.length > 0 ? total / documents.length : 0;
    const terms = [...new Set(tokenize(query))];
    const df = new Map<string, number>();
    const idf = new Map<string, number>();
    const scores = documents.map(() => 0);

    let step = 0;
    let active = -1;
    let activeTerm = "";

    const ranking = (): number[] =>
        documents.map((_, index) => index).sort((x, y) => (scores[y] ?? 0) - (scores[x] ?? 0) || x - y);

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const order = ranking();
        const entities = documents.map((_, index) =>
            cell(
                index,
                `d${index}: ${(scores[index] ?? 0).toFixed(2)}`,
                index === active ? "active" : order.indexOf(index) <= 0 && (scores[index] ?? 0) > 0 ? "sorted" : "idle",
            ),
        );
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                scores: scores.map((score) => Number(score.toFixed(6))),
                ranking: order,
                lengths: [...lengths],
                avgdl: Number(avgdl.toFixed(6)),
                term: activeTerm,
                ...meta,
            },
        };
    };

    yield frame(`Score ${documents.length} document(s) for query "${query}" with k1 = ${K1} and b = ${B}.`, 0, {
        query,
        k1: K1,
        b: B,
    });
    step += 1;

    yield frame(`Unique query terms: ${terms.join(", ") || "(none)"}.`, 1, { terms: [...terms] });
    step += 1;

    for (let index = 0; index < documents.length; index += 1) {
        active = index;
        yield frame(`Document ${index} has ${lengths[index]} token(s).`, 2, { doc: index });
        step += 1;
    }
    active = -1;

    for (const term of terms) {
        activeTerm = term;
        const frequency = corpus.filter((tokens) => tokens.includes(term)).length;
        df.set(term, frequency);
        yield frame(`Term "${term}" appears in ${frequency} of ${documents.length} document(s).`, 3, {
            docFrequency: frequency,
        });
        step += 1;

        const weight = Math.log(1 + (documents.length - frequency + 0.5) / (frequency + 0.5));
        idf.set(term, weight);
        yield frame(`IDF("${term}") = ln(1 + (N - df + 0.5) / (df + 0.5)) = ${weight.toFixed(4)}.`, 4, {
            idf: Number(weight.toFixed(6)),
        });
        step += 1;

        for (let index = 0; index < documents.length; index += 1) {
            active = index;
            const tokens = corpus[index] ?? [];
            const tf = tokens.filter((token) => token === term).length;
            const length = lengths[index] ?? 0;
            const norm = 1 - B + B * (avgdl === 0 ? 0 : length / avgdl);
            yield frame(`Document ${index}: tf("${term}") = ${tf}, length norm = ${norm.toFixed(4)}.`, 5, {
                doc: index,
                tf,
                norm: Number(norm.toFixed(6)),
            });
            step += 1;

            const denominator = tf + K1 * norm;
            const contribution = tf === 0 || denominator === 0 ? 0 : weight * ((tf * (K1 + 1)) / denominator);
            scores[index] = (scores[index] ?? 0) + contribution;
            yield frame(
                `Add ${contribution.toFixed(4)} to d${index}; running score ${(scores[index] ?? 0).toFixed(4)}.`,
                6,
                { doc: index, contribution: Number(contribution.toFixed(6)) },
            );
            step += 1;
        }
        active = -1;
    }

    active = -1;
    const order = ranking();
    yield frame(`Done: rank ${order.map((index) => `d${index}`).join(" > ")}.`, 7, {
        ranking: order,
        best: order[0] ?? -1,
    });
}

const module: AlgorithmModule = {
    id: "bm25-ranking",
    name: "BM25 Ranking",
    category: "string",
    complexity: { time: "O(T · N · L)", space: "O(N · L)" },
    defaultInput: {
        documents: [
            "the quick brown fox jumps over the lazy dog",
            "the quick fox",
            "a lazy dog sleeps",
            "quick brown foxes",
        ],
        query: "quick fox",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the documents, the query, k1 = 1.5, and b = 0.75",
        "tokenize the query into unique terms",
        "tokenize each document and record its length",
        "for each query term, count the documents that contain it",
        "compute the inverse document frequency of the term",
        "for each document, count the term frequency and length-normalize it",
        "add the BM25 contribution of the term to the document score",
        "done: rank the documents by total score",
    ],
    education: {
        intuition:
            "BM25 asks two questions about each query term and document: how rare is the term, and how often does this document use it? A rare term counts more, and repeated uses count more but with diminishing returns. Dividing by a length factor keeps long documents from winning just because they contain more words.",
        invariants: [
            "Every document score is a sum of non-negative per-term contributions.",
            "The term-frequency factor is increasing in tf but bounded by idf · (k1 + 1).",
            "Documents longer than average receive a smaller contribution for the same tf.",
        ],
        correctness:
            "For each term the module computes df over the corpus, derives the standard idf weight, and accumulates the BM25 term factor for every document. Summing over the query terms gives exactly the BM25 score defined by the formula, so sorting by that sum yields the BM25 ranking.",
        complexityRationale:
            "Tokenizing costs O(N·L). For each of T terms we scan the corpus to count df and then visit each document once, so the total is O(T·N·L) in the worst case. The tokenized corpus and score array use O(N·L) space.",
        uses: [
            "Search engines and full-text retrieval",
            "Ranking answers or passages for a question",
            "Baseline scoring in information-retrieval evaluation",
        ],
        references: [
            "Robertson and Zaragoza, The Probabilistic Relevance Framework: BM25 and Beyond, 2009",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, 2008",
        ],
        workedExample:
            "With four documents and query quick fox, the term quick appears in three documents so its idf is small, while fox appears in two so its idf is larger. The short document the quick fox gets a strong length normalization and ends up on top despite tying on raw term frequency.",
    },
};

export default module;

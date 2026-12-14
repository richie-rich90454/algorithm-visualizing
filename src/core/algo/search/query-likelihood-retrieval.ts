/**
 * query-likelihood-retrieval.ts – Query Likelihood Retrieval
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The language-model approach to information retrieval treats each document
 * as its own unigram word distribution. A query is then ranked by how likely
 * it is under each document: score(d) = Σ_t c(t,q) · log P(t | d). Raw
 * maximum-likelihood estimates assign zero probability to terms a document
 * never uses, so Dirichlet smoothing mixes in the collection distribution,
 * P(t | d) = (c(t,d) + μ · P_C(t)) / (|d| + μ). A larger μ trusts the
 * collection more; μ = 0 reduces to the raw document frequencies. The
 * collection model P_C gets one pseudo-count per distinct term so a query
 * term that never appears in the collection still has positive probability.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T + Q · D) for T tokens, Q query terms, and D documents
 *   Space: O(T + D) for the term counts and running scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are documents and columns are query terms plus a total.
 *   - The term and document being scored are YELLOW (comparing).
 *   - The leading document after each term is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every document gets a finite score because the collection model gives
 *     every term a positive probability.
 *   - A term's contribution grows with its count in the document and shrinks
 *     as the document gets longer.
 *   - The ranking is deterministic: ties break by document index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Split text into lowercase alphanumeric tokens. */
function tokenize(text: string): string[] {
    return text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length > 0);
}

function countTokens(tokens: string[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
    return counts;
}

/**
 * The Query Likelihood Retrieval generator.
 *
 * @param input `{ documents?: string[], query?: string, mu?: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { documents?: string[]; query?: string; mu?: number } | null) ?? {};
    const rawDocs = Array.isArray(task.documents) && task.documents.length > 0
        ? (task.documents as string[]).map(String)
        : ["the quick brown fox", "quick quick fox", "brown fox jumps", "the lazy dog"];
    const query = typeof task.query === "string" ? task.query : "quick fox";
    const mu = typeof task.mu === "number" && task.mu >= 0 ? task.mu : 5;

    const documentTokens = rawDocs.map(tokenize);
    const queryTokens = tokenize(query);
    const queryTerms = [...new Set(queryTokens)];
    const queryCounts = countTokens(queryTokens);

    const docLengths = documentTokens.map((tokens) => tokens.length);
    const docCounts = documentTokens.map((tokens) => countTokens(tokens));
    const collectionCounts = new Map<string, number>();
    let collectionLength = 0;
    for (const tokens of documentTokens) {
        collectionLength += tokens.length;
        for (const token of tokens) {
            collectionCounts.set(token, (collectionCounts.get(token) ?? 0) + 1);
        }
    }
    const vocabularySize = Math.max(1, collectionCounts.size);
    const collectionProbability = (term: string): number =>
        ((collectionCounts.get(term) ?? 0) + 1) / (collectionLength + vocabularySize);

    const scores = new Array<number>(rawDocs.length).fill(0);
    const contributions = rawDocs.map(() => new Array<number>(queryTerms.length).fill(0));
    let currentTerm = "";
    let currentDoc = -1;
    let probability = 0;

    let step = 0;
    const cells = (states: Map<string, EntityState>): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let d = 0; d < rawDocs.length; d += 1) {
            for (let c = 0; c <= queryTerms.length; c += 1) {
                const isTotal = c === queryTerms.length;
                const value = isTotal ? (scores[d] ?? 0) : (contributions[d]?.[c] ?? 0);
                out.push({
                    id: `cell-${d}-${c}`,
                    type: "cell" as const,
                    label: isTotal ? `Σ ${value.toFixed(3)}` : value.toFixed(3),
                    value,
                    state: states.get(`${d}-${c}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: d,
                        col: c,
                        doc: d,
                        term: isTotal ? "total" : (queryTerms[c] ?? ""),
                        total: isTotal,
                    },
                });
            }
        }
        return out;
    };

    const ranking = (): number[] =>
        rawDocs
            .map((_, d) => d)
            .sort((a, b) => {
                const diff = (scores[b] ?? 0) - (scores[a] ?? 0);
                return diff !== 0 ? diff : a - b;
            });

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            mu,
            term: currentTerm,
            doc: currentDoc,
            probability,
            scores: [...scores],
            ranking: ranking(),
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Start with ${rawDocs.length} documents, query "${query}", and μ = ${mu}.`,
        0,
    );

    yield frame(
        new Map(),
        `Collection has ${collectionLength} tokens; |d| = ${docLengths.join(", ")}.`,
        1,
        { collectionLength },
    );

    for (let c = 0; c < queryTerms.length; c += 1) {
        const term = queryTerms[c] as string;
        currentTerm = term;
        const qCount = queryCounts.get(term) ?? 1;
        const collectionCount = collectionCounts.get(term) ?? 0;
        const pC = collectionProbability(term);

        const termStates = new Map<string, EntityState>();
        for (let d = 0; d < rawDocs.length; d += 1) termStates.set(`${d}-${c}`, "highlight");
        yield frame(
            termStates,
            `Query term "${term}" occurs ${qCount} time(s) in the query; P_C("${term}") = ${pC.toFixed(4)}.`,
            2,
            { queryCount: qCount, collectionCount, collectionProbability: pC },
        );

        for (let d = 0; d < rawDocs.length; d += 1) {
            currentDoc = d;
            const termCount = docCounts[d]?.get(term) ?? 0;
            const length = docLengths[d] ?? 0;
            probability = (termCount + mu * pC) / (length + mu);

            const probStates = new Map<string, EntityState>();
            probStates.set(`${d}-${c}`, "comparing");
            yield frame(
                probStates,
                `Document ${d}: c("${term}",d) = ${termCount}, |d| = ${length}, so P("${term}"|d) = ${probability.toFixed(4)}.`,
                3,
                { termCount, docLength: length },
            );

            const contribution = qCount * Math.log(probability);
            contributions[d]![c] = contribution;
            scores[d] = (scores[d] ?? 0) + contribution;
            const addStates = new Map<string, EntityState>();
            addStates.set(`${d}-${c}`, "active");
            addStates.set(`${d}-${queryTerms.length}`, "active");
            yield frame(
                addStates,
                `Add ${qCount} · log(${probability.toFixed(4)}) = ${contribution.toFixed(4)} to document ${d}: total ${(scores[d] ?? 0).toFixed(4)}.`,
                4,
                { contribution },
            );
        }

        const leaders = ranking();
        const best = leaders[0] ?? -1;
        const bestStates = new Map<string, EntityState>();
        if (best >= 0) bestStates.set(`${best}-${queryTerms.length}`, "sorted");
        yield frame(
            bestStates,
            `After "${term}", document ${best} leads with score ${(scores[best] ?? 0).toFixed(4)}.`,
            5,
            { leader: best },
        );
    }

    const order = ranking();
    const rankStates = new Map<string, EntityState>();
    order.forEach((d, rank) => rankStates.set(`${d}-${queryTerms.length}`, rank === 0 ? "sorted" : "highlight"));
    yield frame(
        rankStates,
        `Rank documents by total score: ${order.map((d) => `${d}(${(scores[d] ?? 0).toFixed(3)})`).join(" > ")}.`,
        6,
    );

    const finalStates = new Map<string, EntityState>();
    for (let d = 0; d < rawDocs.length; d += 1) {
        for (let c = 0; c <= queryTerms.length; c += 1) {
            finalStates.set(`${d}-${c}`, c === queryTerms.length ? "sorted" : "idle");
        }
    }
    yield frame(
        finalStates,
        `Done: ranked order is ${order.join(", ")}.`,
        7,
        { final: true },
    );
}

/** The Query Likelihood Retrieval module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine each document wrote the query itself by drawing words from its own vocabulary. A document that uses the query words often, and is not bloated with unrelated words, gives the query a high probability. Smoothing with the collection distribution stops a single unseen word from zeroing out the whole score.",
        invariants: [
            "Every smoothed term probability is strictly positive, so every score is finite.",
            "A document's score is the sum of its per-term contributions; adding a term can only raise or lower that sum by its contribution.",
            "The ranking is a total order because ties are broken by document index.",
        ],
        correctness:
            "For a multinomial document model the query likelihood is the product of P(t|d) over the query tokens, so its logarithm is the sum of c(t,q)·log P(t|d). Dirichlet smoothing is a proper mixture of the document and collection distributions, hence a valid probability distribution over the vocabulary. Sorting by the exact log-likelihood therefore returns the maximum-likelihood ranking under the model.",
        complexityRationale:
            "Tokenizing and counting costs O(T) for T document tokens. Each of the Q distinct query terms visits all D documents, so scoring is O(Q·D) with O(1) work per cell. The count maps and the D running scores take O(T + D) space in the worst case.",
        uses: [
            "Ranking passages in question answering and web search",
            "Baseline retrieval model in information-retrieval research",
            "Scoring candidate translations or captions by likelihood",
        ],
        references: [
            "Ponte and Croft, A Language Modeling Approach to Information Retrieval, SIGIR 1998",
            "Zhai and Lafferty, A Study of Smoothing Methods for Language Models Applied to Information Retrieval, ACM TOIS 2004",
        ],
        workedExample:
            "For document 1 = \"quick quick fox\" with |d| = 3 and query \"quick fox\", suppose the collection has 13 tokens and 8 distinct terms, so P_C(quick) = 4/21 and P_C(fox) = 4/21 with one pseudo-count each. With μ = 5, P(quick|d1) = (2 + 5·4/21)/(3 + 5) ≈ 0.369 and P(fox|d1) = (1 + 5·4/21)/8 ≈ 0.244, so the score is log 0.369 + log 0.244 ≈ −2.41, ahead of a document that contains each term once in a longer text.",
    },
    id: "query-likelihood-retrieval",
    name: "Query Likelihood Retrieval",
    category: "searching",
    complexity: { time: "O(T + Q·D)", space: "O(T + D)" },
    defaultInput: {
        documents: ["the quick brown fox", "quick quick fox", "brown fox jumps", "the lazy dog"],
        query: "quick fox",
        mu: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: tokenize the documents and the query; set μ",
        "count |d| per document and the collection distribution P_C",
        "for each query term t with multiplicity c(t,q)",
        "   for each document d: P ← (c(t,d) + μ·P_C(t)) / (|d| + μ)",
        "      score(d) ← score(d) + c(t,q)·log P",
        "   mark the document with the largest score so far",
        "rank all documents by their total score",
        "done: return the ranked document list",
    ],
};

export default module;

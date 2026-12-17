/**
 * positional-phrase-search.ts – Positional Phrase Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A boolean inverted index only knows which documents contain a term, which
 * is enough for AND and OR queries but not for phrases: "quick brown" should
 * not match a document that has "brown" three sentences after "quick". A
 * positional index stores, for every term and document, the sorted list of
 * token offsets where the term occurs. A phrase query then intersects those
 * lists with consecutive offsets: a start p matches when p is a position of
 * the first term and p+1, p+2, ... are positions of the following terms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) to index T tokens; O(Σ positions + matches · L) per query
 *   Space: O(T) for the stored positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are documents and columns are the query terms plus a status
 *     column; each term cell lists that term's positions in the document.
 *   - The document and term being checked are YELLOW (comparing).
 *   - A verified phrase match is GREEN (path); a failed candidate flashes RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Positions are stored in increasing order, so offset checks are exact.
 *   - A document without every query term is skipped before any scan.
 *   - The answer is the set of documents with at least one in-order match.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Split text into lowercase alphanumeric tokens. */
function tokenize(text: string): string[] {
    return text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length > 0);
}

type PositionIndex = Map<string, Map<number, number[]>>;

/** term → document → sorted token offsets. */
function buildIndex(documents: string[][]): PositionIndex {
    const index: PositionIndex = new Map();
    for (let d = 0; d < documents.length; d += 1) {
        const tokens = documents[d] ?? [];
        for (let p = 0; p < tokens.length; p += 1) {
            const term = tokens[p] as string;
            let byDoc = index.get(term);
            if (!byDoc) {
                byDoc = new Map();
                index.set(term, byDoc);
            }
            const list = byDoc.get(d) ?? [];
            list.push(p);
            byDoc.set(d, list);
        }
    }
    return index;
}

function positionsOf(index: PositionIndex, term: string, doc: number): number[] {
    return index.get(term)?.get(doc) ?? [];
}

/**
 * The Positional Phrase Search generator.
 *
 * @param input `{ documents?: string[], phrase?: string }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { documents?: string[]; phrase?: string } | null) ?? {};
    const rawDocs =
        Array.isArray(task.documents) && task.documents.length > 0
            ? (task.documents as string[]).map(String)
            : [
                  "the quick brown fox jumps over the lazy dog",
                  "the quick brown fox",
                  "quick the brown fox",
                  "the brown quick fox",
                  "quick fox",
              ];
    const phrase = typeof task.phrase === "string" ? task.phrase : "quick brown fox";
    const documents = rawDocs.map(tokenize);
    const terms = tokenize(phrase);

    let step = 0;
    let currentDoc = -1;
    let start = -1;
    let offset = 0;
    const matches = new Map<number, number[]>();
    const rejected = new Set<number>();
    const index = buildIndex(documents);
    const candidateDocs = rawDocs
        .map((_, d) => d)
        .filter(
            (d) =>
                terms.length > 0 && terms.every((term) => positionsOf(index, term, d).length > 0),
        );

    const cells = (
        states: Map<string, EntityState>,
        statuses: Map<number, string> = new Map(),
    ): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let d = 0; d < documents.length; d += 1) {
            for (let c = 0; c <= terms.length; c += 1) {
                const isStatus = c === terms.length;
                const term = isStatus ? "status" : (terms[c] ?? "");
                const positions = isStatus ? [] : positionsOf(index, term, d);
                const matched = matches.get(d) ?? [];
                const status =
                    statuses.get(d) ?? (matched.length > 0 ? `p=${matched.join(",")}` : "–");
                out.push({
                    id: `cell-${d}-${c}`,
                    type: "cell" as const,
                    label: isStatus ? status : positions.length > 0 ? positions.join(",") : "–",
                    value: isStatus ? status : positions.join(","),
                    state: states.get(`${d}-${c}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: d, col: c, term, doc: d, status: isStatus },
                });
            }
        }
        return out;
    };

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
        statuses: Map<number, string> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(states, statuses),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            terms: terms.join(" "),
            documents: documents.length,
            currentDoc,
            start,
            offset,
            matches: [...matches.keys()].sort((a, b) => a - b),
            ...extra,
        },
    });

    yield frame(
        new Map(),
        `Start with ${documents.length} documents and the phrase "${phrase}".`,
        0,
    );

    for (let c = 0; c < terms.length; c += 1) {
        const term = terms[c] as string;
        const states = new Map<string, EntityState>();
        for (let d = 0; d < documents.length; d += 1) {
            if (positionsOf(index, term, d).length > 0) states.set(`${d}-${c}`, "highlight");
        }
        yield frame(
            states,
            `Index the term "${term}": its positions appear in the matching document cells.`,
            1,
        );
    }

    yield frame(
        new Map(terms.map((_, c) => [`${0}-${c}`, "comparing"] as [string, EntityState])),
        `The phrase splits into ${terms.length} query terms: ${terms.join(" → ")}.`,
        2,
    );

    for (let d = 0; d < documents.length; d += 1) {
        currentDoc = d;
        const qualifies = candidateDocs.includes(d);
        const docStates = new Map<string, EntityState>();
        for (let c = 0; c < terms.length; c += 1)
            docStates.set(`${d}-${c}`, qualifies ? "comparing" : "idle");
        yield frame(
            docStates,
            qualifies
                ? `Document ${d} contains every query term, so scan its start positions.`
                : `Document ${d} lacks a query term and is skipped.`,
            3,
            { candidate: qualifies },
        );
        if (!qualifies) continue;

        const starts = positionsOf(index, terms[0] as string, d);
        for (const p of starts) {
            start = p;
            const scanStates = new Map<string, EntityState>();
            for (let c = 0; c < terms.length; c += 1) scanStates.set(`${d}-${c}`, "highlight");
            scanStates.set(`${d}-0`, "comparing");
            yield frame(scanStates, `Document ${d}, start ${p}: candidate phrase begins here.`, 4);

            let ok = true;
            for (let o = 1; o < terms.length; o += 1) {
                offset = o;
                const term = terms[o] as string;
                const present = positionsOf(index, term, d).includes(p + o);
                const checkStates = new Map<string, EntityState>();
                for (let c = 0; c < terms.length; c += 1) checkStates.set(`${d}-${c}`, "highlight");
                checkStates.set(`${d}-${o}`, present ? "comparing" : "error");
                yield frame(
                    checkStates,
                    `Check offset ${o}: is ${p + o} a position of "${term}"? ${present ? "Yes." : "No."}`,
                    5,
                    { expected: p + o, present },
                );
                if (!present) {
                    ok = false;
                    break;
                }
            }

            if (ok) {
                const recorded = matches.get(d) ?? [];
                recorded.push(p);
                matches.set(d, recorded);
                const matchStates = new Map<string, EntityState>();
                for (let c = 0; c < terms.length; c += 1) matchStates.set(`${d}-${c}`, "path");
                yield frame(
                    matchStates,
                    `All offsets present: document ${d} matches the phrase at position ${p}.`,
                    6,
                    { matched: true },
                );
            } else {
                rejected.add(d);
                const failStates = new Map<string, EntityState>();
                for (let c = 0; c < terms.length; c += 1) failStates.set(`${d}-${c}`, "error");
                yield frame(
                    failStates,
                    `Start ${p} fails the offset check, so it is not a phrase match.`,
                    6,
                    { matched: false },
                );
            }
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (const d of matches.keys()) {
        for (let c = 0; c <= terms.length; c += 1) finalStates.set(`${d}-${c}`, "sorted");
    }
    yield frame(
        finalStates,
        `Done: the phrase matches document(s) ${[...matches.keys()].sort((a, b) => a - b).join(", ") || "none"}.`,
        7,
        { rejected: [...rejected].sort((a, b) => a - b) },
    );
}

/** The Positional Phrase Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A phrase is an ordered run of terms, so a document matches only if the terms appear at consecutive token offsets. Storing every term's offsets lets the search jump straight to the few places worth checking instead of rescanning the document text.",
        invariants: [
            "Each term's position list for a document is sorted and free of duplicates.",
            "A candidate start is accepted only when every following term is found at exactly p + offset.",
            "Documents without every query term are never scanned.",
        ],
        correctness:
            "Tokenizing is order preserving, so a phrase occurs at token position p exactly when the first term is at p and each later term is at p plus its offset. The index stores precisely those positions, so the offset checks accept exactly the true occurrences. Skipping a document that lacks a term is safe because no phrase can be complete without every term.",
        complexityRationale:
            "Indexing visits each of the T tokens once and appends its offset, which is O(T). A query touches the position lists of its terms and performs one constant-time membership check per candidate offset; with sorted lists this is O(Σ positions + matches · L) for phrase length L. The index stores one entry per token, O(T) space.",
        uses: [
            "Phrase and proximity queries in web and enterprise search engines",
            "Code search for exact symbol sequences",
            "Genomic search for exact k-mer patterns",
        ],
        references: [
            "Manning, Raghavan, and Schuetze, Introduction to Information Retrieval, Chapter 2, Cambridge University Press, 2008",
            "Zobel and Moffat, Inverted Files for Text Search Engines, ACM Computing Surveys, 2006",
        ],
        workedExample:
            'With documents ["the quick brown fox", "quick the brown fox"] and phrase "quick brown fox", the index gives quick → doc0:[1], doc1:[0]; brown → doc0:[2], doc1:[2]; fox → doc0:[3], doc1:[3]. Doc 0 starts at 1 and finds brown at 2 and fox at 3, so it matches. Doc 1 starts at 0 but brown is not at 1, so it does not.',
    },
    id: "positional-phrase-search",
    name: "Positional Phrase Search",
    category: "searching",
    complexity: { time: "O(T + Σ positions + matches·L)", space: "O(T)" },
    defaultInput: {
        documents: [
            "the quick brown fox jumps over the lazy dog",
            "the quick brown fox",
            "quick the brown fox",
            "the brown quick fox",
            "quick fox",
        ],
        phrase: "quick brown fox",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: tokenize each document and number its tokens from 0",
        "build the positional index: term → document → sorted positions",
        "split the phrase into query terms t0 … tL−1",
        "for each document that contains every query term",
        "   for each start position p of t0 in that document",
        "      check p+1 ∈ positions(t1), …, p+L−1 ∈ positions(tL−1)",
        "      if every offset is present, record a phrase match at p",
        "done: return the documents with at least one match",
    ],
};

export default module;

/**
 * set-similarity-join.ts - Set Similarity Join with Prefix Filtering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a collection of token sets and a Jaccard threshold t, the join reports
 * every pair of sets whose intersection over union is at least t. Comparing
 * all pairs is quadratic. The prefix filter prunes most of them: once tokens
 * are ordered from rarest to most common, two sets that reach similarity t
 * must share a token inside their prefixes. An inverted index over prefixes
 * therefore proposes a small candidate list, and each candidate is verified
 * exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R^2 * L) in the worst case, far less with prefix pruning
 *   Space: O(R * L) for the sets and the prefix index
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per record, one column per token position.
 *   - Prefix tokens are purple; the record being probed is yellow; candidate
 *     rows are blue; tokens shared by a verified pair are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PreparedRecord {
    tokens: string[];
    prefixLength: number;
}

interface CellOptions {
    activeRow?: number;
    candidateRows?: number[];
    currentPair?: [number, number];
    shared?: Set<string>;
}

/** Deduplicate a record's tokens and sort them by the global rarity order. */
function orderTokens(record: string[], rank: Map<string, number>): string[] {
    const unique = [...new Set(record)];
    unique.sort(
        (left, right) =>
            (rank.get(left) ?? 0) - (rank.get(right) ?? 0) || left.localeCompare(right),
    );
    return unique;
}

/** Prefix length for a record of size m at threshold t. */
function prefixLength(size: number, threshold: number): number {
    if (size === 0) return 0;
    const keep = Math.ceil(threshold * size);
    return Math.max(1, Math.min(size, size - keep + 1));
}

function makeCells(
    records: PreparedRecord[],
    maxCols: number,
    options: CellOptions,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < records.length; row += 1) {
        const record = records[row] as PreparedRecord;
        for (let col = 0; col < maxCols; col += 1) {
            const token = record.tokens[col];
            const present = token !== undefined;
            const inPrefix = present && col < record.prefixLength;
            let state: EntityState = "idle";
            if (!present) {
                state = "unvisited";
            } else if (
                options.currentPair &&
                (row === options.currentPair[0] || row === options.currentPair[1])
            ) {
                state = options.shared?.has(token) ? "sorted" : "comparing";
            } else if (row === options.activeRow) {
                state = "comparing";
            } else if (options.candidateRows?.includes(row)) {
                state = "visited";
            } else if (inPrefix) {
                state = "pivot";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: present ? token : "",
                value: present ? token : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, prefix: inPrefix },
            });
        }
    }
    return cells;
}

/** The set similarity join generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { records?: unknown; threshold?: number } | null) ?? {};
    const rawRecords = Array.isArray(task.records)
        ? task.records
        : [
              ["a", "b", "c", "d"],
              ["a", "b", "c", "e"],
              ["b", "c", "d", "f"],
              ["a", "e", "f"],
              ["c", "d", "e", "g"],
              ["a", "b", "e", "g"],
          ];
    const records = rawRecords.map((record) =>
        Array.isArray(record) ? record.map((token) => String(token)) : [],
    );
    const threshold =
        typeof task.threshold === "number" && task.threshold > 0 && task.threshold <= 1
            ? task.threshold
            : 0.5;

    const frequency = new Map<string, number>();
    for (const record of records) {
        for (const token of new Set(record)) {
            frequency.set(token, (frequency.get(token) ?? 0) + 1);
        }
    }
    const rank = new Map<string, number>();
    [...frequency.keys()]
        .sort(
            (left, right) =>
                (frequency.get(left) ?? 0) - (frequency.get(right) ?? 0) ||
                left.localeCompare(right),
        )
        .forEach((token, index) => rank.set(token, index));

    const prepared: PreparedRecord[] = records.map((record) => {
        const tokens = orderTokens(record, rank);
        return { tokens, prefixLength: prefixLength(tokens.length, threshold) };
    });
    const maxCols = Math.max(1, ...prepared.map((record) => record.tokens.length));

    const baseMeta = {
        rows: prepared.length,
        cols: maxCols,
        threshold,
        recordCount: prepared.length,
    };

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells(prepared, maxCols, {}),
        edges: [],
        description: `${prepared.length} token sets are joined with Jaccard threshold ${threshold}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, phase: "input", candidates: 0, pairs: [] as string[] },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(prepared, maxCols, {}),
        edges: [],
        description: `Token frequencies decide the global order: ${[...rank.keys()].join(" < ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            ...baseMeta,
            phase: "frequency",
            frequencies: [...frequency.values()],
            candidates: 0,
            pairs: [] as string[],
        },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(prepared, maxCols, {}),
        edges: [],
        description: "Every record is now sorted from the rarest token to the most common token.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...baseMeta, phase: "sorted", candidates: 0, pairs: [] as string[] },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(prepared, maxCols, {}),
        edges: [],
        description: `Prefix lengths are ${prepared.map((record) => record.prefixLength).join(", ")}; a similar pair must share a prefix token.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: {
            ...baseMeta,
            phase: "prefix",
            prefixes: prepared.map((record) => record.prefixLength),
            candidates: 0,
            pairs: [] as string[],
        },
    };

    const index = new Map<string, number[]>();
    const first = prepared[0];
    if (first) {
        for (let col = 0; col < first.prefixLength; col += 1) {
            const token = first.tokens[col] as string;
            const list = index.get(token) ?? [];
            list.push(0);
            index.set(token, list);
        }
    }
    yield {
        stepNumber: step++,
        entities: makeCells(prepared, maxCols, { activeRow: 0 }),
        edges: [],
        description: `Record 0 indexes its prefix tokens ${first ? first.tokens.slice(0, first.prefixLength).join(", ") : ""}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: {
            ...baseMeta,
            phase: "index",
            indexed: [...index.keys()],
            candidates: 0,
            pairs: [] as string[],
        },
    };

    const pairs: string[] = [];
    let comparisons = 0;
    for (let i = 1; i < prepared.length; i += 1) {
        const record = prepared[i] as PreparedRecord;
        const candidateSet = new Set<number>();
        for (let col = 0; col < record.prefixLength; col += 1) {
            for (const other of index.get(record.tokens[col] as string) ?? []) {
                candidateSet.add(other);
            }
        }
        const candidates = [...candidateSet].sort((left, right) => left - right);
        yield {
            stepNumber: step++,
            entities: makeCells(prepared, maxCols, { activeRow: i, candidateRows: candidates }),
            edges: [],
            description: `Record ${i} probes its prefix and meets candidate(s) ${candidates.length > 0 ? candidates.join(", ") : "none"}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                ...baseMeta,
                phase: "probe",
                record: i,
                candidates: candidates.length,
                candidateList: candidates,
                pairs: [...pairs],
            },
        };

        for (const other of candidates) {
            const left = new Set((prepared[other] as PreparedRecord).tokens);
            const right = new Set(record.tokens);
            const shared = [...left].filter((token) => right.has(token));
            const union = left.size + right.size - shared.length;
            const similarity = union === 0 ? 1 : shared.length / union;
            comparisons += 1;
            const accepted = similarity >= threshold;
            if (accepted) pairs.push(`${other}-${i}`);
            yield {
                stepNumber: step++,
                entities: makeCells(prepared, maxCols, {
                    currentPair: [other, i],
                    shared: new Set(shared),
                }),
                edges: [],
                description: `Verify (${other}, ${i}): ${shared.length} shared token(s) of ${union} union gives Jaccard ${similarity.toFixed(3)}, ${accepted ? "kept" : "below the threshold"}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    ...baseMeta,
                    phase: "verify",
                    pair: [other, i],
                    intersection: shared.length,
                    union,
                    similarity,
                    accepted,
                    comparisons,
                    pairs: [...pairs],
                },
            };
        }

        for (let col = 0; col < record.prefixLength; col += 1) {
            const token = record.tokens[col] as string;
            const list = index.get(token) ?? [];
            list.push(i);
            index.set(token, list);
        }
    }

    yield {
        stepNumber: step++,
        entities: makeCells(prepared, maxCols, {
            candidateRows: pairs.map((pair) => Number(pair.split("-")[1])),
        }),
        edges: [],
        description: `The join kept ${pairs.length} similar pair(s): ${pairs.length > 0 ? pairs.join(", ") : "none"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...baseMeta, phase: "result", comparisons, pairs: [...pairs] },
    };

    yield {
        stepNumber: step,
        entities: makeCells(prepared, maxCols, {}),
        edges: [],
        description: `Done: ${comparisons} candidate comparison(s) replaced the full ${(prepared.length * (prepared.length - 1)) / 2} pair scan.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            ...baseMeta,
            phase: "done",
            comparisons,
            bruteForcePairs: (prepared.length * (prepared.length - 1)) / 2,
            pairs: [...pairs],
            done: true,
        },
    };
}

/** The set similarity join module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two sets can only be similar if they share enough tokens. Sort every set from the rarest token to the most common: a set of size m can afford to miss at most m minus t m tokens, so anything similar to it must agree somewhere in its first m - ceil(t m) + 1 tokens. Index those short prefixes and only the resulting candidates need a full comparison.",
        invariants: [
            "Every record uses the same global token order.",
            "If the Jaccard similarity of two sets is at least t, their prefixes share at least one token.",
            "A candidate is accepted only after its exact intersection and union are computed.",
            "Inserting a record's prefix after probing it prevents duplicate and self pairs.",
        ],
        correctness:
            "Let x and y be two sets with Jaccard similarity at least t and assume x is no larger than y. The standard prefix argument shows that the number of tokens outside x's prefix is at most m - ceil(t m), and y can disagree with x on at most m - ceil(t m) tokens, so y contains some token of x's prefix. Since every earlier record has indexed its prefix, x meets y in the index and the pair becomes a candidate. Verification then computes the exact Jaccard value, so only truly similar pairs are reported and none are missed.",
        complexityRationale:
            "With R records of at most L tokens, building the index costs O(R L), and the worst case verifies every pair in O(L) time each, giving O(R^2 L). The prefix filter shrinks the candidate count sharply for clustered data, and storing the sets and the index uses O(R L) space.",
        uses: [
            "Near-duplicate document and web page detection",
            "Entity resolution and record linkage across databases",
            "Finding similar query or user profiles from sparse token sets",
        ],
        references: [
            "Chaudhuri, Ganti, and Kaushik, A Primitive Operator for Similarity Joins in Data Cleaning, 2006",
            "Xiao, Wang, Lin, and Yu, Efficient Similarity Joins for Near Duplicate Detection, 2008",
            "Bayardo, Ma, and Srikant, Scaling Up All Pairs Similarity Search, 2007",
        ],
        workedExample:
            "With sets [a,b,c,d] and [a,b,c,e] at threshold 0.5, both prefixes are three tokens long. After sorting by rarity the records share a prefix token, they become candidates, and verification gives an intersection of three and a union of five, so Jaccard 0.6 is kept. A set [a,e,f] shares only a, giving 1 of 6 and being rejected.",
    },
    id: "set-similarity-join",
    name: "Set Similarity Join",
    category: "production-systems",
    complexity: { time: "O(R^2 L)", space: "O(R L)" },
    defaultInput: {
        records: [
            ["a", "b", "c", "d"],
            ["a", "b", "c", "e"],
            ["b", "c", "d", "f"],
            ["a", "e", "f"],
            ["c", "d", "e", "g"],
            ["a", "b", "e", "g"],
        ],
        threshold: 0.5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "count how often each token appears across all records",
        "sort each record's tokens from rarest to most common",
        "set the prefix length to m - ceil(t m) + 1 for a record of size m",
        "build an inverted index over the prefix tokens of each record",
        "probe a record's prefix against the index to collect candidate pairs",
        "verify a candidate by intersecting the two sets",
        "keep the pair when the Jaccard similarity meets the threshold",
        "done: report every similar pair",
    ],
};

export default module;

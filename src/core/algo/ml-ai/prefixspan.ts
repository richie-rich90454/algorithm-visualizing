/**
 * prefixspan.ts - PrefixSpan Sequential Pattern Mining
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PrefixSpan finds every subsequence that appears in at least a minimum number
 * of sequences, without generating candidates. It starts from frequent single
 * symbols, projects the database onto the suffixes that follow each symbol,
 * and recurses: a symbol is frequent in a projected database exactly when the
 * extended prefix is frequent. Because each projection only keeps real
 * suffixes, the search never tests a pattern that cannot occur.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * L * N) for P patterns, L maximum length, N total symbols
 *   Space: O(N) for the projected database
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per input sequence and one cell per symbol.
 *   - Cells inside the current projected suffixes are shaded, and cells that
 *     match the symbol being counted are highlighted.
 *   - meta carries the current prefix, its support, and every mined pattern.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    seq: number;
    start: number;
}

const DEFAULT_SEQUENCES = ["abac", "bcab", "acbc", "ab", "baca"];

function makeCells(
    sequences: string[],
    entries: Entry[],
    symbol: string,
): VisualEntity[] {
    const activeStart = new Map<number, number>();
    for (const entry of entries) {
        const current = activeStart.get(entry.seq);
        activeStart.set(entry.seq, current === undefined ? entry.start : Math.min(current, entry.start));
    }
    const entities: VisualEntity[] = [];
    sequences.forEach((sequence, row) => {
        const start = activeStart.get(row);
        for (let col = 0; col < sequence.length; col += 1) {
            let state: EntityState = "idle";
            if (start !== undefined && col >= start) {
                state = sequence[col] === symbol ? "pivot" : "visited";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: sequence[col] ?? "",
                value: sequence[col] ?? "",
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, inSuffix: start !== undefined && col >= start },
            });
        }
    });
    return entities;
}

function supportCount(entries: Entry[], sequences: string[]): Map<string, Set<number>> {
    const counts = new Map<string, Set<number>>();
    for (const entry of entries) {
        const sequence = sequences[entry.seq] ?? "";
        const seen = new Set<string>();
        for (let index = entry.start; index < sequence.length; index += 1) {
            const symbol = sequence[index] ?? "";
            if (seen.has(symbol)) {
                continue;
            }
            seen.add(symbol);
            const owners = counts.get(symbol) ?? new Set<number>();
            owners.add(entry.seq);
            counts.set(symbol, owners);
        }
    }
    return counts;
}

function project(entries: Entry[], sequences: string[], symbol: string): Entry[] {
    const projected: Entry[] = [];
    for (const entry of entries) {
        const sequence = sequences[entry.seq] ?? "";
        for (let index = entry.start; index < sequence.length; index += 1) {
            if (sequence[index] === symbol) {
                projected.push({ seq: entry.seq, start: index + 1 });
            }
        }
    }
    return projected;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { sequences?: string[]; minSupport?: number; maxDepth?: number } | null) ?? {};
    const sequences =
        Array.isArray(task.sequences) && task.sequences.length > 0
            ? task.sequences.map((sequence) => String(sequence))
            : DEFAULT_SEQUENCES;
    const minSupport = Math.max(
        1,
        Math.floor(typeof task.minSupport === "number" ? task.minSupport : 2),
    );
    const maxDepth = Math.max(1, Math.min(6, Math.floor(task.maxDepth ?? 4)));
    const patternCap = 40;
    const patterns: string[] = [];
    let step = 0;

    const meta = (pattern: string, entries: Entry[], counts: Map<string, Set<number>>, depth: number) => ({
        pattern,
        support: new Set(entries.map((entry) => entry.seq)).size,
        depth,
        counts: [...counts.entries()].map(([symbol, owners]) => [symbol, owners.size] as [string, number]),
        patterns: patterns.slice(),
    });

    yield {
        stepNumber: step,
        entities: makeCells(sequences, sequences.map((_sequence, index) => ({ seq: index, start: 0 })), ""),
        edges: [],
        description: `PrefixSpan over ${sequences.length} sequences with minimum support ${minSupport} and maximum depth ${maxDepth}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { pattern: "", support: sequences.length, depth: 0, counts: [], patterns: [] },
    };
    step += 1;

    const rootEntries = sequences.map((_sequence, index) => ({ seq: index, start: 0 }));
    const rootCounts = supportCount(rootEntries, sequences);
    const firstSymbols = [...rootCounts.entries()]
        .filter(([, owners]) => owners.size >= minSupport)
        .map(([symbol]) => symbol)
        .sort();

    yield {
        stepNumber: step,
        entities: makeCells(sequences, rootEntries, ""),
        edges: [],
        description: `Frequent single symbols: ${firstSymbols.join(", ") || "none"}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta("", rootEntries, rootCounts, 0),
    };
    step += 1;

    function* mine(prefix: string, entries: Entry[], depth: number): Generator<VisualFrame, void, unknown> {
        yield {
            stepNumber: step,
            entities: makeCells(sequences, entries, ""),
            edges: [],
            description: `Recurse on prefix "${prefix}" with ${new Set(entries.map((entry) => entry.seq)).size} supporting sequences.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(prefix, entries, new Map(), depth),
        };
        step += 1;

        const counts = supportCount(entries, sequences);
        yield {
            stepNumber: step,
            entities: makeCells(sequences, entries, ""),
            edges: [],
            description: `Count symbols in the projected database of "${prefix}".`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(prefix, entries, counts, depth),
        };
        step += 1;

        const frequent = [...counts.entries()]
            .filter(([, owners]) => owners.size >= minSupport)
            .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

        if (frequent.length === 0 || depth >= maxDepth || patterns.length >= patternCap) {
            yield {
                stepNumber: step,
                entities: makeCells(sequences, entries, ""),
                edges: [],
                description:
                    frequent.length === 0
                        ? `No symbol in "${prefix}" reaches support ${minSupport}, so this branch stops.`
                        : `Prefix "${prefix}" stops at depth ${depth} or the pattern cap.`,
                codeLineNumber: 7,
                layout: "grid",
                meta: meta(prefix, entries, counts, depth),
            };
            step += 1;
            return;
        }

        yield {
            stepNumber: step,
            entities: makeCells(sequences, entries, ""),
            edges: [],
            description: `Extendable symbols from "${prefix}": ${frequent.map(([symbol, owners]) => `${symbol}:${owners.size}`).join(", ")}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta(prefix, entries, counts, depth),
        };
        step += 1;

        for (const [symbol] of frequent) {
            if (patterns.length >= patternCap) {
                break;
            }
            const pattern = prefix + symbol;
            patterns.push(pattern);
            const projection = project(entries, sequences, symbol);
            yield {
                stepNumber: step,
                entities: makeCells(sequences, projection, symbol),
                edges: [],
                description: `Mine pattern "${pattern}" with support ${new Set(projection.map((entry) => entry.seq)).size}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: meta(pattern, projection, new Map(), depth + 1),
            };
            step += 1;
            yield* mine(pattern, projection, depth + 1);
        }
    }

    for (const symbol of firstSymbols) {
        if (patterns.length >= patternCap) {
            break;
        }
        patterns.push(symbol);
        const projection = project(rootEntries, sequences, symbol);
        yield {
            stepNumber: step,
            entities: makeCells(sequences, projection, symbol),
            edges: [],
            description: `Output one-symbol pattern "${symbol}" and project the database onto its suffixes.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(symbol, projection, new Map(), 1),
        };
        step += 1;
        yield* mine(symbol, projection, 1);
    }

    yield {
        stepNumber: step,
        entities: makeCells(sequences, rootEntries, ""),
        edges: [],
        description: `Done: mined ${patterns.length} frequent sequential patterns: ${patterns.join(", ")}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { pattern: "", support: sequences.length, depth: 0, counts: [], patterns: patterns.slice(), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Apriori-style miners guess which combinations might be frequent and then test them. PrefixSpan never guesses: once a prefix is known to be frequent, every sequence containing it can be trimmed to the part after it. Counting symbols in those trimmed suffixes reveals exactly which extensions are still possible, so the search grows only real patterns.",
        invariants: [
            "Every mined pattern occurs in at least minSupport input sequences.",
            "A projected database for prefix P contains exactly the suffixes that follow an occurrence of P.",
            "A symbol is extended only when it appears in at least minSupport distinct sequences of the projection.",
        ],
        correctness:
            "If a sequence contains the prefix P followed by symbol x, then x appears in the projection of that sequence, so every extension of a frequent pattern is found by scanning the projected database. Conversely, a symbol that reaches minimum support in the projection can be appended to P and the combined pattern is frequent, because each supporting sequence contains P and then the symbol. Induction on prefix length therefore enumerates exactly the frequent sequential patterns.",
        complexityRationale:
            "Each projection copies the suffixes that follow a symbol, so the work is proportional to the patterns found times the length of the suffixes examined. With P patterns, maximum length L, and N total symbols, the bound is O(P * L * N), and the largest projection needs O(N) space.",
        uses: [
            "Mining clickstreams and user navigation patterns",
            "Finding motifs in DNA and protein sequences",
            "Discovering common event orders in logs and market baskets",
        ],
        references: [
            "Pei et al., PrefixSpan: Mining Sequential Patterns Efficiently by Prefix-Projected Pattern Growth, ICDE, 2001",
            "Agrawal and Srikant, Mining Sequential Patterns, ICDE, 1995",
        ],
        workedExample:
            "With sequences abac and bcab and minimum support two, symbol a occurs in both, so the projection of a is bac from the first sequence and b from the second. Counting that projection finds b and c in two sequences each, so ab and ac are frequent, and their own projections are mined next.",
    },
    id: "prefixspan",
    name: "PrefixSpan",
    category: "ml-ai",
    complexity: { time: "O(P * L * N)", space: "O(N)" },
    defaultInput: { sequences: DEFAULT_SEQUENCES, minSupport: 2, maxDepth: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "count how many sequences contain each symbol in the full database",
        "for each symbol reaching the minimum support",
        "output the one-symbol pattern and project the database onto its suffixes",
        "recurse with the pattern and its projected database",
        "count how many sequences contain each symbol in the projection",
        "for each symbol reaching the minimum support",
        "extend the prefix by that symbol and project again",
        "stop when no extension is frequent or the depth limit is reached",
        "done: report every frequent sequential pattern",
    ],
};

export default module;

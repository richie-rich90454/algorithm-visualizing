/**
 * fsst-string-compression.ts - FSST Static Symbol Table
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FSST compresses short strings with a static table of up to 255 symbols.
 * The table starts with the single characters and grows by repeatedly
 * replacing the most frequent adjacent pair of symbols with their
 * concatenation, exactly like byte-pair encoding but optimized for fast
 * random access. Encoding then scans each string and emits the longest table
 * symbol that matches at the current position; a character with no match is
 * written as an escape code followed by the literal byte. Decoding is a plain
 * table lookup per code, which is what makes FSST attractive inside a database:
 * it can decompress a single value without touching its neighbors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R · n) to train for R rounds over n input bytes, O(n) to encode
 *   Space: O(n + S) for the strings and the S table symbols
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the symbol table: one cell per code, showing the symbol text.
 *   - Row 1 is the corpus, one character per cell, in input order.
 *   - The pair or string being processed is YELLOW (comparing); finished
 *     symbols and characters are GREEN (sorted).
 *   - meta carries the table, the codes, the escape code, and the bit counts.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    strings: string[];
    tableSize: number;
}

const DEFAULT_STRINGS = ["banana", "bandana", "ananas", "cabana"];
const DEFAULT_TABLE_SIZE = 10;

function normalize(input: unknown): Task {
    const task = (input as { strings?: unknown; tableSize?: unknown } | null) ?? {};
    const strings = Array.isArray(task.strings)
        ? (task.strings as unknown[])
              .filter((value): value is string => typeof value === "string" && value.length > 0)
              .slice(0, 8)
              .map((value) => value.slice(0, 32))
        : [];
    const tableSize = Number.isFinite(task.tableSize)
        ? Math.max(4, Math.min(16, Math.trunc(Number(task.tableSize))))
        : DEFAULT_TABLE_SIZE;
    return { strings: strings.length > 0 ? strings : [...DEFAULT_STRINGS], tableSize };
}

/** Longest-match tokenization; a literal is returned as -1. */
function tokenize(text: string, symbols: string[]): number[] {
    const tokens: number[] = [];
    let position = 0;
    while (position < text.length) {
        let best = -1;
        let bestLength = 0;
        for (let index = 0; index < symbols.length; index += 1) {
            const symbol = symbols[index] as string;
            if (symbol.length > bestLength && text.startsWith(symbol, position)) {
                best = index;
                bestLength = symbol.length;
            }
        }
        if (best >= 0) {
            tokens.push(best);
            position += bestLength;
        } else {
            tokens.push(-1);
            position += 1;
        }
    }
    return tokens;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { strings, tableSize } = normalize(input);
    const distinct = [...new Set(strings.join("").split(""))].sort();
    const capacity = Math.min(20, Math.max(tableSize, distinct.length + 2));
    const symbols: string[] = [...distinct];
    const corpus = strings.join("");
    const codes: number[][] = strings.map(() => []);
    let currentSymbol = -1;
    let currentString = -1;
    let step = 0;

    const pairCounts = (): Array<{ text: string; count: number }> => {
        const counts = new Map<string, { text: string; count: number }>();
        for (const text of strings) {
            const tokens = tokenize(text, symbols);
            for (let i = 0; i + 1 < tokens.length; i += 1) {
                const a = tokens[i] as number;
                const b = tokens[i + 1] as number;
                if (a < 0 || b < 0) continue;
                const key = `${a}:${b}`;
                const merged = `${symbols[a]}${symbols[b]}`;
                const entry = counts.get(key) ?? { text: merged, count: 0 };
                entry.count += 1;
                counts.set(key, entry);
            }
        }
        return [...counts.values()].sort(
            (a, b) => b.count - a.count || a.text.localeCompare(b.text),
        );
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let index = 0; index < capacity; index += 1) {
            const symbol = symbols[index];
            entities.push({
                id: `sym-${index}`,
                type: "cell" as const,
                label: symbol ?? "·",
                value: symbol ?? "",
                state:
                    index === currentSymbol
                        ? "comparing"
                        : symbol !== undefined
                          ? "sorted"
                          : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, symbol: symbol ?? "" },
            });
        }
        let offset = 0;
        strings.forEach((text, stringIndex) => {
            for (let index = 0; index < text.length; index += 1) {
                const state: EntityState =
                    stringIndex === currentString
                        ? "comparing"
                        : stringIndex < currentString
                          ? "sorted"
                          : "idle";
                entities.push({
                    id: `char-${offset + index}`,
                    type: "character" as const,
                    label: text[index] as string,
                    value: text[index] as string,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 1, col: offset + index, string: stringIndex, offset: index },
                });
            }
            offset += text.length;
        });
        const originalBits = corpus.length * 8;
        const encodedBits = codes.reduce(
            (sum, list) =>
                sum + list.reduce((rowSum, code) => rowSum + (code < symbols.length ? 8 : 16), 0),
            0,
        );
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                capacity,
                tableSize,
                table: [...symbols],
                escape: symbols.length,
                strings: [...strings],
                codes: codes.map((list) => [...list]),
                originalBits,
                encodedBits,
                ratio: originalBits > 0 ? Number((encodedBits / originalBits).toFixed(6)) : 0,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${strings.length} string(s), ${corpus.length} character(s), and a table capacity of ${capacity}.`,
        0,
        { distinct: distinct.length },
    );
    yield frame(
        `Initialize the table with the ${distinct.length} distinct character(s): ${distinct.join(" ")}.`,
        1,
    );

    let round = 0;
    while (symbols.length < capacity) {
        round += 1;
        yield frame(
            `Round ${round}: the table has ${symbols.length} of ${capacity} slots filled.`,
            2,
        );
        const pairs = pairCounts();
        const best = pairs[0];
        yield frame(
            pairs.length > 0
                ? `Pair counts: ${pairs
                      .slice(0, 4)
                      .map((entry) => `${entry.text} x${entry.count}`)
                      .join(", ")}.`
                : "No adjacent symbol pair remains.",
            3,
            { topPairs: pairs.slice(0, 4).map((entry) => `${entry.text}:${entry.count}`) },
        );
        if (!best || best.count < 2) {
            yield frame(
                "The most frequent pair occurs fewer than twice; stop growing the table.",
                4,
            );
            break;
        }
        yield frame(
            `Take the most frequent pair "${best.text}" with ${best.count} occurrence(s).`,
            4,
            {
                pair: best.text,
                count: best.count,
            },
        );
        currentSymbol = symbols.length;
        symbols.push(best.text);
        yield frame(`Append "${best.text}" as code ${symbols.length - 1}.`, 5, {
            code: symbols.length - 1,
            symbol: best.text,
        });
    }
    currentSymbol = -1;

    for (let stringIndex = 0; stringIndex < strings.length; stringIndex += 1) {
        currentString = stringIndex;
        const text = strings[stringIndex] as string;
        yield frame(`Greedily match "${text}" against the table.`, 6, { string: stringIndex });
        const tokens = tokenize(text, symbols);
        codes[stringIndex] = tokens.map((token) => (token >= 0 ? token : symbols.length));
        const escapeOps: Array<[number, number]> = [];
        let cursor = 0;
        for (const token of tokens) {
            if (token >= 0) {
                cursor += (symbols[token] as string).length;
            } else {
                escapeOps.push([symbols.length, text.charCodeAt(cursor)]);
                cursor += 1;
            }
        }
        yield frame(
            `Emit ${tokens.length} code(s) for "${text}": ${codes[stringIndex]?.join(" ") ?? ""}${escapeOps.length > 0 ? ` plus ${escapeOps.length} escape(s)` : ""}.`,
            7,
            { string: stringIndex, escapes: escapeOps.length },
        );
    }
    currentString = -1;

    const finalFrame = frame("Done: decode the codes with the table to recover every string.", 8);
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "fsst-string-compression",
    name: "FSST String Compression",
    category: "databases",
    complexity: { time: "O(R·n) train, O(n) encode", space: "O(n + S)" },
    defaultInput: { strings: [...DEFAULT_STRINGS], tableSize: DEFAULT_TABLE_SIZE },
    visualType: "grid",
    run,
    pseudocode: [
        "read the strings and the table capacity",
        "initialize the symbol table with the distinct characters",
        "repeat while the table has room",
        "  count every adjacent pair of symbols in the tokenized strings",
        "  take the most frequent pair that occurs at least twice",
        "  append its concatenation as a new symbol",
        "for each string, greedily match the longest table symbol",
        "emit its code, or the escape code followed by the literal character",
        "done: report the table, the codes, and the compression ratio",
    ],
    education: {
        intuition:
            "Short strings repeat fragments: 'an' inside banana, bandana, and ananas. Building a table of the most common fragments turns each of them into a single code, and because the table is static, decoding a code is one array lookup. Pair merging discovers the fragments automatically, starting from single characters and gluing together whatever occurs side by side most often.",
        invariants: [
            "Every table symbol is a concatenation of characters from the corpus.",
            "The table contains no duplicates and never shrinks during training.",
            "Encoding is greedy longest match, so a token is never a prefix of a longer available match.",
            "Concatenating the decoded codes reproduces the input string exactly.",
        ],
        correctness:
            "Tokenization covers the string left to right: at each position the longest matching symbol consumes at least one character, or a literal consumes exactly one, so the scan terminates and partitions the string. The decoder expands each code to its symbol and each escape to the following literal, which is the inverse of that partition. Training only adds symbols, so the final table still contains every single character and no token is ever lost.",
        complexityRationale:
            "Each training round tokenizes the corpus once, which costs O(n) with a bounded table, and there are at most R rounds until the table is full, giving O(R·n). Encoding is one O(n) pass. The corpus and the table hold O(n + S) data, and the codes hold at most one entry per input character.",
        uses: [
            "Compressing string columns in analytical databases",
            "Random-access decompression of individual values",
            "Log and telemetry fields with repeated fragments",
            "Prefiltering before a general-purpose compressor",
        ],
        references: [
            "P. Boncz, T. Neumann, V. Leis, FSST: fast random access string compression, VLDB 2020",
            "P. Gage, A new algorithm for data compression, The C Users Journal, 1994",
            "I. Müller, R. Marroquín, G. Alonso, A. K. Goel, Cache-efficient string compression, 2018",
        ],
        workedExample:
            "For the default corpus the table starts with a, b, c, d, n, s. The pair an occurs most, so 'an' becomes a symbol, then 'ana', and so on. Encoding banana then yields codes for 'ba', 'na', 'na' instead of six separate characters, cutting the code count roughly in half while decoding stays a table lookup.",
    },
};

export default module;

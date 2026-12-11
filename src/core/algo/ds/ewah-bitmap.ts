/**
 * ewah-bitmap.ts – Enhanced Word-Aligned Hybrid Bitmap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EWAH compresses a bitmap into a list of 32-bit words. A literal word keeps
 * all 32 data bits; a run word stores a fill bit and a count of identical
 * words. Because a run word and a literal whose top bit is set look alike, a
 * zero-length run is written before any such literal as an escape marker.
 * Logical operations and rank walk the word list without expanding it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Encode / decode: O(words)
 *   AND / OR:        O(words(a) + words(b))
 *   Rank:            O(words) worst case, O(1) with a prefix index
 *   Space:           O(words) compressed
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds bitmap A, row 1 bitmap B, row 2 the result C.
 *   - A run cell shows fill×count; a literal cell shows its hex value.
 *   - The word just written is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Runs are stored in units of whole 32-bit words.
 *   - A literal with its top bit set is always preceded by a zero-length run.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

const MARKER = 0x80000000;
const FILL_BIT = 0x40000000;
const LENGTH_MASK = 0x3fffffff;
const WORD = 32;

function popcount(value: number): number {
    let x = value >>> 0;
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0f0f0f0f;
    x += x >>> 8;
    x += x >>> 16;
    return x & 0x3f;
}

function bitsFromPositions(positions: number[], length: number): boolean[] {
    const bits = new Array<boolean>(length).fill(false);
    for (const position of positions) {
        if (position >= 0 && position < length) {
            bits[position] = true;
        }
    }
    return bits;
}

function toChunks(bits: boolean[]): number[] {
    const chunks: number[] = [];
    for (let start = 0; start < bits.length; start += WORD) {
        let word = 0;
        for (let offset = 0; offset < WORD; offset += 1) {
            if (bits[start + offset]) {
                word |= 1 << offset;
            }
        }
        chunks.push(word >>> 0);
    }
    return chunks;
}

/** Expand a word list into 32-bit chunks, honoring the zero-length escape. */
function* chunkStream(words: number[]): Generator<number, void, unknown> {
    let expectLiteral = false;
    for (const raw of words) {
        const word = raw >>> 0;
        if (expectLiteral) {
            expectLiteral = false;
            yield word;
            continue;
        }
        if ((word & MARKER) !== 0) {
            const fill = (word & FILL_BIT) === 0 ? 0 : 1;
            const length = word & LENGTH_MASK;
            if (length === 0) {
                expectLiteral = true;
            } else {
                const filled = fill === 1 ? 0xffffffff : 0;
                for (let i = 0; i < length; i += 1) {
                    yield filled;
                }
            }
        } else {
            yield word;
        }
    }
}

function encodeChunks(chunks: number[]): number[] {
    const words: number[] = [];
    let runBit = 0;
    let runLength = 0;
    let inRun = false;
    const flush = (): void => {
        if (runLength > 0) {
            words.push((MARKER | (runBit << 30) | runLength) >>> 0);
        }
        runLength = 0;
        inRun = false;
    };
    for (const chunk of chunks) {
        const word = chunk >>> 0;
        if (word === 0 || word === 0xffffffff) {
            const bit = word === 0 ? 0 : 1;
            if (inRun && runBit === bit) {
                runLength += 1;
            } else {
                flush();
                inRun = true;
                runBit = bit;
                runLength = 1;
            }
        } else {
            flush();
            if ((word & MARKER) !== 0) {
                words.push(MARKER);
            }
            words.push(word);
        }
    }
    flush();
    return words;
}

function combine(a: number[], b: number[], op: (x: number, y: number) => number): number[] {
    const left = chunkStream(a);
    const right = chunkStream(b);
    const chunks: number[] = [];
    for (;;) {
        const x = left.next();
        const y = right.next();
        if (x.done && y.done) {
            break;
        }
        chunks.push(op(x.done ? 0 : x.value, y.done ? 0 : y.value) >>> 0);
    }
    return encodeChunks(chunks);
}

function rank(words: number[], position: number): number {
    let seen = 0;
    let count = 0;
    for (const word of chunkStream(words)) {
        if (seen > position) {
            break;
        }
        const last = Math.min(WORD - 1, position - seen);
        let mask = 0;
        for (let bit = 0; bit <= last; bit += 1) {
            mask = (mask | (1 << bit)) >>> 0;
        }
        count += popcount((word & mask) >>> 0);
        seen += WORD;
    }
    return count;
}

function hex(word: number): string {
    return `0x${(word >>> 0).toString(16)}`;
}

function wordCells(words: number[], row: number, hot = -1): VisualEntity[] {
    let escape = false;
    return words.map((raw, index) => {
        const word = raw >>> 0;
        const isEscape = (word & MARKER) !== 0 && (word & LENGTH_MASK) === 0;
        const isRun = !escape && (word & MARKER) !== 0 && !isEscape;
        const fill = (word & FILL_BIT) === 0 ? 0 : 1;
        const length = word & LENGTH_MASK;
        const label = isEscape ? "esc" : isRun ? `${fill}×${length}` : hex(word);
        escape = isEscape;
        return {
            id: `w-${row}-${index}`,
            type: "cell" as const,
            label,
            value: word,
            state: (index === hot ? "comparing" : isRun ? "sorted" : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row,
                col: index,
                kind: isEscape ? "escape" : isRun ? "run" : "literal",
                fill,
                length,
            },
        };
    });
}

function normalizePositions(input: number[] | undefined, fallback: number[]): number[] {
    const raw = Array.isArray(input) ? input : fallback;
    return raw
        .filter((value) => Number.isFinite(value))
        .map((value) => Math.max(0, Math.floor(value)))
        .slice(0, 64);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[]; op?: "and" | "or"; query?: number } | null) ?? {};
    const aPositions = normalizePositions(task.a, [0, 1, 200]);
    const bPositions = normalizePositions(task.b, [1, 2, 200]);
    const op = task.op === "and" ? "and" : "or";
    const highest = Math.max(0, ...aPositions, ...bPositions);
    const length = Math.max(WORD, Math.ceil((highest + 1) / WORD) * WORD);
    const query = Math.max(0, Math.min(length - 1, Math.floor(task.query ?? 100)));

    const aBits = bitsFromPositions(aPositions, length);
    const bBits = bitsFromPositions(bPositions, length);
    const aChunks = toChunks(aBits);
    const bChunks = toChunks(bBits);

    const aWords: number[] = [];
    const bWords: number[] = [];
    const cWords: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        hot: { row: number; col: number } | null = null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = [
            ...wordCells(aWords, 0, hot?.row === 0 ? hot.col : -1),
            ...wordCells(bWords, 1, hot?.row === 1 ? hot.col : -1),
            ...wordCells(cWords, 2, hot?.row === 2 ? hot.col : -1),
        ];
        if (entities.length === 0) {
            entities.push({
                id: "empty-note",
                type: "cell" as const,
                label: "(empty)",
                value: 0,
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                aWords: aWords.map(hex),
                bWords: bWords.map(hex),
                cWords: cWords.map(hex),
                op,
                query,
                rank: rank(cWords, query),
                ...extra,
            },
        };
    };

    const encodeSequence = function* (
        name: string,
        chunks: number[],
        target: number[],
        row: number,
    ): Generator<VisualFrame, void, unknown> {
        yield frame(
            `${name} spans ${chunks.length} word${chunks.length === 1 ? "" : "s"}; read them left to right.`,
            1,
        );
        step += 1;
        let runBit = 0;
        let runLength = 0;
        let inRun = false;
        const flush = (): VisualFrame | null => {
            if (runLength === 0) {
                return null;
            }
            target.push((MARKER | (runBit << 30) | runLength) >>> 0);
            const hot = { row, col: target.length - 1 };
            const result = frame(
                `Flush the ${runBit === 0 ? "zero" : "one"} run as one word: fill ${runBit}, length ${runLength}.`,
                4,
                hot,
            );
            runLength = 0;
            inRun = false;
            return result;
        };
        for (let index = 0; index < chunks.length; index += 1) {
            const word = chunks[index] as number;
            if (word === 0 || word === 0xffffffff) {
                const bit = word === 0 ? 0 : 1;
                if (inRun && runBit === bit) {
                    runLength += 1;
                } else {
                    const flushed = flush();
                    if (flushed) {
                        yield flushed;
                        step += 1;
                    }
                    inRun = true;
                    runBit = bit;
                    runLength = 1;
                }
                yield frame(
                    `Chunk ${index} is all ${bit === 0 ? "zeros" : "ones"}; the run is now ${runLength} word${runLength === 1 ? "" : "s"}.`,
                    2,
                );
                step += 1;
            } else {
                const flushed = flush();
                if (flushed) {
                    yield flushed;
                    step += 1;
                }
                if ((word & MARKER) !== 0) {
                    target.push(MARKER);
                }
                target.push(word);
                yield frame(
                    `Chunk ${index} is mixed; append it as the literal ${hex(word)}.`,
                    3,
                    { row, col: target.length - 1 },
                );
                step += 1;
            }
        }
        const flushed = flush();
        if (flushed) {
            yield flushed;
            step += 1;
        }
    };

    yield frame("Empty EWAH bitmap: no words and no active run.", 0);
    step += 1;

    yield* encodeSequence("A", aChunks, aWords, 0);
    yield* encodeSequence("B", bChunks, bWords, 1);

    const cCombined = combine(aWords, bWords, op === "and" ? (x, y) => x & y : (x, y) => x | y);
    cWords.push(...cCombined);
    yield frame(
        `Walk both word lists and apply ${op.toUpperCase()}: C has ${cWords.length} word${cWords.length === 1 ? "" : "s"}.`,
        5,
        { row: 2, col: 0 },
    );
    step += 1;

    yield frame(
        `Rank(${query}) counts ${rank(cWords, query)} set bit${rank(cWords, query) === 1 ? "" : "s"} up to that position.`,
        6,
        null,
        { rank: rank(cWords, query) },
    );
    step += 1;

    yield frame(
        `Done: A and B compress to ${aWords.length} and ${bWords.length} words; C answers ${op} and rank.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Store a bitmap as 32-bit words. Keep ordinary words as literals and collapse long stretches of identical words into a single run word. Because a run word and a literal with the top bit set look the same, write a zero-length run before such a literal so the decoder is never confused.",
        invariants: [
            "Decoding the word list returns exactly the original bit sequence, padded to a word boundary.",
            "Every run word counts whole 32-bit words, never partial ones.",
            "A literal whose top bit is set is immediately preceded by a zero-length run.",
        ],
        correctness:
            "The encoder emits literals verbatim and merges consecutive equal all-zero or all-one words into runs. The escape marker resolves the only ambiguity, the top bit of a literal. Decoding replays runs and literals in order, so it reproduces the padded bitmap exactly. Logical operations consume both streams one word at a time, using zero for a stream that has ended, which is the identity for AND and OR. Rank adds popcounts over the words before the query and masks the final partial word.",
        complexityRationale:
            "Encoding and decoding touch each chunk once, O(words). A logical operation consumes one word from each input per output word, O(words(a) + words(b)). Rank scans words up to the query, O(words) worst case, or O(1) with a prefix-sum index. Space is the compressed word list.",
        uses: [
            "Bitmap indexes in column stores and search engines",
            "Set intersection in query planners and OLAP engines",
            "Compressed membership bitsets in memory-constrained systems",
        ],
        references: [
            "Wu, Otoo, Shoshani, \"Optimizing Bitmap Indices with Efficient Compression\", ACM TODS 2006",
            "Lemire, Kaser, Aouiche, \"Sorting improves word-aligned bitmap indexes\", Data & Knowledge Engineering 2010",
        ],
        workedExample:
            "With A = {0, 1, 200} and B = {1, 2, 200}, A's first word is a literal, words 1 through 5 are a zero run, and word 6 is a literal. OR combines the literals and keeps the zero run, so rank(100) on the result is 3 from bits 0, 1, and 2.",
    },
    id: "ewah-bitmap",
    name: "EWAH Compressed Bitmap",
    category: "data-structures",
    complexity: { time: "O(words) encode, O(words(a)+words(b)) logical", space: "O(words)" },
    defaultInput: { a: [0, 1, 200], b: [1, 2, 200], op: "or", query: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty word list and no active run",
        "read the next 32-bit chunk of the bitmap",
        "if the chunk is all zeros or all ones, extend the current run",
        "otherwise flush the run and append the chunk as a literal",
        "a run word stores marker 1, the fill bit, and a word count",
        "logical AND/OR walks both word lists chunk by chunk",
        "rank sums popcounts up to the queried position",
        "done: the word list compresses the bitmap and answers queries",
    ],
};

export default module;

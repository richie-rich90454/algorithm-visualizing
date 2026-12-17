/**
 * rans-coding.ts - Range Asymmetric Numeral Systems (rANS) entropy coding.
 *
 * rANS keeps an integer state that plays the role of a whole range in
 * arithmetic coding. Each symbol maps the state into the sub-interval owned by
 * that symbol, using its frequency and cumulative frequency in a normalized
 * table whose total is a power of two. Encoding runs from the last symbol to
 * the first so that decoding can run forward; when the state would overflow,
 * its low byte is flushed and re-read during decoding. This is the table-driven
 * cousin of arithmetic coding used in modern compressors such as zstd.
 *
 *   Time:  O(n) for a table of fixed size
 *   Space: O(alphabet + emitted bytes)
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const SCALE_BITS = 12;
const TOTAL = 1 << SCALE_BITS;
const LOWER_BOUND = 1 << 23;

interface Table {
    symbols: string[];
    freq: Map<string, number>;
    cum: Map<string, number>;
}

function buildTable(text: string): Table {
    const counts = new Map<string, number>();
    // Index by UTF-16 code unit to match the encode/decode loops.
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i] as string;
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    const symbols = [...counts.keys()].sort();
    const n = text.length;
    const freq = new Map<string, number>();
    for (const symbol of symbols) {
        freq.set(
            symbol,
            n > 0 ? Math.max(1, Math.floor(((counts.get(symbol) ?? 0) * TOTAL) / n)) : 0,
        );
    }
    let sum = symbols.reduce((acc, symbol) => acc + (freq.get(symbol) ?? 0), 0);
    let index = 0;
    while (sum < TOTAL && symbols.length > 0) {
        const symbol = symbols[index % symbols.length];
        freq.set(symbol, (freq.get(symbol) ?? 0) + 1);
        sum += 1;
        index += 1;
    }
    while (sum > TOTAL && symbols.length > 0) {
        let biggest = symbols[0];
        for (const symbol of symbols) {
            if ((freq.get(symbol) ?? 0) > (freq.get(biggest) ?? 0)) biggest = symbol;
        }
        if ((freq.get(biggest) ?? 0) <= 1) break;
        freq.set(biggest, (freq.get(biggest) ?? 0) - 1);
        sum -= 1;
    }
    const cum = new Map<string, number>();
    let acc = 0;
    for (const symbol of symbols) {
        cum.set(symbol, acc);
        acc += freq.get(symbol) ?? 0;
    }
    return { symbols, freq, cum };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abracadabra";
    const table = buildTable(text);
    const { symbols, freq, cum } = table;

    const tableCells = (active: string | null): VisualEntity[] =>
        symbols.map((symbol, index) => ({
            id: `sym-${index}`,
            type: "cell" as const,
            label: `${symbol}:${freq.get(symbol) ?? 0}@${cum.get(symbol) ?? 0}`,
            value: freq.get(symbol) ?? 0,
            state: symbol === active ? "comparing" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, symbol },
        }));

    const stateCells = (
        state: number,
        symbol: string,
        emittedCount: number,
        decoded: string,
    ): VisualEntity[] => [
        {
            id: "state",
            type: "cell" as const,
            label: `x=${state}`,
            value: state,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 0 },
        },
        {
            id: "symbol",
            type: "cell" as const,
            label: `s=${symbol || "-"}`,
            value: symbol,
            state: "comparing",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 1 },
        },
        {
            id: "bytes",
            type: "cell" as const,
            label: `bytes=${emittedCount}`,
            value: emittedCount,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 2 },
        },
        {
            id: "decoded",
            type: "cell" as const,
            label: `decoded=${decoded.slice(-8) || "-"}`,
            value: decoded.length,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 3 },
        },
    ];

    let step = 0;
    const frame = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows: 2, cols: Math.max(symbols.length, 4), total: TOTAL, ...meta },
    });

    yield frame(
        [...tableCells(null), ...stateCells(LOWER_BOUND, "", 0, "")],
        `Normalized ${symbols.length} symbol(s) of "${text}" to a total frequency of ${TOTAL}.`,
        0,
    );
    yield frame(
        [...tableCells(null), ...stateCells(LOWER_BOUND, "", 0, "")],
        `Cumulative frequencies place each symbol in its own interval of the state space.`,
        1,
    );

    let state = LOWER_BOUND;
    const emitted: number[] = [];

    if (text.length > 0) {
        yield frame(
            [
                ...tableCells(text[text.length - 1]),
                ...stateCells(state, text[text.length - 1], 0, ""),
            ],
            `Encoding starts at the last character "${text[text.length - 1]}" and walks backward.`,
            2,
        );
    }

    for (let i = text.length - 1; i >= 0; i -= 1) {
        const symbol = text[i];
        const f = freq.get(symbol) ?? 1;
        const c = cum.get(symbol) ?? 0;
        const xMax = ((LOWER_BOUND >> SCALE_BITS) << 8) * f;
        let flushed = 0;
        while (state >= xMax) {
            emitted.push(state & 0xff);
            state = state >>> 8;
            flushed += 1;
        }
        if (flushed > 0) {
            yield frame(
                [...tableCells(symbol), ...stateCells(state, symbol, emitted.length, "")],
                `State was too large for "${symbol}"; flushed ${flushed} low byte(s) and shifted right.`,
                3,
                { symbol, state, emittedCount: emitted.length },
            );
        }
        state = Math.floor(state / f) * TOTAL + (state % f) + c;
        yield frame(
            [...tableCells(symbol), ...stateCells(state, symbol, emitted.length, "")],
            `Mapped "${symbol}" with frequency ${f} and cumulative ${c}; state is now ${state}.`,
            4,
            { symbol, freq: f, cum: c, state, emittedCount: emitted.length },
        );
    }

    let decoded = "";
    let pointer = state;
    const stack = [...emitted];
    for (let i = 0; i < text.length; i += 1) {
        const slot = pointer % TOTAL;
        let symbol = symbols[0] ?? "";
        for (const candidate of symbols) {
            const c = cum.get(candidate) ?? 0;
            const f = freq.get(candidate) ?? 0;
            if (slot >= c && slot < c + f) {
                symbol = candidate;
                break;
            }
        }
        const f = freq.get(symbol) ?? 1;
        const c = cum.get(symbol) ?? 0;
        pointer = f * Math.floor(pointer / TOTAL) + (slot - c);
        while (pointer < LOWER_BOUND && stack.length > 0) {
            pointer = pointer * 256 + (stack.pop() as number);
        }
        decoded += symbol;
        yield frame(
            [...tableCells(symbol), ...stateCells(pointer, symbol, stack.length, decoded)],
            `Slot ${slot} lies in "${symbol}"; inverting the update yields state ${pointer}.`,
            5,
            { symbol, slot, state: pointer, decodedLength: decoded.length },
        );
    }

    const stateBytes = [
        state % 256,
        Math.floor(state / 256) % 256,
        Math.floor(state / 65536) % 256,
        Math.floor(state / 16777216) % 256,
    ];
    const encodedHex = [...stateBytes, ...[...emitted].reverse()]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    const frequencies: Record<string, number> = {};
    for (const symbol of symbols) frequencies[symbol] = freq.get(symbol) ?? 0;

    yield frame(
        [...tableCells(null), ...stateCells(state, "", emitted.length, decoded)],
        `Done: ${emitted.length + 4} byte(s) encode "${text}" and decode back to "${decoded}".`,
        6,
        { decoded, encodedHex, emittedCount: emitted.length, frequencies },
    );
}

const module: AlgorithmModule = {
    id: "rans-coding",
    name: "rANS Entropy Coding",
    category: "string",
    complexity: { time: "O(n)", space: "O(alphabet + n)" },
    defaultInput: { text: "abracadabra" },
    visualType: "grid",
    run,
    pseudocode: [
        "count the symbol frequencies and scale them to a total of 4096",
        "build cumulative frequencies by adding each symbol's frequency in order",
        "start the state at the lower bound and process symbols from last to first",
        "while the state is too large for this symbol, emit its low byte and shift it right",
        "update the state from the symbol's frequency, the total, and its cumulative offset",
        "decode: locate the symbol whose interval contains the state's low 12 bits, then invert the update",
        "done: the decoded string equals the input",
    ],
    education: {
        intuition:
            "Think of the state as a number that encodes everything seen so far. Each symbol owns a slice of the state space proportional to its frequency, so writing a symbol means squeezing the state into that slice. Because the slices are exact integer ranges rather than floating-point intervals, the coder is fast and fully reversible with a small lookup table.",
        invariants: [
            "The normalized frequencies sum to exactly 4096.",
            "The cumulative frequency of a symbol is the start of its interval.",
            "After decoding symbol i the state equals the encoder state before that symbol was written.",
            "Renormalization only moves whole bytes between the state and the byte stack.",
        ],
        correctness:
            "Encoding maps state x for symbol s to floor(x/f) * 4096 + (x mod f) + c. Decoding reads slot = x mod 4096, identifies s because c <= slot < c + f, and computes f * floor(x/4096) + (slot - c), which is exactly the inverse. The byte stack replays the renormalization shifts in reverse order, so every intermediate state is reconstructed exactly and the decoded string equals the input.",
        complexityRationale:
            "Each symbol performs a constant number of arithmetic operations plus one operation per flushed byte, and each byte is flushed and consumed once, so the total work is linear in the input size. The frequency table is proportional to the alphabet and the byte stack is at most a small constant per input byte.",
        uses: [
            "Entropy stage of zstd and other modern compressors",
            "Hardware-friendly alternative to arithmetic coding",
            "Compressing token streams in learned models",
        ],
        references: [
            "Duda, Asymmetric Numeral Systems, arXiv:0902.0271, 2009",
            "Collet and Kucherawy, RFC 8478: Zstandard Compression, 2018",
        ],
        workedExample:
            'For "abracadabra" the frequencies of a, b, c, d, r are scaled to 4096. Encoding runs from the final "a" back to the first, flushing bytes when the state grows too large. Decoding starts from the final state, reads the low 12 bits to recover each symbol, and pops the flushed bytes to rebuild the state.',
    },
};

export default module;

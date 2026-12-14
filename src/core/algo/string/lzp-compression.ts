/**
 * lzp-compression.ts – Lempel-Ziv Prediction (LZP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LZP predicts the next bytes from the context that precedes them. A hash table
 * maps the last k bytes to the position where that context was last seen. If
 * the bytes at that position match the current run, the whole run is emitted as
 * one match token; otherwise the current byte is emitted as a literal. The
 * table is updated once per token, so the decoder can repeat exactly the same
 * updates while it rebuilds the text.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · L) for n bytes and match cap L
 *   Space: O(n) for the token stream and the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per input byte shows the message.
 *   - Cells turn green as they are absorbed into literals or matches.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Token {
    type: "literal" | "match";
    length: number;
    source: number;
}

const CONTEXT = 3;
const TABLE_SIZE = 256;
const MIN_MATCH = 3;
const MAX_MATCH = 255;

function hashContext(data: number[], at: number): number {
    let h = 0;
    for (let k = at - CONTEXT; k < at; k += 1) {
        h = (h * 31 + (data[k] ?? 0)) & (TABLE_SIZE - 1);
    }
    return h;
}

/** Greedy LZP parse, returning tokens that a matching decoder can replay. */
export function lzpParse(data: number[]): Token[] {
    const table = new Array<number>(TABLE_SIZE).fill(-1);
    const tokens: Token[] = [];
    let i = 0;
    while (i < data.length) {
        let matched = false;
        if (i >= CONTEXT) {
            const h = hashContext(data, i);
            const predicted = table[h] as number;
            table[h] = i;
            if (predicted >= 0) {
                let length = 0;
                while (
                    length < MAX_MATCH &&
                    i + length < data.length &&
                    data[predicted + length] === data[i + length]
                ) {
                    length += 1;
                }
                if (length >= MIN_MATCH) {
                    tokens.push({ type: "match", length, source: predicted });
                    i += length;
                    matched = true;
                }
            }
        }
        if (!matched) {
            tokens.push({ type: "literal", length: 1, source: data[i] as number });
            i += 1;
        }
    }
    return tokens;
}

/** Decode tokens by repeating the predictor updates the encoder made. */
export function lzpDecode(tokens: Token[]): number[] {
    const table = new Array<number>(TABLE_SIZE).fill(-1);
    const output: number[] = [];
    for (const token of tokens) {
        const at = output.length;
        if (at >= CONTEXT) {
            const h = hashContext(output, at);
            const predicted = table[h] as number;
            table[h] = at;
            if (token.type === "match" && predicted >= 0) {
                for (let j = 0; j < token.length; j += 1) {
                    output.push(output[predicted + j] as number);
                }
                continue;
            }
        }
        output.push(token.type === "literal" ? token.source : 0);
    }
    return output;
}

function tokenLabel(token: Token): string {
    return token.type === "match"
        ? `match:${token.length}:${token.source}`
        : `literal:${token.source}`;
}

function makeCells(bytes: number[], absorbed: number, done: boolean): VisualEntity[] {
    return bytes.map((value, index) => {
        let state: EntityState = "idle";
        if (done || index < absorbed) state = "sorted";
        else if (index < absorbed + 1) state = "comparing";
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: String.fromCharCode(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, byte: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map((b) => b & 0xff).slice(0, 64)
        : [...(typeof task.text === "string" ? task.text : "abracadabra abracadabra abracadabra")]
              .map((ch) => ch.charCodeAt(0) & 0xff)
              .slice(0, 64);
    const tokens = lzpParse(bytes);
    const decoded = lzpDecode(tokens);
    const roundTrip = decoded.join(",") === bytes.join(",");
    const tokenStrings = tokens.map(tokenLabel);

    let step = 0;
    let absorbed = 0;
    const frame = (description: string, line: number, done = false): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(bytes, absorbed, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: 1,
            cols: bytes.length,
            tokens: tokenStrings,
            absorbed,
            originalLength: bytes.length,
            decodedLength: decoded.length,
            roundTrip,
        },
    });

    yield frame(`Read ${bytes.length} byte(s) and clear the prediction table.`, 0);
    for (let t = 0; t < tokens.length; t += 1) {
        const token = tokens[t] as Token;
        if (absorbed >= CONTEXT) {
            yield frame(
                `At position ${absorbed}, hash the previous ${CONTEXT} bytes to a table slot.`,
                1,
            );
            yield frame(`Store ${absorbed} in that slot for future predictions.`, 2);
        }
        absorbed += token.length;
        if (token.type === "match") {
            yield frame(
                `Prediction matches ${token.length} byte(s) from position ${token.source}; emit a match.`,
                3,
            );
        } else {
            yield frame(`No usable prediction; emit byte ${token.source} as a literal.`, 4);
        }
    }
    yield frame(
        `Replay the tokens with the same table updates to rebuild ${decoded.length} byte(s); match: ${roundTrip}.`,
        5,
    );
    yield frame(`LZP produced ${tokens.length} token(s) for ${bytes.length} byte(s).`, 6, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "LZP treats the last few bytes as a prediction key. If that key appeared before, the text that followed is a good guess for what comes next, so the encoder checks how far the guess holds and emits one match token instead of repeating the bytes. When the guess fails it emits a single literal. The decoder rebuilds the same key from its own output and makes the same guesses, so no extra dictionary needs to be sent.",
        invariants: [
            "The table maps each context to the most recent token boundary where it was seen.",
            "The decoder performs exactly the same table updates as the encoder.",
            "Every match copies bytes that already exist in the decoder's output.",
        ],
        correctness:
            "At every token boundary the encoder and decoder hold identical output and identical tables. If the encoder finds a prediction of at least three matching bytes, it advances by the match length; the decoder copies from the same predicted position, which is always earlier than the current output, so each copied byte is available. If the prediction fails, both sides append the same literal and advance by one. Induction over tokens shows the final output equals the input.",
        complexityRationale:
            "Each token consumes at least one byte, and a match compares at most L bytes, so the total work is O(n · L) with L the match cap. The table is a fixed size, and the token stream and output are linear in the input.",
        uses: [
            "Fast pre-compression for text and logs",
            "A prediction stage in LZP-style archive formats",
            "Teaching how a shared context model lets a decoder follow an encoder",
        ],
        references: [
            "Bloom, LZP: A New Data Compression Algorithm, Data Compression Conference, 1996",
            "Ziv and Lempel, A Universal Algorithm for Sequential Data Compression, IEEE Transactions on Information Theory, 1977",
        ],
        workedExample:
            "For abra cadabra, the context before the second abra is the three bytes that precede it. That context was stored earlier, and the following bytes match, so the second abra becomes one match token pointing back to the first. The decoder sees the same context, reads the same stored position, and copies the same bytes.",
    },
    id: "lzp-compression",
    name: "Lempel-Ziv Prediction (LZP)",
    category: "string",
    complexity: { time: "O(n · L)", space: "O(n)" },
    defaultInput: { text: "abracadabra abracadabra abracadabra" },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a context order k and clear the prediction table",
        "for each position, hash the previous k bytes to find a predicted earlier position",
        "remember the current position for that context",
        "if the prediction matches at least three bytes, copy the whole run as a match",
        "otherwise output the current byte as a literal and advance one byte",
        "the decoder repeats the same table updates and copies matches from earlier output",
        "done: return the token stream and the decoded bytes",
    ],
};

export default module;

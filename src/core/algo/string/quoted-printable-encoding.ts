/**
 * quoted-printable-encoding.ts - Quoted-Printable Encoding.
 *
 * Quoted-printable makes arbitrary bytes safe for text-only transports such
 * as email. Printable ASCII passes through, "=" and non-printable bytes
 * become "=" plus two hex digits, trailing whitespace is escaped, and long
 * lines are folded with a soft break (a trailing "=" plus a newline).
 *
 *   Time:  O(n) for n input bytes
 *   Space: O(n) for the encoded output
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const LIMIT = 75;

interface EncodeStep {
    out: string;
    codeLine: number;
    description: string;
}

interface EncodeResult {
    output: string;
    steps: EncodeStep[];
    bytes: number;
    escapes: number;
    softBreaks: number;
    maxColumn: number;
    trailingEscapes: number;
    lastLine: number;
}

function hex(byte: number): string {
    return `=${byte.toString(16).toUpperCase().padStart(2, "0")}`;
}

function encode(text: string): EncodeResult {
    const bytes = new TextEncoder().encode(text);
    interface Token {
        text: string;
        kind: "literal" | "escape" | "newline";
        byte: number;
    }
    const tokens: Token[] = [];
    for (let i = 0; i < bytes.length; i += 1) {
        const byte = bytes[i] as number;
        if (byte === 0x0a) {
            tokens.push({ text: "\n", kind: "newline", byte });
            continue;
        }
        if (byte === 0x0d) {
            if (bytes[i + 1] === 0x0a) continue;
            tokens.push({ text: hex(byte), kind: "escape", byte });
            continue;
        }
        const printable = (byte >= 33 && byte <= 60) || (byte >= 62 && byte <= 126);
        const whitespace = byte === 32 || byte === 9;
        const atLineEnd = i === bytes.length - 1 || bytes[i + 1] === 0x0a || bytes[i + 1] === 0x0d;
        if (printable) tokens.push({ text: String.fromCharCode(byte), kind: "literal", byte });
        else if (whitespace && !atLineEnd) {
            tokens.push({ text: String.fromCharCode(byte), kind: "literal", byte });
        } else tokens.push({ text: hex(byte), kind: "escape", byte });
    }

    const steps: EncodeStep[] = [];
    let out = "";
    let lineTokens: string[] = [];
    let softBreaks = 0;
    let maxColumn = 0;
    let escapes = 0;
    let trailingEscapes = 0;
    let snapshots = 0;

    const lineLength = (): number => lineTokens.reduce((sum, token) => sum + token.length, 0);

    for (const token of tokens) {
        if (token.kind === "newline") {
            out += `${lineTokens.join("")}\n`;
            lineTokens = [];
            continue;
        }
        if (lineLength() + token.text.length > LIMIT) {
            const carry: string[] = [];
            while (
                lineTokens.length > 0 &&
                (lineTokens[lineTokens.length - 1] === " " || lineTokens[lineTokens.length - 1] === "\t")
            ) {
                carry.unshift(lineTokens.pop() as string);
            }
            maxColumn = Math.max(maxColumn, lineLength());
            out += `${lineTokens.join("")}=\n`;
            lineTokens = carry;
            softBreaks += 1;
            snapshots += 1;
            if (snapshots <= 14) {
                steps.push({
                    out,
                    codeLine: 5,
                    description: `Column limit reached: insert a soft break after ${maxColumn} columns.`,
                });
            }
        }
        lineTokens.push(token.text);
        if (token.kind === "escape") {
            escapes += 1;
            if (token.byte === 32 || token.byte === 9) trailingEscapes += 1;
        }
        if (snapshots < 14) {
            snapshots += 1;
            steps.push({
                out: out + lineTokens.join(""),
                codeLine: token.kind === "escape" ? 2 : 1,
                description:
                    token.kind === "escape"
                        ? `Escape byte 0x${token.byte.toString(16).toUpperCase()} as ${token.text}.`
                        : `Emit "${token.text === "\n" ? "\\n" : token.text}" (0x${token.byte
                              .toString(16)
                              .toUpperCase()}) unchanged.`,
            });
        }
    }
    out += lineTokens.join("");
    maxColumn = Math.max(maxColumn, lineLength());

    return {
        output: out,
        steps,
        bytes: bytes.length,
        escapes,
        softBreaks,
        maxColumn,
        trailingEscapes,
        lastLine: lineTokens.join("").length,
    };
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return {
            ...entity,
            label: entity.label === "\n" ? "↵" : entity.label,
            state: states.get(index) ?? "idle",
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text =
        typeof task.text === "string"
            ? task.text
            : "A=é: The quick brown fox jumps over the lazy dog while 100% of the crowd watches! ";
    const result = encode(text);

    let step = 0;
    const frame = (
        shown: string,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < shown.length; i += 1) states.set(i, "sorted");
        return {
            stepNumber: step,
            entities: makeText(shown, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                bytes: result.bytes,
                escapes: result.escapes,
                softBreaks: result.softBreaks,
                ...meta,
            },
        };
    };

    yield frame("", `Encode ${text.length} characters as UTF-8 bytes.`, 0, { column: 0 });
    step += 1;

    for (const snapshot of result.steps) {
        yield frame(snapshot.out, snapshot.description, snapshot.codeLine, {
            column: snapshot.out.length,
        });
        step += 1;
    }

    yield frame(
        result.output,
        `Trailing whitespace: ${result.trailingEscapes} space or tab byte(s) escaped at line ends.`,
        3,
        { trailingEscapes: result.trailingEscapes },
    );
    step += 1;
    yield frame(
        result.output,
        `Longest line before a break: ${result.maxColumn} columns (limit 76).`,
        4,
        { maxColumn: result.maxColumn },
    );
    step += 1;
    yield frame(result.output, `${result.softBreaks} soft line break(s) inserted.`, 5, {
        softBreaks: result.softBreaks,
    });
    step += 1;
    yield frame(result.output, `Final line length: ${result.lastLine}.`, 6, {
        lastLine: result.lastLine,
    });
    step += 1;
    yield frame(
        result.output,
        `Done: ${result.bytes} bytes became ${result.output.length} characters.`,
        7,
        { outputLength: result.output.length },
    );
}

const module: AlgorithmModule = {
    id: "quoted-printable-encoding",
    name: "Quoted-Printable Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        text: "A=é: The quick brown fox jumps over the lazy dog while 100% of the crowd watches! ",
    },
    visualType: "text",
    run,
    pseudocode: [
        "encode the input text as UTF-8 bytes",
        "emit printable bytes unchanged; track the output column",
        "escape '=', control bytes, and non-ASCII bytes as '=' plus two hex digits",
        "escape a space or tab when it ends a line",
        "before a token would pass column 75, mark a soft break",
        "insert the soft break as '=' and a newline, then reset the column",
        "finish the last line; keep a final hard break only if the input had one",
        "done: report the encoded text, its line lengths, and the counts",
    ],
    education: {
        intuition:
            "Email bodies were designed for short lines of seven-bit text. Quoted-printable bridges the gap: it leaves ordinary letters alone, spells anything unusual as an equals sign plus hex, and folds long lines with a visible soft break. The result is readable to a human yet reversible to the exact original bytes.",
        invariants: [
            "Every output line is at most 76 characters long.",
            "A line ending in '=' continues on the next line; any other line is complete.",
            "Decoding the output with the inverse rules returns the original bytes.",
        ],
        correctness:
            "Each input byte is mapped to exactly one token: itself when it is printable and safe, or =XX when it is '=', non-printable, or a line-ending space. Folding only inserts '=' followed by a newline, which the decoder deletes before reading further. Because the token stream is uniquely decodable and folding adds no data, reversing the process reconstructs the input exactly.",
        complexityRationale:
            "The text is converted to bytes once, each byte produces one token, and each token is appended to the current line once. Wrapping inspects only the trailing whitespace it moves, so the total work is linear. The output and its tokens use space proportional to the input size.",
        uses: [
            "Encoding email bodies and headers (RFC 2045)",
            "Transporting binary-ish text over SMTP safely",
            "Debugging mail gateways that mangle long or non-ASCII lines",
        ],
        references: [
            "Freed and Borenstein, RFC 2045: Multipurpose Internet Mail Extensions (MIME) Part One, 1996",
            "Borenstein and Freed, RFC 1521: MIME Part One, 1993",
        ],
        workedExample:
            'For "A=é " the A stays as "A", the equals sign becomes "=3D", the UTF-8 bytes C3 and A9 of é become "=C3=A9", and the final space becomes "=20" because it ends the input. The encoded text is "A=3D=C3=A9=20".',
    },
};

export default module;

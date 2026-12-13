/**
 * http-chunked-transfer-decoding.ts - HTTP/1.1 chunked body framing.
 *
 * When a response has no Content-Length, the body arrives as chunks. Each
 * chunk starts with a hexadecimal size line (optionally followed by
 * extensions), then that many data bytes, then CRLF. A zero-size chunk ends
 * the body and may be followed by trailer fields.
 *
 *   Time:  O(n) for n body characters
 *   Space: O(n) for the decoded body
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function makeText(
    body: string,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return makeCharacters(body, "chunked").map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

/** Color the consumed prefix grey, the active span pink, and an error red. */
function spanStates(
    start: number,
    end: number,
    cursor: number,
    errorAt = -1,
): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < cursor; i += 1) {
        states.set(i, "sorted");
    }
    for (let i = start; i < end; i += 1) {
        states.set(i, "highlight");
    }
    if (cursor >= 0) {
        states.set(cursor, "comparing");
    }
    if (errorAt >= 0) {
        states.set(errorAt, "error");
    }
    return states;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { body?: string } | null) ?? {};
    const body =
        typeof task.body === "string"
            ? task.body.slice(0, 400)
            : "4\r\nWiki\r\n5\r\npedia\r\nE\r\n in\r\n\r\nchunks.\r\n0\r\n\r\n";

    let step = 0;
    let pos = 0;
    let chunks = 0;
    let decoded = "";
    let errorAt = -1;

    const frame = (
        start: number,
        end: number,
        cursor: number,
        codeLineNumber: number,
        description: string,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(body, spanStates(start, end, cursor, errorAt)),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { chunks, decodedLength: decoded.length, errorAt, ...meta },
    });

    yield frame(0, 0, 0, 0, `Start at the first chunk-size line of a ${body.length}-character body.`);
    step += 1;

    for (;;) {
        const lineEnd = body.indexOf("\r\n", pos);
        if (lineEnd < 0) {
            errorAt = pos;
            yield frame(pos, body.length, pos, 1, "The size line is missing its CRLF terminator.");
            step += 1;
            break;
        }

        const sizeLine = body.slice(pos, lineEnd);
        yield frame(pos, lineEnd, lineEnd, 1, `Read the size line "${sizeLine}".`);
        step += 1;

        const semicolon = sizeLine.indexOf(";");
        const hex = (semicolon >= 0 ? sizeLine.slice(0, semicolon) : sizeLine).trim();
        yield frame(
            pos,
            lineEnd,
            pos + hex.length,
            2,
            semicolon >= 0
                ? `Strip the extension "${sizeLine.slice(semicolon)}", leaving "${hex}".`
                : `No chunk extension, so the hexadecimal size is "${hex}".`,
        );
        step += 1;

        const size = /^[0-9a-fA-F]+$/.test(hex) ? Number.parseInt(hex, 16) : Number.NaN;
        if (Number.isNaN(size)) {
            errorAt = pos;
            yield frame(pos, lineEnd, pos, 2, `"${sizeLine}" is not a valid chunk size.`);
            step += 1;
            break;
        }
        pos = lineEnd + 2;

        if (size === 0) {
            for (;;) {
                const trailerEnd = body.indexOf("\r\n", pos);
                if (trailerEnd < 0) {
                    errorAt = pos;
                    yield frame(pos, body.length, pos, 6, "The trailer section is missing its final CRLF.");
                    step += 1;
                    break;
                }
                const trailer = body.slice(pos, trailerEnd);
                pos = trailerEnd + 2;
                yield frame(
                    pos - trailer.length - 2,
                    trailerEnd,
                    trailerEnd,
                    6,
                    trailer.length === 0
                        ? "The blank trailer line ends the message."
                        : `Read the trailer field "${trailer}".`,
                );
                step += 1;
                if (trailer.length === 0) {
                    break;
                }
            }
            break;
        }

        if (pos + size + 2 > body.length) {
            errorAt = pos;
            yield frame(pos, body.length, pos, 3, `Chunk of ${size} bytes runs past the end of the body.`);
            step += 1;
            break;
        }

        const data = body.slice(pos, pos + size);
        yield frame(pos, pos + size, pos + size, 3, `Read ${size} data bytes: ${JSON.stringify(data)}.`);
        step += 1;
        pos += size;

        if (body.slice(pos, pos + 2) !== "\r\n") {
            errorAt = pos;
            yield frame(pos, Math.min(pos + 2, body.length), pos, 4, "The chunk data is not followed by CRLF.");
            step += 1;
            break;
        }
        yield frame(pos, pos + 2, pos + 2, 4, "The CRLF after the chunk data is present.");
        step += 1;
        pos += 2;

        decoded += data;
        chunks += 1;
        yield frame(pos, pos, pos, 5, `Append the chunk; the decoded body is now ${decoded.length} characters.`);
        step += 1;
    }

    yield frame(
        body.length,
        body.length,
        body.length,
        7,
        errorAt >= 0
            ? `Stopped at index ${errorAt} after ${chunks} chunk(s).`
            : `Done: ${chunks} chunk(s) decoded into ${JSON.stringify(decoded)}.`,
        { decoded: decoded as MetaValue, result: errorAt >= 0 ? "rejected" : "accepted" },
    );
}

const module: AlgorithmModule = {
    id: "http-chunked-transfer-decoding",
    name: "HTTP Chunked Transfer Decoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { body: "4\r\nWiki\r\n5\r\npedia\r\nE\r\n in\r\n\r\nchunks.\r\n0\r\n\r\n" },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first chunk-size line",
        "read the hexadecimal chunk size up to CRLF",
        "strip any chunk extensions after a semicolon",
        "read exactly that many data bytes",
        "require the CRLF that follows the chunk data",
        "append the chunk to the decoded body",
        "on a zero-size chunk, read trailer fields until a blank line",
        "done: report the decoded body",
    ],
    education: {
        intuition:
            "Chunked transfer lets a server stream a body of unknown length. Each piece announces its own size in hexadecimal, sends the bytes, and closes with CRLF. A zero size is the terminator, optionally followed by trailer headers. The decoder just walks the buffer: read a size line, copy that many bytes, check the separator, repeat.",
        invariants: [
            "Every chunk starts exactly where the previous chunk's CRLF ended.",
            "The data copied for a chunk is exactly the size announced on its size line.",
            "Decoding stops only at a zero-size chunk or at the first framing error.",
        ],
        correctness:
            "The parser consumes the size line, then advances by exactly the announced byte count, then verifies the two-byte separator. Since each step moves the cursor forward by the consumed amount, the concatenated data is precisely the sequence of chunk payloads. A zero size is the protocol's end marker, and trailer fields are read until the empty line, matching RFC 9112.",
        complexityRationale:
            "The cursor visits every character a constant number of times: once inside a size line, once as chunk data, and once as a separator. Appending chunk data copies each payload byte once, so both time and output space are linear in the body length.",
        uses: [
            "Streaming HTTP responses whose length is unknown in advance",
            "Proxies and gateways that re-frame HTTP/1.1 bodies",
            "Debugging captured traffic where the body is chunked",
        ],
        references: [
            "Fielding, Nottingham, and Reschke, HTTP/1.1 Semantics and Content, RFC 9110, 2022",
            "Fielding, Nottingham, and Reschke, HTTP/1.1, RFC 9112, Section 7.1, 2022",
        ],
        workedExample:
            'The body "4\\r\\nWiki\\r\\n5\\r\\npedia\\r\\nE\\r\\n in\\r\\n\\r\\nchunks.\\r\\n0\\r\\n\\r\\n" has a 4-byte chunk "Wiki", a 5-byte chunk "pedia", a 14-byte chunk " in\\r\\n\\r\\nchunks.", and a zero-size terminator. The decoded body is "Wikipedia in\\r\\n\\r\\nchunks.".',
    },
};

export default module;

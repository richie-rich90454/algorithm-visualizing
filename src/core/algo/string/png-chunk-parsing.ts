/**
 * png-chunk-parsing.ts - Walk the chunked structure of a PNG file.
 *
 * A PNG is an 8-byte signature followed by chunks. Each chunk is
 *   length (4 bytes, big-endian) | type (4 ASCII letters) | data | CRC (4 bytes)
 * where the CRC is computed over the type and the data. This parser validates
 * the signature, reads chunks until IEND, checks each CRC, and pulls the image
 * width and height out of the IHDR chunk. Truncated chunks and bad CRCs are
 * reported at the offending byte instead of throwing.
 *
 *   Time:  O(n) for n bytes
 *   Space: O(chunks)
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function crc32(bytes: number[]): number {
    let crc = 0xffffffff;
    for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) {
            crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function be32(bytes: number[], at: number): number {
    return (
        (((bytes[at] ?? 0) << 24) |
            ((bytes[at + 1] ?? 0) << 16) |
            ((bytes[at + 2] ?? 0) << 8) |
            (bytes[at + 3] ?? 0)) >>>
        0
    );
}

function parseHex(hex: string): { bytes: number[]; valid: boolean } {
    const clean = hex.replace(/\s+/g, "");
    if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) return { bytes: [], valid: false };
    const bytes: number[] = [];
    for (let i = 0; i < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
    return { bytes, valid: true };
}

interface Chunk {
    type: string;
    length: number;
    crcOk: boolean;
}

interface Event {
    line: number;
    description: string;
    start: number;
    end: number;
    extra: Record<string, MetaValue>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hex?: string } | null) ?? {};
    const hex =
        typeof task.hex === "string"
            ? task.hex
            : "89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D49444154789C63F8CFC0F01F00050001FF89993D1D0000000049454E44AE426082";
    const { bytes, valid: hexValid } = parseHex(hex);

    const events: Event[] = [];
    const chunks: Chunk[] = [];
    let width = -1;
    let height = -1;
    let pos = 0;
    let errorAt = -1;
    let errorMessage = "";

    const snapshot = (): Record<string, MetaValue> => ({
        chunks: chunks.map((chunk) => ({
            type: chunk.type,
            length: chunk.length,
            crcOk: chunk.crcOk,
        })),
        chunkCount: chunks.length,
        width,
        height,
        bytesConsumed: pos,
        valid: hexValid && errorAt < 0 && chunks.every((chunk) => chunk.crcOk),
        errorAt,
    });
    const emit = (
        line: number,
        description: string,
        start: number,
        end: number,
        extra: Record<string, MetaValue> = {},
    ): void => {
        events.push({ line, description, start, end, extra: { ...snapshot(), ...extra } });
    };
    const fail = (line: number, at: number, message: string): void => {
        if (errorAt < 0) {
            errorAt = at;
            errorMessage = message;
        }
        emit(line, `Error at byte ${at}: ${message}.`, at, Math.min(at + 1, bytes.length));
    };

    if (!hexValid) fail(0, 0, "input is not an even-length hexadecimal string");
    else if (
        bytes.length < SIGNATURE.length ||
        SIGNATURE.some((byte, index) => bytes[index] !== byte)
    ) {
        fail(0, 0, "missing the 8-byte PNG signature");
    } else {
        pos = SIGNATURE.length;
        emit(0, "The 8-byte signature matches PNG.", 0, pos);
    }

    let sawIend = false;
    while (pos < bytes.length && errorAt < 0) {
        if (pos + 8 > bytes.length) {
            fail(6, pos, "truncated chunk header");
            break;
        }
        const length = be32(bytes, pos);
        emit(1, `Chunk length ${length} (big-endian).`, pos, pos + 4);

        const typeStart = pos + 4;
        const type = String.fromCharCode(...bytes.slice(typeStart, typeStart + 4));
        emit(2, `Chunk type "${type}".`, typeStart, typeStart + 4);
        if (!/^[A-Za-z]{4}$/.test(type)) {
            fail(2, typeStart, "chunk type must be four ASCII letters");
            break;
        }

        const dataStart = pos + 8;
        const dataEnd = dataStart + length;
        const crcStart = dataEnd;
        const chunkEnd = crcStart + 4;
        if (chunkEnd > bytes.length) {
            fail(6, dataStart, `chunk length ${length} plus its CRC overruns the input`);
            break;
        }

        emit(3, `Read ${length} data byte${length === 1 ? "" : "s"}.`, dataStart, dataEnd);

        const stored = be32(bytes, crcStart);
        const computed = crc32(bytes.slice(typeStart, dataEnd));
        const crcOk = stored === computed;
        emit(
            4,
            crcOk
                ? `CRC 0x${stored.toString(16).toUpperCase()} matches type+data.`
                : `CRC mismatch: stored 0x${stored.toString(16).toUpperCase()}, computed 0x${computed.toString(16).toUpperCase()}.`,
            crcStart,
            chunkEnd,
            { crcOk },
        );

        chunks.push({ type, length, crcOk });
        pos = chunkEnd;

        if (type === "IHDR") {
            if (length < 13) fail(5, dataStart, "IHDR must hold at least 13 bytes");
            else {
                width = be32(bytes, dataStart);
                height = be32(bytes, dataStart + 4);
                emit(5, `IHDR says the image is ${width} by ${height}.`, dataStart, dataStart + 8);
            }
        }

        if (type === "IEND") {
            sawIend = true;
            if (pos !== bytes.length) fail(6, pos, "trailing bytes after IEND");
            else emit(6, "IEND reached; the chunk stream is complete.", pos - 12, pos);
            break;
        }
    }

    if (errorAt < 0 && !sawIend) fail(6, pos, "missing IEND chunk");

    emit(
        7,
        errorAt < 0
            ? `Done: ${chunks.length} chunks, ${width} by ${height}, all CRCs valid.`
            : `Parsing stopped at byte ${errorAt}: ${errorMessage}.`,
        0,
        bytes.length,
    );

    const display = hex.replace(/\s+/g, "").toUpperCase();
    const view = (start: number, end: number): VisualEntity[] =>
        makeCharacters(display).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (index >= start * 2 && index < end * 2) state = "comparing";
            else if (index < end * 2) state = "sorted";
            return { ...char, state };
        });

    let step = 0;
    for (const event of events) {
        yield {
            stepNumber: step++,
            entities: view(event.start, event.end),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "text",
            meta: event.extra,
        };
    }
}

const module: AlgorithmModule = {
    id: "png-chunk-parsing",
    name: "PNG Chunk Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(chunks)" },
    defaultInput: {
        hex: "89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D49444154789C63F8CFC0F01F00050001FF89993D1D0000000049454E44AE426082",
    },
    visualType: "text",
    run,
    pseudocode: [
        "check the 8-byte PNG signature",
        "read a 4-byte big-endian chunk length",
        "read the 4-character chunk type",
        "read length data bytes",
        "read the 4-byte CRC and verify it over type+data",
        "record the chunk; decode width and height from IHDR",
        "stop at IEND or on a truncated chunk",
        "return the chunk list",
    ],
    education: {
        intuition:
            "PNG is a stream of self-describing chunks, so a decoder never needs to know the whole file in advance: each chunk says how long it is, what it is, and carries its own checksum. Structural chunks like IHDR and IEND bracket the image, while IDAT carries the compressed pixels. Validating the CRC after every chunk catches corruption at the exact place it occurred.",
        invariants: [
            "Every chunk starts with a 4-byte length, a 4-byte type, exactly length data bytes, and a 4-byte CRC.",
            "The position advances by 12 + length bytes per chunk and never overlaps the previous chunk.",
            "The CRC is computed over the type bytes followed by the data bytes, not over the length.",
            "IHDR is at least 13 bytes and its first eight data bytes are the width and height.",
        ],
        correctness:
            "Reading the length first lets the parser jump over any chunk, including ones it does not understand, while keeping alignment. The type+data CRC is the same polynomial PNG specifies, so a matching stored CRC certifies the chunk payload. The loop ends exactly at IEND, and any read that would pass the end of input is rejected, so an accepted file is a complete chunk stream with a valid signature.",
        complexityRationale:
            "Each byte belongs to one header, payload, or CRC and is visited once for CRC computation, so the total work is linear in the file size. The chunk list grows with the number of chunks.",
        uses: [
            "Reading image dimensions without decoding pixels",
            "Validating downloaded or generated PNG files",
            "Writing chunk-aware image tools and metadata editors",
            "Teaching checksummed container formats",
        ],
        references: [
            "W3C, PNG (Portable Network Graphics) Specification, Third Edition, 2003",
            "RFC 1950, ZLIB Compressed Data Format",
            "Kochan, Programming in C, CRC-32 appendix",
        ],
        workedExample:
            "The signature 89 50 4E 47 0D 0A 1A 0A is followed by 00 00 00 0D 49 48 44 52, so the first chunk is IHDR with 13 data bytes. Those bytes read width 1, height 1, bit depth 8, color type 6. The 4-byte CRC 1F 15 C4 89 matches the type+data, and the stream ends with the empty IEND chunk whose CRC is AE 42 60 82.",
    },
};

export default module;

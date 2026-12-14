/**
 * gif-parsing.ts - GIF89a Block Structure Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A GIF file is a signature followed by a logical screen descriptor, an
 * optional global color table, and a stream of blocks:
 *
 *     GIF89a
 *     logical screen width, height, packed flags
 *     global color table (optional)
 *     [ extension | image descriptor + image data ] ...
 *     0x3B trailer
 *
 * Extensions and image data are built from sub-blocks: a size byte, that many
 * data bytes, repeated until a zero size. This module walks the block stream
 * and records each block's kind, offset, and length.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each byte is visited once
 *   Space: O(n) - the block list and the byte display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each block is one bar whose height is its byte length.
 *   - The block being read is BLUE (active), recorded blocks are GREEN
 *     (sorted), and the current marker byte is YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Block {
    kind: string;
    offset: number;
    length: number;
    detail: string;
}

const DEFAULT_BYTES: number[] = [
    71, 73, 70, 56, 57, 97,
    2, 0, 2, 0, 0x80, 0, 0,
    255, 0, 0, 0, 0, 255,
    0x21, 0xf9, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x2c, 0, 0, 0, 0, 2, 0, 2, 0, 0x00,
    0x02, 0x02, 0x44, 0x01, 0x00,
    0x3b,
];

function makeBars(blocks: Block[], active: number): VisualEntity[] {
    return blocks.map((block, index) => ({
        id: `block-${index}`,
        type: "bar" as const,
        label: block.kind,
        value: block.length,
        state: index === active ? "active" : "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { offset: block.offset, length: block.length },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes) && task.bytes.length > 0
        ? task.bytes.map((value) => Number(value) & 0xff)
        : DEFAULT_BYTES;

    const blocks: Block[] = [];
    let step = 0;
    let width = 0;
    let height = 0;
    let gctSize = 0;
    let signature = "";

    const readU16 = (at: number): number => ((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8)) >>> 0;

    const frame = (description: string, codeLineNumber: number, extra: Record<string, MetaValue> = {}): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(blocks, blocks.length - 1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            signature,
            width,
            height,
            gctSize,
            blocks: blocks as unknown as MetaValue,
            ...extra,
        },
    });

    const record = (block: Block, line: number, description: string): VisualFrame => {
        blocks.push(block);
        const result = frame(description, line, { block: block.kind, offset: block.offset, length: block.length });
        step += 1;
        return result;
    };

    signature = String.fromCharCode(...bytes.slice(0, 6));
    yield record(
        { kind: "header", offset: 0, length: 6, detail: signature },
        0,
        `Check the six-byte signature "${signature}".`,
    );
    yield frame(`Record the header block.`, 5, { block: "header" });
    step += 1;

    width = readU16(6);
    height = readU16(8);
    const packed = bytes[10] ?? 0;
    const gctFlag = (packed & 0x80) !== 0;
    gctSize = 1 << ((packed & 0x07) + 1);
    yield record(
        { kind: "logical-screen-descriptor", offset: 6, length: 7, detail: `${width}x${height}` },
        1,
        `Read the logical screen: ${width} by ${height}, global table ${gctFlag ? "present" : "absent"}.`,
    );
    yield frame(`Record the logical screen descriptor.`, 5, { block: "logical-screen-descriptor" });
    step += 1;

    let cursor = 13;
    if (gctFlag) {
        const length = 3 * gctSize;
        yield record(
            { kind: "global-color-table", offset: cursor, length, detail: `${gctSize} colors` },
            2,
            `Global color table flag is set: skip ${length} bytes for ${gctSize} colors.`,
        );
        cursor += length;
        yield frame(`Record the global color table.`, 5, { block: "global-color-table" });
        step += 1;
    }

    let guard = 0;
    while (cursor < bytes.length && guard < bytes.length) {
        guard += 1;
        const marker = bytes[cursor] ?? 0;
        if (marker === 0x3b) {
            yield record({ kind: "trailer", offset: cursor, length: 1, detail: "end of stream" }, 3, "Read the trailer byte 0x3B.");
            cursor += 1;
            yield frame(`Record the trailer and stop.`, 5, { block: "trailer" });
            step += 1;
            break;
        }
        if (marker === 0x21) {
            const label = bytes[cursor + 1] ?? 0;
            let end = cursor + 2;
            while (end < bytes.length) {
                const size = bytes[end] ?? 0;
                end += 1;
                if (size === 0) break;
                end += size;
            }
            yield record(
                { kind: label === 0xf9 ? "graphic-control-extension" : "extension", offset: cursor, length: end - cursor, detail: `label 0x${label.toString(16)}` },
                3,
                `Read an extension block with label 0x${label.toString(16)}.`,
            );
            yield frame(`Skip sub-blocks until the zero size at offset ${end - 1}.`, 4, { block: "extension" });
            step += 1;
            yield frame(`Record the extension block.`, 5, { block: "extension" });
            step += 1;
            cursor = end;
            continue;
        }
        if (marker === 0x2c) {
            const imagePacked = bytes[cursor + 9] ?? 0;
            let end = cursor + 10;
            if ((imagePacked & 0x80) !== 0) end += 3 * (1 << ((imagePacked & 0x07) + 1));
            yield record(
                { kind: "image-descriptor", offset: cursor, length: end - cursor, detail: `${readU16(cursor + 5)}x${readU16(cursor + 7)}` },
                3,
                `Read an image descriptor at (${readU16(cursor + 1)}, ${readU16(cursor + 3)}).`,
            );
            yield frame(`Record the image descriptor.`, 5, { block: "image-descriptor" });
            step += 1;
            cursor = end;

            const dataStart = cursor;
            cursor += 1;
            while (cursor < bytes.length) {
                const size = bytes[cursor] ?? 0;
                cursor += 1;
                if (size === 0) break;
                cursor += size;
            }
            yield record(
                { kind: "image-data", offset: dataStart, length: cursor - dataStart, detail: "LZW sub-blocks" },
                4,
                `Skip the image data sub-blocks until the zero size at offset ${cursor - 1}.`,
            );
            yield frame(`Record the image data.`, 5, { block: "image-data" });
            step += 1;
            continue;
        }
        break;
    }

    yield frame(`Done: ${blocks.length} block(s) in a ${width}x${height} GIF.`, 6);
}

const module: AlgorithmModule = {
    id: "gif-parsing",
    name: "GIF Parsing",
    category: "computer-vision",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: DEFAULT_BYTES },
    visualType: "array",
    run,
    pseudocode: [
        "check the six-byte GIF signature",
        "read the logical screen width, height, and packed flags",
        "if the global color table flag is set, skip three bytes per color",
        "read blocks until the trailer: extension, image descriptor, or trailer",
        "for an extension or image, skip sub-blocks until a zero length",
        "record each block's kind, offset, and byte length",
        "return the screen description and every block",
    ],
    education: {
        intuition:
            "GIF is a block stream rather than a fixed layout. After a short header and screen descriptor, every construct starts with a one-byte marker: 0x21 for an extension, 0x2C for an image, and 0x3B for the end. Payloads are split into sub-blocks so a decoder never needs to know a total size in advance.",
        invariants: [
            "The file starts with GIF87a or GIF89a.",
            "The global color table, when present, has three bytes per color.",
            "Every sub-block chain ends with a zero size byte.",
            "The trailer is the last block and no block extends past the input.",
        ],
        correctness:
            "Each marker selects a branch that consumes exactly its own structure: the screen descriptor is seven bytes, the color table is three bytes times the size derived from the packed field, and extension or image payloads advance by each declared sub-block size until zero. Because the cursor only moves by lengths read from the file, it lands exactly on the next marker, and the loop stops at the trailer or the end of input.",
        complexityRationale:
            "The cursor advances monotonically and each byte is skipped at most once, so the walk is linear in the file size. The block list and the bar display use O(number of blocks) and O(n) space respectively.",
        uses: [
            "Extracting frame delays and dimensions from animated GIFs",
            "Validating image uploads before decoding pixel data",
            "Teaching chunked binary container formats",
        ],
        references: [
            "CompuServe, GIF89a Graphics Interchange Format Specification, 1990",
            "GIF89a Animation Extensions, Netscape Application Extension",
        ],
        workedExample:
            "The sample file begins GIF89a, then a descriptor of width 2 and height 2 with the global-table flag set. Because the size bits are zero, the table has two colors and six bytes. A graphic control extension follows, then an image descriptor and its LZW sub-blocks, and finally the 0x3B trailer.",
    },
};

export default module;

/**
 * stream-vbyte.ts – Stream VByte Integer Compression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Stream VByte stores an array of 32-bit integers in two streams. One control
 * byte covers a group of four values and holds four two-bit fields, each saying
 * how many bytes (one to four) that value needs. The data stream then stores
 * every value in little-endian order using exactly that many bytes. Decoding a
 * group is a table lookup on the control byte, so the layout is friendly to
 * SIMD and to cache-friendly sequential reads.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each value is written or read once
 *   Space: O(n) for the control and data streams
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per input value, labeled with the value.
 *   - Bar height is the number of bytes the value needs.
 *   - Encoded values are GREEN; the current value is YELLOW.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of bytes needed to store a 32-bit value, from one to four. */
export function byteLength(value: number): number {
    const v = value >>> 0;
    if (v <= 0xff) return 1;
    if (v <= 0xffff) return 2;
    if (v <= 0xffffff) return 3;
    return 4;
}

/** Encode values into a control stream and a little-endian data stream. */
export function encodeStreamVByte(values: number[]): { controls: number[]; data: number[] } {
    const controls: number[] = [];
    const data: number[] = [];
    for (let group = 0; group < values.length; group += 4) {
        let control = 0;
        for (let j = 0; j < 4 && group + j < values.length; j += 1) {
            const value = values[group + j] as number;
            const length = byteLength(value);
            control |= (length - 1) << (2 * j);
            for (let b = 0; b < length; b += 1) {
                data.push((value >>> (8 * b)) & 0xff);
            }
        }
        controls.push(control);
    }
    return { controls, data };
}

/** Decode count values from the control and data streams. */
export function decodeStreamVByte(controls: number[], data: number[], count: number): number[] {
    const values: number[] = [];
    let position = 0;
    for (let i = 0; i < count; i += 1) {
        const control = controls[Math.floor(i / 4)] ?? 0;
        const length = ((control >> (2 * (i % 4))) & 0x03) + 1;
        let value = 0;
        for (let b = 0; b < length; b += 1) {
            value |= (data[position] ?? 0) << (8 * b);
            position += 1;
        }
        values.push(value >>> 0);
    }
    return values;
}

function makeBars(values: number[], current: number): VisualEntity[] {
    if (values.length === 0) {
        return [
            {
                id: "bar-empty",
                type: "bar" as const,
                label: "-",
                value: 0,
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: 0 },
            },
        ];
    }
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === current) state = "comparing";
        else if (index < current) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: byteLength(value),
            metadata: { index, bytes: byteLength(value) },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = Array.isArray(task.values)
        ? task.values.map((v) => Number(v) >>> 0).slice(0, 32)
        : [0, 1, 127, 128, 300, 16384, 70000, 4294967295];
    const { controls, data } = encodeStreamVByte(values);
    const decoded = decodeStreamVByte(controls, data, values.length);
    const roundTrip = decoded.join(",") === values.join(",");

    let step = 0;
    let current = -1;
    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, current),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            count: values.length,
            controls: [...controls],
            data: [...data],
            decoded: [...decoded],
            byteLengths: values.map(byteLength),
            encodedBytes: controls.length + data.length,
            roundTrip,
            ...extra,
        },
    });

    yield frame(`Read ${values.length} non-negative 32-bit integer(s).`, 0);
    for (let group = 0; group < values.length; group += 4) {
        const lengths: number[] = [];
        for (let j = 0; j < 4 && group + j < values.length; j += 1)
            lengths.push(byteLength(values[group + j] as number));
        yield frame(
            `Group ${group / 4}: value(s) ${values.slice(group, group + 4).join(", ")} need ${lengths.join(", ")} byte(s).`,
            1,
        );
        yield frame(
            `Pack lengths ${lengths.map((l) => l - 1).join(", ")} into control byte ${controls[group / 4]}.`,
            2,
        );
    }
    yield frame(`Write ${controls.length} control byte(s) first: [${controls.join(", ")}].`, 3);
    for (let i = 0; i < values.length; i += 1) {
        current = i;
        const length = byteLength(values[i] as number);
        const offset = values.slice(0, i).reduce((sum, v) => sum + byteLength(v), 0);
        yield frame(
            `Value ${values[i]} is stored in ${length} little-endian byte(s): [${data.slice(offset, offset + length).join(", ")}].`,
            4,
            { index: i },
        );
    }
    current = -1;
    yield frame(`To decode, read the control byte for the group.`, 5);
    yield frame(
        `Extract each two-bit length and read that many data bytes, rebuilding ${decoded.length} value(s).`,
        6,
    );
    yield frame(
        `Done: ${values.length} value(s) compressed from ${values.length * 4} fixed bytes to ${controls.length + data.length} byte(s); round trip matches: ${roundTrip}.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Most integers in real data are small, so spending four bytes on each wastes space. Stream VByte stores only the bytes a value actually needs and keeps the length information in a separate control stream. Separating lengths from data means the decoder can process many values with simple shifts, and a whole group of four is described by a single control byte.",
        invariants: [
            "Each two-bit control field equals the stored byte count minus one.",
            "The data stream is read sequentially, exactly as many bytes as the control fields demand.",
            "Every value is stored little-endian in one to four bytes.",
        ],
        correctness:
            "For each value the encoder computes the minimal length L and writes L little-endian bytes, and records L - 1 in the matching two-bit field. The decoder reads the same field, takes L bytes, and shifts them back into place, which is exactly the inverse of the little-endian split. Processing the group in order therefore reconstructs every value exactly.",
        complexityRationale:
            "Each value contributes at most four data bytes and a quarter of a control byte, so encoding and decoding touch a constant amount of work per value. Both streams are linear in the number of values.",
        uses: [
            "Inverted indexes and posting lists in search engines",
            "Columnar storage of integer identifiers",
            "SIMD-friendly decoding of sparse vectors",
        ],
        references: [
            "Lemire, Kurz, and Rupp, Stream VByte: Faster Byte-Oriented Integer Compression, Information Processing Letters, 2018",
            "Dean, Packing Integers with Stream VByte, Google Systems Blog",
        ],
        workedExample:
            "The values 1 and 300 need one and two bytes. Their control field is 0 for the first (length 1) and 1 for the second (length 2), giving control byte 0b00000100 = 4. The data stream is 01 2C 01: the first value, then 300 as low byte 44 and high byte 1. Decoding reads length 1 for the first value and length 2 for the second, recovering 1 and 300.",
    },
    id: "stream-vbyte",
    name: "Stream VByte",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { values: [0, 1, 127, 128, 300, 16384, 70000, 4294967295] },
    visualType: "array",
    run,
    pseudocode: [
        "read the non-negative 32-bit integers",
        "for each value choose the fewest bytes that hold it, from one to four",
        "pack the four length choices of each group into one control byte",
        "store the control bytes first",
        "append each value in little-endian order using its chosen length",
        "to decode, read the control byte for the group",
        "extract each two-bit length field and read that many data bytes",
        "done: rebuild each integer and return the decoded array",
    ],
};

export default module;

/**
 * utf32-encoding.ts - UTF-32 encoding and decoding.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * UTF-32 stores every Unicode code point as one fixed 32-bit unit, in either
 * big-endian or little-endian byte order, with an optional byte order mark.
 * Fixed-width units give constant-time indexing but cost four bytes for every
 * character. Decoding rejects values above U+10FFFF and the surrogate range
 * U+D800 through U+DFFF, which are never valid scalar values.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one constant-time conversion per code point
 *   Space: O(n) - four bytes per code point
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Hex bytes are shown on the left and the decoded text on the right.
 *   - The 4-byte unit being processed is YELLOW (comparing).
 *   - Finished units are GREEN; the decoded text is BLUE (highlight).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type Endianness = "be" | "le";

/** Code points of a string, with unpaired surrogates replaced by U+FFFD. */
export function scalarCodePoints(text: string): number[] {
    const out: number[] = [];
    for (const ch of text) {
        const cp = ch.codePointAt(0) ?? 0;
        out.push(cp >= 0xd800 && cp <= 0xdfff ? 0xfffd : cp);
    }
    return out;
}

/** Encode text as UTF-32 bytes. */
export function encodeUtf32(text: string, endianness: Endianness = "be", bom = false): number[] {
    const bytes: number[] = [];
    if (bom) {
        if (endianness === "be") bytes.push(0x00, 0x00, 0xfe, 0xff);
        else bytes.push(0xff, 0xfe, 0x00, 0x00);
    }
    for (const cp of scalarCodePoints(text)) {
        if (endianness === "be") bytes.push((cp >>> 24) & 0xff, (cp >>> 16) & 0xff, (cp >>> 8) & 0xff, cp & 0xff);
        else bytes.push(cp & 0xff, (cp >>> 8) & 0xff, (cp >>> 16) & 0xff, (cp >>> 24) & 0xff);
    }
    return bytes;
}

/** Decode UTF-32 bytes, honoring a byte order mark and collecting invalid units. */
export function decodeUtf32(
    bytes: number[],
    endianness: Endianness = "be",
): { text: string; invalid: number[] } {
    let offset = 0;
    let order = endianness;
    if (bytes.length >= 4) {
        if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0xfe && bytes[3] === 0xff) {
            order = "be";
            offset = 4;
        } else if (bytes[0] === 0xff && bytes[1] === 0xfe && bytes[2] === 0x00 && bytes[3] === 0x00) {
            order = "le";
            offset = 4;
        }
    }
    const codePoints: number[] = [];
    const invalid: number[] = [];
    for (let i = offset; i + 3 < bytes.length; i += 4) {
        const b0 = bytes[i] as number;
        const b1 = bytes[i + 1] as number;
        const b2 = bytes[i + 2] as number;
        const b3 = bytes[i + 3] as number;
        const cp =
            order === "be"
                ? (((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0)
                : (((b3 << 24) | (b2 << 16) | (b1 << 8) | b0) >>> 0);
        if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) invalid.push(cp);
        else codePoints.push(cp);
    }
    return { text: String.fromCodePoint(...codePoints), invalid };
}

function textEntities(parts: Array<{ text: string; state: EntityState }>): VisualEntity[] {
    const out: VisualEntity[] = [];
    let index = 0;
    for (const part of parts) {
        for (const ch of part.text) {
            out.push({
                id: `char-${index}`,
                type: "character",
                label: ch,
                value: ch,
                state: part.state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            });
            index += 1;
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { text?: string; endianness?: Endianness; bom?: boolean } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "Hi 😀").slice(0, 8);
    const endianness: Endianness = task.endianness === "le" ? "le" : "be";
    const bom = task.bom !== false;
    const codePoints = scalarCodePoints(text);
    const bytes = encodeUtf32(text, endianness, bom);
    const decoded = decodeUtf32(bytes, endianness);
    const hex = bytes.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
    const unitHex = codePoints.map((cp) =>
        (endianness === "be" ? [(cp >>> 24) & 0xff, (cp >>> 16) & 0xff, (cp >>> 8) & 0xff, cp & 0xff] : [cp & 0xff, (cp >>> 8) & 0xff, (cp >>> 16) & 0xff, (cp >>> 24) & 0xff])
            .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
            .join(" "),
    );
    let step = 0;

    const frame = (description: string, line: number, activeUnit = -1): VisualFrame => {
        const parts: Array<{ text: string; state: EntityState }> = [
            { text: `bytes ${hex || "(none)"}   `, state: "idle" },
        ];
        unitHex.forEach((unit, index) => {
            const state: EntityState = index === activeUnit ? "comparing" : index < activeUnit ? "sorted" : "idle";
            parts.push({ text: `[${unit}] `, state });
        });
        parts.push({ text: ` text "${decoded.text}"`, state: "highlight" });
        return {
            stepNumber: step++,
            entities: textEntities(parts),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                endianness,
                bom,
                codePoints,
                bytesHex: hex,
                decoded: decoded.text,
                invalid: decoded.invalid,
                roundTrip: decoded.text === text,
            },
        };
    };

    yield frame(
        `Use ${endianness === "be" ? "big" : "little"}-endian order${bom ? " with a byte order mark" : " without a byte order mark"}.`,
        0,
    );
    yield frame(`Split ${JSON.stringify(text)} into ${codePoints.length} code point(s).`, 1);
    for (let i = 0; i < codePoints.length; i += 1) {
        const cp = codePoints[i] as number;
        yield frame(
            `U+${cp.toString(16).toUpperCase().padStart(4, "0")} becomes ${unitHex[i]} in 4 bytes.`,
            2,
            i,
        );
    }
    for (let i = 0; i < codePoints.length; i += 1) {
        const cp = codePoints[i] as number;
        yield frame(
            `Read ${unitHex[i]} back as U+${cp.toString(16).toUpperCase().padStart(4, "0")}.`,
            3,
            i,
        );
    }
    yield frame(
        decoded.invalid.length === 0
            ? "Every unit is a valid scalar value: none exceeds 10FFFF or lies in D800-DFFF."
            : `Rejected ${decoded.invalid.length} invalid unit(s).`,
        4,
    );
    yield frame(`Assemble the code points into "${decoded.text}".`, 5);
    yield frame(`Done: ${bytes.length} byte(s), round trip ${decoded.text === text ? "matches" : "differs"}.`, 6);
}

const module: AlgorithmModule = {
    id: "utf32-encoding",
    name: "UTF-32 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hi 😀", endianness: "be", bom: true },
    visualType: "text",
    run,
    pseudocode: [
        "choose the byte order and optionally write a byte order mark",
        "split the text into Unicode code points",
        "for each code point write its 32-bit value in the chosen byte order",
        "read each 4-byte unit back as a 32-bit value",
        "reject values above 10FFFF or inside the surrogate range D800-DFFF",
        "assemble the accepted code points back into text",
        "done: return the encoded bytes and the decoded text",
    ],
    education: {
        intuition:
            "UTF-32 trades space for simplicity: every code point occupies exactly one 32-bit unit, so the i-th character starts at byte 4i and no variable-length parsing is needed. It is the natural internal representation for code that indexes characters constantly, but it is a poor choice for storage or transmission because ASCII text grows fourfold.",
        invariants: [
            "Every 4-byte unit holds exactly one Unicode scalar value.",
            "A valid scalar value is at most 10FFFF and is never in the surrogate range D800-DFFF.",
            "Swapping the byte order of the whole stream maps big-endian units to little-endian units and back.",
            "An optional byte order mark, if present, is the first unit and identifies the order.",
        ],
        correctness:
            "For each code point c, encoding writes the four bytes of c in the chosen order, and decoding reads them back in the same order, reconstructing c exactly. String iteration yields scalar values, with unpaired surrogates replaced by U+FFFD, so every encoded unit is valid. The decoder accepts only c <= 10FFFF outside D800-DFFF, which is precisely the set of scalar values that String.fromCodePoint can represent, so decode(encode(s)) = s.",
        complexityRationale:
            "Each code point is written or read once with a constant number of shifts and masks, so time is linear. The output is exactly four bytes per code point, so space is linear as well.",
        uses: [
            "Internal APIs that need constant-time character indexing",
            "Interchange with systems or languages that use UCS-4 natively",
            "Teaching endianness, byte order marks, and surrogate ranges",
        ],
        references: [
            "The Unicode Consortium, The Unicode Standard, Chapter 3: Conformance",
            "ISO/IEC 10646: Universal Coded Character Set (UCS)",
            "Yergeau, RFC 3629: UTF-8, a transformation format of ISO 10646 (2003)",
        ],
        workedExample:
            'For "A" the code point is U+0041, so big-endian UTF-32 is 00 00 00 41 and little-endian is 41 00 00 00. For the emoji 😀 (U+1F600) the big-endian unit is 00 01 F6 00.',
    },
};

export default module;

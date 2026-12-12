/**
 * bech32-address.ts - Bech32 Checksum Encoding (BIP-173)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bech32 packs a human-readable prefix and binary payload into a compact,
 * case-insensitive string with a strong BCH checksum. The payload is regrouped
 * from 8-bit bytes into 5-bit values, the prefix is expanded into high bits, a
 * zero, and low bits, and a polynomial over GF(32) folds the whole sequence.
 * Six check symbols make the residue equal to one, which lets a decoder detect
 * up to four character errors and locate the prefix and payload again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n payload bytes plus the prefix length
 *   Space: O(n) for the grouped symbols and the encoded characters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each character of the encoded string is one entity.
 *   - The prefix, separator, payload, and checksum carry different metadata.
 *   - The checksum characters start unknown and are filled in as they are
 *     computed; the final frame marks every character as verified.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

interface Bech32Input {
    hrp?: string;
    bytes?: number[];
}

const defaultHrp = "bc";
const defaultBytes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** The BCH checksum residue over a sequence of 5-bit values. */
function polymod(values: number[]): number {
    let checksum = 1;
    for (const value of values) {
        const top = checksum >>> 25;
        checksum = (((checksum & 0x1ffffff) << 5) ^ value) >>> 0;
        for (let bit = 0; bit < 5; bit += 1) {
            if (((top >>> bit) & 1) === 1) {
                checksum = (checksum ^ GENERATOR[bit]!) >>> 0;
            }
        }
    }
    return checksum >>> 0;
}

/** Split the prefix into its high bits, a zero, and its low bits. */
function hrpExpand(hrp: string): number[] {
    const high = [...hrp].map((character) => character.charCodeAt(0) >> 5);
    const low = [...hrp].map((character) => character.charCodeAt(0) & 31);
    return [...high, 0, ...low];
}

/** Regroup 8-bit bytes into 5-bit symbols, padding the last group. */
function toFiveBit(bytes: number[]): number[] {
    const groups: number[] = [];
    let accumulator = 0;
    let bits = 0;
    for (const byte of bytes) {
        accumulator = (accumulator << 8) | (byte & 0xff);
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            groups.push((accumulator >>> bits) & 31);
        }
    }
    if (bits > 0) {
        groups.push((accumulator << (5 - bits)) & 31);
    }
    return groups;
}

/** Six checksum symbols that make the final residue equal to one. */
function checksumSymbols(hrp: string, data: number[]): number[] {
    const residue = polymod([...hrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0]) ^ 1;
    return Array.from({ length: 6 }, (_, index) => (residue >>> (5 * (5 - index))) & 31);
}

/** Map 5-bit values to bech32 characters. */
function toCharacters(groups: number[]): string[] {
    return groups.map((group) => CHARSET[group] ?? "?");
}

/** Recompute the residue of a full encoded string and report validity. */
function verify(text: string): boolean {
    const separator = text.lastIndexOf("1");
    if (separator < 1 || separator + 7 > text.length) {
        return false;
    }
    if (text !== text.toLowerCase() && text !== text.toUpperCase()) {
        return false;
    }
    const lower = text.toLowerCase();
    const hrp = lower.slice(0, separator);
    const values: number[] = [];
    for (const character of lower.slice(separator + 1)) {
        const value = CHARSET.indexOf(character);
        if (value < 0) {
            return false;
        }
        values.push(value);
    }
    return polymod([...hrpExpand(hrp), ...values]) === 1;
}

/** Build one character entity per position of the displayed string. */
function makeChars(
    hrp: string,
    dataChars: string[],
    checksumChars: string[],
    dataState: EntityState,
    checksumState: EntityState,
): VisualEntity[] {
    const characters: Array<{ char: string; role: string; index: number }> = [
        ...[...hrp].map((char, index) => ({ char, role: "prefix", index })),
        { char: "1", role: "separator", index: hrp.length },
        ...dataChars.map((char, index) => ({ char, role: "payload", index })),
        ...checksumChars.map((char, index) => ({ char, role: "checksum", index })),
    ];
    return characters.map((entry, position) => ({
        id: `char-${position}`,
        type: "character" as const,
        label: entry.char,
        value: entry.char,
        state:
            entry.role === "checksum"
                ? checksumState
                : entry.role === "payload"
                  ? dataState
                  : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { position, role: entry.role, index: entry.index },
    }));
}

/** The bech32 encoder and verifier generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Bech32Input | null) ?? {};
    const hrp =
        typeof task.hrp === "string" && /^[a-z0-9]{1,10}$/i.test(task.hrp)
            ? task.hrp.toLowerCase()
            : defaultHrp;
    const bytes =
        Array.isArray(task.bytes) && task.bytes.length > 0
            ? task.bytes.map((byte) => Math.max(0, Math.min(255, Math.floor(Number(byte)) || 0)))
            : [...defaultBytes];
    const data = toFiveBit(bytes);
    const expanded = hrpExpand(hrp);
    const dataChars = toCharacters(data);
    const unknown = Array.from({ length: 6 }, () => "?");
    let step = 0;
    const base = {
        hrp,
        bytes: bytes.join(","),
        data: data.join(","),
        expanded: expanded.join(","),
        checksum: "",
        address: "",
        valid: false,
        done: false,
    };

    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, unknown, "visited", "idle"),
        edges: [],
        description: `Bech32 encodes prefix "${hrp}" and ${bytes.length} payload byte(s); the six checksum symbols are still unknown.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, unknown, "comparing", "idle"),
        edges: [],
        description: `Regroup ${bytes.length} byte(s) into ${data.length} five-bit symbol(s): [${data.join(", ")}].`,
        codeLineNumber: 1,
        layout: "text",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, unknown, "visited", "idle"),
        edges: [],
        description: `Expand the prefix into [${expanded.join(", ")}]: high bits, a zero, then low bits.`,
        codeLineNumber: 2,
        layout: "text",
        meta: { ...base },
    };

    let residue = 1;
    for (const value of [...expanded, ...data]) {
        const top = residue >>> 25;
        residue = (((residue & 0x1ffffff) << 5) ^ value) >>> 0;
        for (let bit = 0; bit < 5; bit += 1) {
            if (((top >>> bit) & 1) === 1) {
                residue = (residue ^ GENERATOR[bit]!) >>> 0;
            }
        }
    }
    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, unknown, "sorted", "idle"),
        edges: [],
        description: `Fold the prefix expansion and payload through the BCH polynomial; running residue ${residue}.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { ...base, residue },
    };

    for (let pad = 0; pad < 6; pad += 1) {
        const top = residue >>> 25;
        residue = (((residue & 0x1ffffff) << 5) ^ 0) >>> 0;
        for (let bit = 0; bit < 5; bit += 1) {
            if (((top >>> bit) & 1) === 1) {
                residue = (residue ^ GENERATOR[bit]!) >>> 0;
            }
        }
    }
    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, unknown, "sorted", "comparing"),
        edges: [],
        description: `Append six zero symbols to finish the fold; residue ${residue}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { ...base, residue },
    };

    const checksum = checksumSymbols(hrp, data);
    const checksumChars = toCharacters(checksum);
    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, checksumChars, "sorted", "comparing"),
        edges: [],
        description: `XOR the residue with one and split it into the six checksum groups [${checksum.join(", ")}].`,
        codeLineNumber: 5,
        layout: "text",
        meta: { ...base, checksum: checksum.join(","), residue },
    };

    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, checksumChars, "sorted", "comparing"),
        edges: [],
        description: `Map every 5-bit group through the bech32 alphabet to get "${checksumChars.join("")}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: { ...base, checksum: checksum.join(",") },
    };

    const address = `${hrp}1${dataChars.join("")}${checksumChars.join("")}`;
    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, checksumChars, "sorted", "sorted"),
        edges: [],
        description: `Join prefix, separator, payload, and checksum into "${address}".`,
        codeLineNumber: 7,
        layout: "text",
        meta: { ...base, checksum: checksum.join(","), address },
    };

    const valid = verify(address);
    yield {
        stepNumber: step++,
        entities: makeChars(hrp, dataChars, checksumChars, "sorted", valid ? "sorted" : "error"),
        edges: [],
        description: `Recompute the polynomial over the whole string: residue ${polymod([...hrpExpand(hrp), ...data, ...checksum])}, so verification ${valid ? "succeeds" : "fails"}.`,
        codeLineNumber: 8,
        layout: "text",
        meta: { ...base, checksum: checksum.join(","), address, valid },
    };

    yield {
        stepNumber: step,
        entities: makeChars(hrp, dataChars, checksumChars, "sorted", "sorted"),
        edges: [],
        description: `Done: "${address}" carries prefix ${hrp}, ${data.length} payload symbol(s), and a verified six-symbol checksum.`,
        codeLineNumber: 9,
        layout: "text",
        meta: { ...base, checksum: checksum.join(","), address, valid, done: true },
    };
}

/** The bech32 module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A bech32 string is a readable label followed by a separator and a run of base-32 characters. The last six characters are a checksum chosen so that a polynomial over all the characters evaluates to one. Change one character and the polynomial almost certainly changes, so a decoder can reject typos before using the payload.",
        invariants: [
            "Every character after the separator belongs to the 32-character bech32 alphabet.",
            "The prefix is expanded as high bits, a zero, and low bits before folding.",
            "A valid string has polynomial residue exactly one.",
            "Regrouping bytes into 5-bit symbols preserves every input bit, with zero padding at the end.",
        ],
        correctness:
            "The checksum is the six-symbol value that makes the residue one, computed by folding the expanded prefix and payload and then XORing the result with one. Verification folds the same sequence plus the transmitted checksum and compares the result with one. Because the polynomial is linear over GF(32), any single-character substitution changes the residue by a nonzero multiple of a nonzero power of the field element, and the BCH distance of the generator detects up to four such errors. The payload is recovered by reversing the 5-bit regrouping.",
        complexityRationale:
            "Each payload byte and each prefix character is visited a constant number of times, so encoding and verification are O(n) for n payload bytes. The grouped symbols and the output characters are each O(n), giving O(n) space.",
        uses: [
            "Bitcoin segwit addresses and Lightning invoices",
            "Human-readable identifiers where typos must be rejected",
            "Any checksummed payload that must survive case-insensitive copying",
        ],
        references: [
            "Wuille, Das, and Stanish, Base32 address format for count-based witnesses (BIP-173), 2017",
            "Bos, Chaum, and others, Bech32 and Bech32m specification, Bitcoin Improvement Proposals",
        ],
        workedExample:
            "The prefix bc expands to the numeric sequence for b and c separated by a zero. Payload bytes 0 through 9 regroup into sixteen 5-bit symbols. Folding the expansion and symbols gives a residue, six more zero folds finish it, and XOR with one produces six checksum groups. Joining everything yields a string whose recomputed residue is one; flipping any single character makes it different from one.",
    },
    id: "bech32-address",
    name: "Bech32 Address Checksum",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { hrp: defaultHrp, bytes: defaultBytes },
    visualType: "text",
    run,
    pseudocode: [
        "start from the human-readable prefix and the payload bytes",
        "convert the payload from 8-bit bytes to 5-bit groups",
        "expand the prefix into high bits, a zero, and low bits",
        "run the BCH polynomial over the expansion and the data groups",
        "append six zero groups while folding the polynomial",
        "xor the residue with one to get the six checksum groups",
        "map every 5-bit group through the bech32 character set",
        "join prefix, separator, data, and checksum",
        "verify by recomputing the polynomial and requiring the residue one",
        "done: report the encoded address and the verification verdict",
    ],
};

export default module;

/**
 * hotp-totp.ts - HMAC-Based and Time-Based One-Time Passwords
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HOTP turns a shared secret and a moving counter into a short decimal code.
 * It computes HMAC-SHA1 over the eight-byte counter, reads a nibble of the last
 * digest byte as an offset, extracts four bytes there with the top bit masked,
 * and reduces modulo ten to the number of digits. TOTP is the same construction
 * with the counter derived from the clock: floor(unix time / period). A verifier
 * accepts a code only for a counter inside a small drift window.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) for an L-byte secret, with a constant number of hash blocks
 *   Space: O(1) beyond the fixed-size hash state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is the eight counter bytes, row one the twenty digest bytes,
 *     row two the four dynamically selected bytes, row three the decimal code.
 *   - The row being produced is yellow; finished bytes are green.
 *   - meta carries the counter, code, and whether the TOTP counter was used.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface OtpInput {
    secret?: string;
    counter?: number;
    digits?: number;
    period?: number;
    unixTime?: number;
}

interface OtpState {
    counterBytes: number[];
    digest: number[];
    selected: number[];
    digits: string;
}

const defaultSecret = "12345678901234567890";

function rotateLeft(value: number, shift: number): number {
    return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

/** SHA-1 over an array of bytes, returning twenty digest bytes. */
function sha1(bytes: number[]): number[] {
    const message = [...bytes];
    const bitLength = message.length * 8;
    message.push(0x80);
    while (message.length % 64 !== 56) {
        message.push(0);
    }
    const high = Math.floor(bitLength / 4294967296) >>> 0;
    const low = bitLength >>> 0;
    for (const word of [high, low]) {
        message.push((word >>> 24) & 0xff, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff);
    }

    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    let h4 = 0xc3d2e1f0;

    for (let block = 0; block < message.length; block += 64) {
        const words = new Array<number>(80).fill(0);
        for (let index = 0; index < 16; index += 1) {
            const base = block + index * 4;
            words[index] =
                ((message[base]! << 24) |
                    (message[base + 1]! << 16) |
                    (message[base + 2]! << 8) |
                    message[base + 3]!) >>>
                0;
        }
        for (let index = 16; index < 80; index += 1) {
            words[index] = rotateLeft(words[index - 3]! ^ words[index - 8]! ^ words[index - 14]! ^ words[index - 16]!, 1);
        }
        let a = h0;
        let b = h1;
        let c = h2;
        let d = h3;
        let e = h4;
        for (let index = 0; index < 80; index += 1) {
            let f: number;
            let k: number;
            if (index < 20) {
                f = (b & c) | (~b & d);
                k = 0x5a827999;
            } else if (index < 40) {
                f = b ^ c ^ d;
                k = 0x6ed9eba1;
            } else if (index < 60) {
                f = (b & c) | (b & d) | (c & d);
                k = 0x8f1bbcdc;
            } else {
                f = b ^ c ^ d;
                k = 0xca62c1d6;
            }
            const temp = (rotateLeft(a, 5) + f + e + k + words[index]!) >>> 0;
            e = d;
            d = c;
            c = rotateLeft(b, 30);
            b = a;
            a = temp;
        }
        h0 = (h0 + a) >>> 0;
        h1 = (h1 + b) >>> 0;
        h2 = (h2 + c) >>> 0;
        h3 = (h3 + d) >>> 0;
        h4 = (h4 + e) >>> 0;
    }

    const digest: number[] = [];
    for (const word of [h0, h1, h2, h3, h4]) {
        digest.push((word >>> 24) & 0xff, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff);
    }
    return digest;
}

/** HMAC-SHA1 with the standard 64-byte block. */
function hmacSha1(key: number[], message: number[]): number[] {
    const block = key.length > 64 ? sha1(key) : [...key];
    while (block.length < 64) {
        block.push(0);
    }
    const inner = sha1([...block.map((byte) => byte ^ 0x36), ...message]);
    return sha1([...block.map((byte) => byte ^ 0x5c), ...inner]);
}

/** Eight big-endian bytes of a nonnegative safe integer. */
function counterBytes(counter: number): number[] {
    const value = Math.max(0, Math.floor(counter));
    const high = Math.floor(value / 4294967296) >>> 0;
    const low = value >>> 0;
    const bytes: number[] = [];
    for (const word of [high, low]) {
        bytes.push((word >>> 24) & 0xff, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff);
    }
    return bytes;
}

/** One HOTP code from an already computed HMAC digest. */
function truncate(digest: number[], digits: number): { offset: number; binary: number; code: string } {
    const offset = (digest[19] ?? 0) & 0x0f;
    const binary =
        (((digest[offset] ?? 0) & 0x7f) << 24) |
        (((digest[offset + 1] ?? 0) & 0xff) << 16) |
        (((digest[offset + 2] ?? 0) & 0xff) << 8) |
        ((digest[offset + 3] ?? 0) & 0xff);
    const code = String(binary % 10 ** digits).padStart(digits, "0");
    return { offset, binary: binary >>> 0, code };
}

/** One HOTP code for a secret string and counter. */
function hotp(secret: string, counter: number, digits: number): { digest: number[]; offset: number; binary: number; code: string } {
    const digest = hmacSha1([...secret].map((character) => character.charCodeAt(0) & 0xff), counterBytes(counter));
    return { digest, ...truncate(digest, digits) };
}

/** Hex byte label or a blank placeholder. */
function hex(byte: number | undefined): string {
    return byte === undefined ? "-" : byte.toString(16).padStart(2, "0");
}

/** Build the four-row display grid. */
function makeCells(state: OtpState, active: number, done: boolean): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 20; col += 1) {
            let label = "-";
            let value = 0;
            if (row === 0 && col < state.counterBytes.length) {
                label = hex(state.counterBytes[col]);
                value = state.counterBytes[col] ?? 0;
            } else if (row === 1 && col < state.digest.length) {
                label = hex(state.digest[col]);
                value = state.digest[col] ?? 0;
            } else if (row === 2) {
                const position = state.selected.indexOf(col);
                if (position >= 0) {
                    label = hex(state.digest[col]);
                    value = state.digest[col] ?? 0;
                }
            } else if (row === 3 && col < state.digits.length) {
                label = state.digits[col] ?? "-";
                value = Number(state.digits[col] ?? 0);
            }
            let entityState: EntityState = "idle";
            if (label !== "-") {
                entityState = done ? "sorted" : row === active ? "comparing" : row === 2 ? "pivot" : "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: row === 0 ? "counter" : row === 1 ? "digest" : row === 2 ? "selected" : "code" },
            });
        }
    }
    return cells;
}

/** The HOTP and TOTP generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OtpInput | null) ?? {};
    const secret = typeof task.secret === "string" && task.secret.length > 0 ? task.secret : defaultSecret;
    const digits = typeof task.digits === "number" ? Math.min(8, Math.max(6, Math.floor(task.digits))) : 6;
    const counter = typeof task.counter === "number" ? Math.max(0, Math.floor(task.counter)) : 1;
    const period = typeof task.period === "number" && task.period > 0 ? Math.floor(task.period) : 30;
    const unixTime = typeof task.unixTime === "number" ? task.unixTime : 59;
    const timeCounter = Math.floor(unixTime / period);
    const keyBytes = [...secret].map((character) => character.charCodeAt(0) & 0xff);
    const block = keyBytes.length > 64 ? sha1(keyBytes) : [...keyBytes];
    while (block.length < 64) {
        block.push(0);
    }
    const message = counterBytes(counter);
    const innerInput = [...block.map((byte) => byte ^ 0x36), ...message];
    const innerDigest = sha1(innerInput);
    const outerInput = [...block.map((byte) => byte ^ 0x5c), ...innerDigest];
    const digest = sha1(outerInput);
    const { offset, binary, code } = truncate(digest, digits);
    const timeResult = hotp(secret, timeCounter, digits);
    const selected = [offset, offset + 1, offset + 2, offset + 3];
    let step = 0;
    const base = {
        rows: 4,
        cols: 20,
        secretLength: secret.length,
        digits,
        counter,
        period,
        unixTime,
        timeCounter,
        code,
        timeCode: timeResult.code,
        offset,
        binary,
        keyHashed: keyBytes.length > 64,
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest: [], selected: [], digits: "" }, 0, false),
        edges: [],
        description: `HOTP with a ${secret.length}-byte secret and counter ${counter}; the counter occupies eight bytes.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest: [], selected: [], digits: "" }, 0, false),
        edges: [],
        description: keyBytes.length > 64
            ? `The secret is longer than one block, so hash it down to ${block.length} bytes first.`
            : `The secret fits in one 64-byte block, so it is used as the HMAC key without pre-hashing.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, keyBlock: block.length },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest: innerInput.slice(0, 20), selected: [], digits: "" }, 1, false),
        edges: [],
        description: "Pad the key to 64 bytes and XOR it with the inner pad 0x36 before the counter.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, innerLength: innerInput.length },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest: innerDigest, selected: [], digits: "" }, 1, false),
        edges: [],
        description: `Inner SHA-1 digest: ${innerDigest.slice(0, 6).map(hex).join(" ")} ...`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, innerDigest: innerDigest.map(hex).join("") },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest, selected: [], digits: "" }, 1, false),
        edges: [],
        description: `Outer SHA-1 over the 0x5c pad and the inner digest gives the 20-byte HMAC.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, hmac: digest.map(hex).join("") },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest, selected, digits: "" }, 2, false),
        edges: [],
        description: `The low nibble of the last digest byte is ${offset}, so the four selected bytes start there.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, selected: selected.join(",") },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest, selected, digits: "" }, 2, false),
        edges: [],
        description: `Mask the top bit and pack the four bytes into the 31-bit integer ${binary}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, selected: selected.join(",") },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: message, digest, selected, digits: code }, 3, false),
        edges: [],
        description: `${binary} modulo ten to the ${digits} is ${code}; zero-pad to the requested width.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells({ counterBytes: counterBytes(timeCounter), digest, selected, digits: code }, 0, false),
        edges: [],
        description: `TOTP uses the same HOTP core with counter floor(${unixTime} / ${period}) = ${timeCounter}, which yields ${timeResult.code}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step,
        entities: makeCells({ counterBytes: counterBytes(timeCounter), digest, selected, digits: code }, -1, true),
        edges: [],
        description: `Done: counter ${counter} gives ${code}, and time ${unixTime} gives counter ${timeCounter} with code ${timeResult.code}.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { ...base, done: true },
    };
}

/** The HOTP and TOTP module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Both sides share a secret and a counter. Hash the counter with the secret, select a few bytes from the digest, and turn them into a short number. Anyone who knows the secret can reproduce the number, but an eavesdropper who sees it learns almost nothing about the next one. For time-based codes the counter is simply the current time divided by a thirty-second period.",
        invariants: [
            "The same secret and counter always produce the same code.",
            "The counter is eight big-endian bytes in the HMAC message.",
            "The selected offset comes from the low nibble of the final digest byte.",
            "The extracted 31-bit value ignores the top bit, keeping it positive.",
        ],
        correctness:
            "HMAC-SHA1 is a deterministic keyed function of the counter, so both the token and the verifier compute the same twenty-byte digest. Dynamic truncation is a fixed function of that digest, and the modulo reduction is fixed as well, so the codes match exactly. TOTP substitutes floor(time / period) for the counter, which is why the two algorithms agree whenever the TOTP counter equals the HOTP counter. Security rests on the secret staying private and each counter being accepted only once.",
        complexityRationale:
            "SHA-1 processes the key, counter, and fixed padding in a constant number of 64-byte blocks, with the key costing O(L) for L bytes. Only five working words plus the small message schedule are kept, so extra space is O(1).",
        uses: [
            "Two-factor authentication tokens and authenticator apps",
            "Hardware security keys with counter-based one-time passwords",
            "One-time passwords delivered over a separate channel",
        ],
        references: [
            "M'Raihi, Bellare, Hoornaert, Nyden, and Oran, HOTP: An HMAC-Based One-Time Password Algorithm (RFC 4226), 2005",
            "M'Raihi, Machani, Pei, and Rydell, TOTP: Time-Based One-Time Password Algorithm (RFC 6238), 2011",
            "NIST FIPS 180-4, Secure Hash Standard",
        ],
        workedExample:
            "With secret 12345678901234567890 and counter 1, HMAC-SHA1 gives a twenty-byte digest. The last byte's low nibble picks an offset, four bytes there pack into a 31-bit integer, and the integer modulo one million is 287082. At unix time 59 with a thirty-second period the TOTP counter is also 1, so the time-based code matches.",
    },
    id: "hotp-totp",
    name: "HOTP / TOTP One-Time Passwords",
    category: "cryptography-security",
    complexity: { time: "O(L)", space: "O(1)" },
    defaultInput: { secret: defaultSecret, counter: 1, digits: 6, period: 30, unixTime: 59 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from the shared secret and the moving counter",
        "if the secret is longer than the hash block, hash it first",
        "pad the key to the block size and XOR with the inner pad",
        "hash the inner pad, the counter, and the message",
        "XOR the padded key with the outer pad and hash again",
        "read the low nibble of the last digest byte as the offset",
        "take four digest bytes there and mask the top bit",
        "reduce modulo ten to the number of digits and zero-pad",
        "for time-based codes derive the counter from the clock and period",
        "done: report the one-time code and the counter used",
    ],
};

export default module;

/**
 * honey-encryption.ts - Honey Encryption (Toy Model)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Honey encryption makes a wrong decryption key produce a plausible message
 * instead of garbage. The message space here is the set of four-digit PINs.
 * The key for a PIN is derived from the PIN itself, and the keystream is added
 * digit by digit modulo ten. A guesser who tries any other PIN derives a
 * different keystream and subtracts it, landing on another four-digit PIN.
 * Every wrong guess therefore looks like a valid secret, which removes the
 * error signal an attacker would normally use to filter guesses.
 *
 * This is a teaching model with a tiny key space. It makes no security claim.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d) for a d-digit message
 *   Space: O(d) for the digits and keystream
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the current four-digit value (message, stream, or candidate).
 *   - Metadata carries the ciphertext, the keystream, and every candidate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DIGITS = 4;

/** A small avalanche mix used by the toy key derivation. */
function mix32(value: number): number {
    let h = value >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
}

/** Derive a 32-bit seed from a PIN. */
export function pinSeed(pin: number): number {
    const text = String(Math.abs(Math.floor(pin)) % 10000).padStart(DIGITS, "0");
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
    }
    return mix32(h ^ 0x9e3779b9);
}

/** Expand a seed into decimal keystream digits with xorshift32. */
export function keystream(seed: number, length: number): number[] {
    let state = seed === 0 ? 0x9e3779b9 : seed;
    const out: number[] = [];
    for (let i = 0; i < length; i += 1) {
        state ^= state << 13;
        state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        out.push(state % 10);
    }
    return out;
}

/** The decimal digits of a PIN, most significant first. */
export function pinDigits(pin: number): number[] {
    return String(Math.abs(Math.floor(pin)) % 10000)
        .padStart(DIGITS, "0")
        .split("")
        .map(Number);
}

/** Encrypt a PIN under its own derived keystream. */
export function encryptPin(pin: number): number[] {
    const digits = pinDigits(pin);
    const stream = keystream(pinSeed(pin), DIGITS);
    return digits.map((digit, index) => (digit + (stream[index] ?? 0)) % 10);
}

/** Decrypt a ciphertext with a guessed PIN, always returning four digits. */
export function decryptPin(ciphertext: number[], guess: number): number {
    const stream = keystream(pinSeed(guess), DIGITS);
    let value = 0;
    for (let i = 0; i < DIGITS; i += 1) {
        const digit = (((ciphertext[i] ?? 0) - (stream[i] ?? 0)) % 10 + 10) % 10;
        value = value * 10 + digit;
    }
    return value;
}

/** Bars for a four-digit value. */
function makeBars(digits: number[], state: EntityState = "idle"): VisualEntity[] {
    return digits.map((digit, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(digit),
        value: digit,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The honey encryption generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pin?: number; wrongGuesses?: number[] } | null) ?? {};
    const pin = typeof task.pin === "number" ? Math.abs(Math.floor(task.pin)) % 10000 : 4271;
    const wrong =
        Array.isArray(task.wrongGuesses) && task.wrongGuesses.length > 0
            ? task.wrongGuesses.slice(0, 4).map((value) => Math.abs(Math.floor(Number(value))) % 10000)
            : [0, 1111, 9999];
    const digits = pinDigits(pin);
    const stream = keystream(pinSeed(pin), DIGITS);
    const ciphertext = encryptPin(pin);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(digits),
        edges: [],
        description: `The secret is a four-digit PIN drawn from the uniform space of ten thousand values.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, candidate: "", candidates: [] as string[], phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(stream, "comparing"),
        edges: [],
        description: `The PIN derives its own keystream ${stream.join("")} through the toy key derivation.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, candidate: "", candidates: [] as string[], phase: "key" },
    };
    step += 1;

    for (let i = 0; i < DIGITS; i += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(ciphertext, "active"),
            edges: [],
            description: `Digit ${i}: (${digits[i]} + ${stream[i]}) mod 10 = ${ciphertext[i]} joins the ciphertext.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, candidate: "", candidates: [] as string[], phase: "encrypt" },
        };
        step += 1;
    }

    const candidates: string[] = [];
    for (const guess of wrong) {
        const guessStream = keystream(pinSeed(guess), DIGITS);
        yield {
            stepNumber: step,
            entities: makeBars(guessStream, "comparing"),
            edges: [],
            description: `An attacker guesses ${String(guess).padStart(4, "0")} and derives its own stream ${guessStream.join("")}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, guess, candidate: "", candidates: candidates.slice(), phase: "guess" },
        };
        step += 1;
        const candidate = decryptPin(ciphertext, guess);
        candidates.push(String(candidate).padStart(4, "0"));
        yield {
            stepNumber: step,
            entities: makeBars(pinDigits(candidate), "active"),
            edges: [],
            description: `Subtracting the guessed stream yields the candidate ${String(candidate).padStart(4, "0")}, which is a perfectly well-formed PIN.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, guess, candidate: String(candidate).padStart(4, "0"), candidates: candidates.slice(), phase: "candidate" },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(pinDigits(candidate), "visited"),
            edges: [],
            description: `No parity, padding, or range check rejects ${String(candidate).padStart(4, "0")}, so the guesser learns nothing.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, guess, candidate: String(candidate).padStart(4, "0"), candidates: candidates.slice(), phase: "plausible" },
        };
        step += 1;
    }

    const recovered = decryptPin(ciphertext, pin);
    yield {
        stepNumber: step,
        entities: makeBars(pinDigits(recovered), "sorted"),
        edges: [],
        description: `The true PIN ${digits.join("")} decrypts the ciphertext back to ${String(recovered).padStart(4, "0")}; only the holder can tell which candidate is real.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { pin: digits.join(""), ciphertext: ciphertext.join(""), keystream: stream, candidate: String(recovered).padStart(4, "0"), candidates: [...candidates, String(recovered).padStart(4, "0")], phase: "done" },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ordinary encryption hands a guesser a clear signal: the wrong key produces random bytes, which fail padding and format checks. Honey encryption removes that signal. The key is tied to the message, and decryption always maps to a member of the message space. A wrong guess produces another believable secret, so the attacker cannot tell a hit from a miss without outside knowledge.",
        invariants: [
            "Every decryption, under any key, yields a four-digit PIN.",
            "The ciphertext length equals the message length.",
            "The true PIN always decrypts to itself.",
            "A wrong PIN produces a candidate drawn from the same message space.",
        ],
        correctness:
            "Encryption adds a keystream derived from the true PIN, digitwise modulo ten. Decryption subtracts the keystream derived from the guessed PIN. With the correct guess the two streams cancel and the message returns. With any other guess the result is still four decimal digits, because subtraction modulo ten is closed on the digits. The distribution of candidates over all guesses is therefore spread across the message space instead of collapsing to one error value. The companion test enumerates every guess and checks the round trip and the candidate properties.",
        complexityRationale:
            "Deriving the seed hashes the four PIN characters, and the keystream and digit arithmetic touch each digit once, so both encryption and decryption are linear in the message length. Only the digits, the stream, and the candidate list are stored.",
        uses: [
            "Password-based encryption where the password space is guessable",
            "Protecting low-entropy secrets such as PINs and answers to security questions",
            "Teaching why decryption failures leak information",
        ],
        references: [
            "Juels and Ristenpart, Honey Encryption: Security Beyond the Brute-Force Bound, 2014",
            "Rogaway and Shrimpton, Deterministic Authenticated Encryption, 2006",
        ],
        workedExample:
            "Take the PIN 4271. Its keystream is added digitwise to give a ciphertext. A guesser who tries 0000 subtracts a different stream and obtains some other four-digit value, say 8344. Trying 1111 yields yet another valid PIN. All of these look equally like secrets, so the attacker can only succeed by checking each candidate against knowledge of the real world.",
    },
    id: "honey-encryption",
    name: "Honey Encryption (Toy Model)",
    category: "cryptography-security",
    complexity: { time: "O(d)", space: "O(d)" },
    defaultInput: { pin: 4271, wrongGuesses: [0, 1111, 9999] },
    visualType: "array",
    run,
    pseudocode: [
        "choose the message distribution over four-digit PINs",
        "derive the keystream from the secret PIN",
        "add the keystream digit by digit modulo ten to form the ciphertext",
        "an attacker guesses a key and derives its own stream",
        "subtract the guessed stream to obtain a candidate PIN",
        "every wrong guess still yields a valid PIN, so nothing is revealed",
        "done: decrypt with the true PIN to recover the message",
    ],
};

export default module;

/**
 * hadamard-code.ts - Hadamard Code
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hadamard code turns 4 message bits into 16 code bits: bit i of the
 * codeword is the parity of the bitwise AND of the message and i. Equivalently,
 * the 16 codewords are the rows of a 16 x 16 Hadamard matrix written in +/-1
 * form, which is why every pair of codewords differs in exactly 8 positions.
 * A minimum distance of 8 means that up to 3 flipped bits can always be
 * corrected: the original codeword is the unique one within distance 3.
 *
 * Decoding compares the received word against every codeword and keeps the
 * one with the most agreeing positions, breaking ties by the smaller message.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^k * n) = O(16 * 16) per decoded word for k = 4, n = 16
 *   Space: O(2^k + n) for the codeword table and the received word
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the 16 transmitted bits; error positions turn RED.
 *   - Row 1 holds the 16 candidate messages labeled m:agreement.
 *   - The best candidate is GREEN (sorted); the current candidate is YELLOW.
 *   - meta carries the codeword, the received word, the agreements, and the
 *     decoded message.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every codeword has even weight and any two differ in 8 positions.
 *   - Agreement with a codeword plus Hamming distance equals 16.
 *   - Every error pattern of weight at most 3 decodes to the original message.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Case {
    message: number;
    errors: number[];
}

interface Task {
    cases: Case[];
}

const DEFAULT_CASES: Case[] = [
    { message: 3, errors: [] },
    { message: 7, errors: [1, 4] },
    { message: 12, errors: [0, 2, 5] },
];

const MESSAGE_BITS = 4;
const CODE_BITS = 1 << MESSAGE_BITS;

function cloneDefaults(): Case[] {
    return DEFAULT_CASES.map((item) => ({ message: item.message, errors: [...item.errors] }));
}

function normalize(input: unknown): Case[] {
    const task = (input as { cases?: unknown } | null) ?? {};
    if (!Array.isArray(task.cases)) return cloneDefaults();
    const cases: Case[] = [];
    for (const raw of task.cases as Array<{ message?: unknown; errors?: unknown }>) {
        if (!raw || typeof raw !== "object") continue;
        const message = Math.trunc(Number(raw.message));
        if (!Number.isFinite(message)) continue;
        const errors = Array.isArray(raw.errors)
            ? [...new Set(raw.errors.map(Number).filter((bit) => Number.isInteger(bit) && bit >= 0 && bit < CODE_BITS))]
            : [];
        cases.push({ message: ((message % CODE_BITS) + CODE_BITS) % CODE_BITS, errors });
    }
    return cases.length > 0 ? cases.slice(0, 6) : cloneDefaults();
}

function parity(value: number): number {
    let bit = value & 1;
    let rest = value >>> 1;
    while (rest > 0) {
        bit ^= rest & 1;
        rest >>>= 1;
    }
    return bit;
}

function encode(message: number): number[] {
    return Array.from({ length: CODE_BITS }, (_, index) => parity(message & index));
}

function agreements(received: number[], candidate: number): number {
    const codeword = encode(candidate);
    return codeword.reduce((sum, bit, index) => sum + (bit === received[index] ? 1 : 0), 0);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cases = normalize(input);
    let step = 0;
    let codeword: number[] = [];
    let received: number[] = [];
    let errorSet = new Set<number>();
    let agreement: number[] = [];
    let currentCandidate = -1;
    let best = -1;
    let decoded = -1;
    let message = -1;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let index = 0; index < CODE_BITS; index += 1) {
            const bit = received[index] ?? codeword[index] ?? 0;
            const state: EntityState = errorSet.has(index)
                ? "error"
                : index === currentCandidate
                  ? "comparing"
                  : received.length > 0
                    ? "sorted"
                    : "idle";
            entities.push({
                id: `bit-${index}`,
                type: "cell",
                label: String(bit),
                value: bit,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, sent: codeword[index] ?? 0, flipped: errorSet.has(index) },
            });
        }
        for (let candidate = 0; candidate < CODE_BITS; candidate += 1) {
            const value = agreement[candidate] ?? 0;
            const state: EntityState =
                candidate === best && best >= 0
                    ? "sorted"
                    : candidate === currentCandidate
                      ? "comparing"
                      : agreement.length > 0
                        ? "idle"
                        : "unvisited";
            entities.push({
                id: `cand-${candidate}`,
                type: "cell",
                label: `${candidate}:${value}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: candidate, candidate },
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                message,
                codeword: [...codeword],
                received: [...received],
                errors: [...errorSet].sort((a, b) => a - b),
                agreements: [...agreement],
                best,
                decoded,
                ...extra,
            },
        };
    };

    yield frame(`Read ${cases.length} case(s) of a 4-bit message plus error positions.`, 0);

    for (let c = 0; c < cases.length; c += 1) {
        const item = cases[c] as Case;
        message = item.message;
        errorSet = new Set(item.errors);
        agreement = [];
        best = -1;
        currentCandidate = -1;
        decoded = -1;

        const bits = Array.from({ length: MESSAGE_BITS }, (_, index) => (message >>> index) & 1);
        yield frame(`Case ${c}: message ${message} has bits ${bits.join("")}.`, 1, { caseIndex: c, bits });

        codeword = encode(message);
        received = [...codeword];
        yield frame(`Encode: c_i ← parity(${message} AND i) gives ${codeword.join("")}.`, 2);

        received = codeword.map((bit, index) => (errorSet.has(index) ? bit ^ 1 : bit));
        yield frame(
            errorSet.size > 0
                ? `Transmit and flip positions {${[...errorSet].sort((a, b) => a - b).join(", ")}}: received ${received.join("")}.`
                : `Transmit with no errors: received ${received.join("")}.`,
            3,
        );

        for (let candidate = 0; candidate < CODE_BITS; candidate += 1) {
            currentCandidate = candidate;
            agreement[candidate] = agreements(received, candidate);
            yield frame(`Candidate ${candidate} agrees with the received word in ${agreement[candidate]} position(s).`, 4);
        }

        best = 0;
        for (let candidate = 1; candidate < CODE_BITS; candidate += 1) {
            if ((agreement[candidate] ?? 0) > (agreement[best] ?? 0)) best = candidate;
        }
        currentCandidate = -1;
        yield frame(`The largest agreement is ${agreement[best]} at candidate ${best}.`, 5);

        decoded = best;
        yield frame(`Decode the word as message ${decoded}.`, 6);

        yield frame(
            decoded === message
                ? `Case ${c} decoded correctly as ${decoded}.`
                : `Case ${c} decoded as ${decoded}, not ${message}.`,
            7,
            { correct: decoded === message },
        );
    }
}

const module: AlgorithmModule = {
    id: "hadamard-code",
    name: "Hadamard Code",
    category: "information-theory",
    complexity: { time: "O(2^k*n)", space: "O(2^k+n)" },
    defaultInput: { cases: cloneDefaults() },
    visualType: "grid",
    run,
    pseudocode: [
        "read the 4-bit messages and the error positions per case",
        "expand a message m into its 4 message bits",
        "encode: for i = 0..15, c_i ← parity(m AND i)",
        "transmit c and flip every bit listed in the error positions",
        "for each candidate m', count agreements between parity(m' AND i) and the received bit",
        "pick the candidate with the most agreements; break ties by the smallest value",
        "the decoded message is the chosen candidate",
        "done: report each decoded message and whether it matches the original",
    ],
    education: {
        intuition:
            "The Hadamard code makes every message word radically different from every other: any two codewords disagree in half of their 16 positions. A few flipped bits move the received word only slightly, so the closest codeword is still the one that was sent. Decoding is just asking which candidate explains the most received bits.",
        invariants: [
            "Each codeword bit is the parity of the message AND the position index.",
            "Agreement with a candidate plus Hamming distance to it equals 16.",
            "Any two distinct codewords differ in exactly 8 positions.",
            "A tie in agreement is resolved toward the smaller candidate.",
        ],
        correctness:
            "For distinct messages m and m', parity(m AND i) and parity(m' AND i) differ exactly when i has an odd dot product with m XOR m'. Over the 16 indices, exactly half have that property for any nonzero vector, so the Hamming distance is 8. If at most 3 bits are flipped, the received word is within distance 3 of the sent codeword while every other codeword is at distance at least 8 - 3 = 5, so the sent codeword has strictly the largest agreement and is uniquely selected.",
        complexityRationale:
            "Encoding a candidate evaluates 16 parities. Decoding tries all 16 candidates, so it performs 16 * 16 bit comparisons. The codeword table has 2^k entries of n bits, and the received word has n bits, giving O(2^k + n) space.",
        uses: [
            "Error correction with simple correlation decoding",
            "Code-division multiple access spreading sequences",
            "Teaching coding bounds and the Plotkin construction",
            "Deriving the Walsh-Hadamard transform used in signal processing",
        ],
        references: [
            "R. W. Hamming, Error Detecting and Error Correcting Codes, Bell System Technical Journal 29 (1950)",
            "F. J. MacWilliams and N. J. A. Sloane, The Theory of Error-Correcting Codes, North-Holland (1977)",
            "T. K. Moon, Error Correction Coding: Mathematical Methods and Algorithms, Wiley (2005)",
        ],
        workedExample:
            "Message 3 (0011) encodes to parity(3 AND i) for i = 0..15, which is 0 for i = 0, 4, 8, 12 and 1 elsewhere. Flipping positions 1 and 4 gives a received word at distance 2 from that codeword. Every other codeword is at least 6 away, so the agreement count is 14 for message 3 and at most 10 for the rest, and the decoder returns 3.",
    },
};

export default module;

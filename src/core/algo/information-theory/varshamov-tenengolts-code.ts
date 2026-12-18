/**
 * varshamov-tenengolts-code.ts - Varshamov-Tenengolts Code
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Insertions and deletions shift every later symbol, so they defeat codes that
 * only correct substitutions. The Varshamov-Tenengolts (VT) code handles a
 * single deletion with a one-number checksum. For a binary word x of length n,
 *
 *   a(x) = sum_{i=1..n} i · x_i  (mod n + 1)
 *
 * and the code C_0 is every word with a(x) = 0. Appending r check bits, where
 * r = ceil(log2(n + 1)), always lets a data word reach residue 0. After one bit
 * is deleted from a codeword, the syndrome d = -a(y) (mod n + 1) together with
 * the suffix one-count S(p) pinpoints the missing bit:
 *
 *   reinsert bit b at position p  iff  S(p) + p · b = d  (mod n + 1)
 *
 * The VT code has minimum deletion distance two, so the corrected word is
 * unique, though the reported position may vary inside a run of equal bits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^r · n) to encode by trying check bits, O(n) to decode
 *   Space: O(n) for the word and the suffix counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per bit position, labeled with the bit value.
 *   - The bit being examined is YELLOW (comparing).
 *   - Kept bits are BLUE (visited); the deleted position is PINK (highlight).
 *   - meta carries the word, the checksum, the syndrome, and the recovery flag.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    n?: number;
    data?: number[];
    deletion?: number;
}

const DEFAULT_N = 10;
const DEFAULT_DATA = [1, 0, 1, 1, 0, 1];
const DEFAULT_DELETION = 4;

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const n = clampInt(task.n, DEFAULT_N, 2, 16);
    const r = Math.ceil(Math.log2(n + 1));
    const modulus = n + 1;
    const dataLength = Math.max(0, n - r);
    const rawData = Array.isArray(task.data) ? task.data : DEFAULT_DATA;
    const data = Array.from({ length: dataLength }, (_unused, index) =>
        Number(rawData[index] ?? 0) ? 1 : 0,
    );

    const checkPositions = Array.from({ length: r }, (_unused, bit) => 2 ** bit);
    const dataPositions = Array.from({ length: n }, (_unused, index) => index + 1).filter(
        (position) => !checkPositions.includes(position),
    );
    const word: number[] = new Array<number>(n).fill(0);
    for (let index = 0; index < dataLength; index += 1) {
        word[(dataPositions[index] as number) - 1] = data[index] ?? 0;
    }

    const checksum = (bits: number[]): number => {
        let sum = 0;
        for (let index = 0; index < bits.length; index += 1)
            sum += (index + 1) * (bits[index] ?? 0);
        return sum % modulus;
    };

    let step = 0;
    let active = -1;
    let deleted = -1;

    const frame = (
        bits: number[],
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = bits.map((bit, index) => {
            let state: EntityState = bit === 1 ? "visited" : "idle";
            if (index === active) state = "comparing";
            if (index === deleted) state = "highlight";
            return {
                id: `bit-${index}`,
                type: "cell" as const,
                label: String(bit),
                value: bit,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, position: index + 1 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 1,
                cols: bits.length,
                n,
                r,
                modulus,
                word: [...bits],
                checksum: checksum(bits),
                ...extra,
            },
        };
    };

    yield frame(word, `Read n = ${n} and ${dataLength} data bit(s): [${data.join(", ")}].`, 0);

    yield frame(
        word,
        `r = ceil(log2(${n} + 1)) = ${r}; the check bits sit at positions ${checkPositions.join(", ")} and the data bits fill the rest.`,
        1,
        { data },
    );

    const dataChecksum = checksum(word);
    const target = (modulus - dataChecksum) % modulus;
    for (let bit = 0; bit < r; bit += 1)
        word[(checkPositions[bit] as number) - 1] = (target >> bit) & 1;
    yield frame(
        word,
        `Write the data bits and compute their checksum ${dataChecksum} mod ${modulus}.`,
        2,
        {
            dataChecksum,
        },
    );
    yield frame(word, `The check bits must supply ${target} to reach 0 mod ${modulus}.`, 3, {
        target,
    });
    yield frame(
        word,
        `Set check bit j (weight 2^j) to bit j of ${target.toString(2).padStart(r, "0")}.`,
        4,
        {
            target,
        },
    );

    const codeword = [...word];
    yield frame(
        codeword,
        `Codeword x = [${codeword.join(", ")}] with a(x) = ${checksum(codeword)}.`,
        5,
    );

    const deletion = clampInt(task.deletion, DEFAULT_DELETION, 1, n);
    deleted = deletion - 1;
    const received = codeword.filter((_bit, index) => index !== deleted);
    yield frame(
        received,
        `Delete the bit at position ${deletion}: y has length ${received.length}.`,
        6,
        {
            deletion,
        },
    );

    const suffixCount = new Array<number>(n + 1).fill(0);
    for (let position = n - 1; position >= 1; position -= 1) {
        suffixCount[position] = (suffixCount[position + 1] ?? 0) + (received[position - 1] ?? 0);
    }

    const receivedChecksum = checksum(received);
    const syndrome = (modulus - receivedChecksum) % modulus;
    yield frame(received, `Syndrome d = -a(y) mod ${modulus} = ${syndrome}.`, 7, {
        receivedChecksum,
        syndrome,
    });

    let insertPosition = -1;
    let insertBit = -1;
    let solutions = 0;
    for (let position = 1; position <= n && solutions === 0; position += 1) {
        const suffix = suffixCount[position] ?? 0;
        for (const bit of [0, 1]) {
            active = position - 1;
            const residue = (suffix + position * bit) % modulus;
            yield frame(
                received,
                `Test p = ${position}, b = ${bit}: S(p) + p·b = ${suffix} + ${position}·${bit} = ${residue}.`,
                8,
                { position, bit, suffix, residue },
            );
            if (residue === syndrome) {
                insertPosition = position;
                insertBit = bit;
                solutions += 1;
                break;
            }
        }
    }
    active = -1;

    const recovered =
        insertPosition > 0
            ? [
                  ...received.slice(0, insertPosition - 1),
                  insertBit,
                  ...received.slice(insertPosition - 1),
              ]
            : [...received];
    const matches =
        recovered.length === codeword.length &&
        recovered.every((bit, index) => bit === codeword[index]);
    yield frame(
        recovered,
        matches
            ? `Done: reinsert ${insertBit} at position ${insertPosition} and recover the codeword exactly.`
            : `Done: recovery failed (${solutions} solution(s)); the received word is not a codeword with one deletion.`,
        9,
        { insertPosition, insertBit, matches },
    );
}

const module: AlgorithmModule = {
    id: "varshamov-tenengolts-code",
    name: "Varshamov-Tenengolts Code",
    category: "information-theory",
    complexity: { time: "O(2^r·n) encode, O(n) decode", space: "O(n)" },
    defaultInput: { n: DEFAULT_N, data: [...DEFAULT_DATA], deletion: DEFAULT_DELETION },
    visualType: "grid",
    run,
    pseudocode: [
        "read n and the data bits",
        "r <- ceil(log2(n + 1)); the check bits sit at positions 1, 2, 4, ..., 2^(r-1)",
        "write the data bits into the remaining positions",
        "c <- sum of i · x_i over the data bits, mod (n + 1)",
        "set the check bits to (n + 1 - c) mod (n + 1), which makes the checksum 0",
        "emit the codeword x",
        "delete one bit at a chosen position to obtain the received word y",
        "d <- -a(y) mod (n + 1), the syndrome",
        "for each insertion position p and bit b, test S(p) + p·b = d",
        "insert and done: report the recovered word and whether it equals x",
    ],
    education: {
        intuition:
            "A substitution damages one symbol in place, but a deletion shifts everything after it, so the receiver loses track of positions. The VT checksum weights each bit by its position, which turns a shift into a predictable change in the total. Knowing the checksum the codeword should have, and how many ones lie to the right of a candidate position, lets the decoder solve for the one missing bit.",
        invariants: [
            "Every codeword has checksum 0 mod (n + 1).",
            "The checksum of a received word differs from the codeword's by the suffix count plus the inserted position times the bit.",
            "The suffix count S(p) is non-increasing in p.",
            "At most one corrected word satisfies the syndrome equation for a valid single deletion.",
        ],
        correctness:
            "Inserting bit b at position p into y gives a(x) = a(y) + S(p) + p·b, because every bit at or after p shifts one position to the right and the new bit contributes p·b. Requiring a(x) = 0 yields the tested congruence. The VT code is known to have minimum deletion distance two, so two distinct codewords cannot both be one insertion away from the same y; hence the reconstructed word is the unique true one, even when several positions inside a run of zeros report the same word, and reinserting it restores x exactly. The encoder is correct because the check bits sit at positions 1, 2, 4, ..., 2^(r-1), whose subset sums are exactly every residue from 0 to 2^r - 1, and 2^r - 1 >= n since r = ceil(log2(n + 1)); some assignment therefore reaches 0.",
        complexityRationale:
            "Encoding tries up to 2^r check assignments, each costing a scan of n bits. Decoding builds the suffix counts in one pass and then tests at most 2n position-bit pairs, each in constant time after the precomputation, so it is linear in n. Only the word and the suffix array are stored.",
        uses: [
            "Correcting insertions and deletions in DNA data storage",
            "Synchronization errors in file transfers and nanopore reads",
            "Teaching asymmetric error correction beyond substitutions",
            "Building blocks for multiple-deletion codes",
        ],
        references: [
            "R. R. Varshamov and G. M. Tenengolts, A code that corrects single asymmetric errors, Avtomatika i Telemekhanika, 1965",
            "V. I. Levenshtein, Binary codes capable of correcting deletions, insertions, and reversals, Soviet Physics Doklady, 1966",
            "N. J. A. Sloane, On single-deletion-correcting codes, in Codes and Designs, Ohio State 2002",
        ],
        workedExample:
            "With n = 10 the modulus is 11 and r = 4, so six data bits plus four check bits form the codeword. If the codeword is deleted at position 4, the received word has length nine and some checksum c. The syndrome is (11 - c) mod 11. Scanning positions from 1, the suffix one-count S(p) drops by one whenever a 1 is passed, and the pair (p, b) that matches the syndrome is exactly the deleted bit, so reinserting it reproduces the original word.",
    },
};

export default module;

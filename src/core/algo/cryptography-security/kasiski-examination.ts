/**
 * kasiski-examination.ts - Kasiski Examination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kasiski examination estimates the key length of a polyalphabetic cipher
 * such as Vigenere. Identical plaintext fragments repeated under the same key
 * alignment produce identical ciphertext fragments, so repeated trigrams are
 * likely spaced by a multiple of the key length. The algorithm records every
 * repeated trigram, measures the gaps between its occurrences, and looks at
 * the greatest common divisor of those gaps. Candidate key lengths that divide
 * many gaps score well; the smallest strong candidate is reported.
 *
 * This is a heuristic, not a proof: coincidental repeats add noise, so the
 * result is a ranked guess rather than a certainty.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected for a message of n characters with a hash map
 *   Space: O(n) for the positions of every trigram
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per symbol of the normalized ciphertext.
 *   - The current trigram window is CYAN, earlier repeats are green.
 *   - Metadata carries the repeats, the gap list, the GCD, and the scores.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface KasiskiInput {
    text?: string;
}

const DEFAULT_TEXT =
    "ELQEHTGWPEZAZTBINGACDSHSEELQZNKCPCTELQBUPHMGUPHNOPVXAHUPJAFRDXMBQQSGBQELQGRNVQHZPWEOTPLURQPRGBQPVFVRZPPCNVXDSR";

/** Greatest common divisor of two non-negative integers. */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/** Divisors of a positive integer, ascending. */
function divisors(n: number): number[] {
    const out: number[] = [];
    for (let d = 1; d * d <= n; d += 1) {
        if (n % d === 0) {
            out.push(d);
            if (d !== n / d) out.push(n / d);
        }
    }
    return out.sort((a, b) => a - b);
}

function makeChars(
    chars: string[],
    windowStart: number,
    repeated: Set<number>,
): VisualEntity[] {
    return chars.map((ch, index) => {
        const inWindow = windowStart >= 0 && index >= windowStart && index < windowStart + 3;
        const state: EntityState = inWindow
            ? "active"
            : repeated.has(index)
              ? "sorted"
              : windowStart >= 0 && index < windowStart
                ? "visited"
                : "idle";
        return {
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KasiskiInput | null) ?? {};
    const raw = typeof task.text === "string" && task.text.length >= 4 ? task.text : DEFAULT_TEXT;
    const chars = [...raw.toUpperCase()];
    const n = chars.length;

    const positions = new Map<string, number[]>();
    const distances: number[] = [];
    const repeats: string[] = [];
    const repeated = new Set<number>();
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        windowStart: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeChars(chars, windowStart, repeated),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            length: n,
            repeats: repeats.join(" "),
            distances: [...distances],
            ...extra,
        },
    });

    yield emit(`Kasiski examination on ${n} characters; read trigrams and collect repeated gaps.`, 0, -1);

    for (let i = 0; i + 3 <= n; i += 1) {
        const trigram = chars.slice(i, i + 3).join("");
        const seen = positions.get(trigram) ?? [];
        if (seen.length === 0) {
            yield emit(`Position ${i}: trigram ${trigram} is new.`, 1, i);
        } else {
            const previous = seen[seen.length - 1] ?? 0;
            const gap = i - previous;
            repeated.add(previous);
            repeated.add(i);
            yield emit(
                `Position ${i}: trigram ${trigram} repeats from ${previous}; record the gap ${gap}.`,
                2,
                i,
                { trigram, previous, gap },
            );
            distances.push(gap);
            repeats.push(`${trigram}@${seen.join(",")},${i}`);
            yield emit(`Gap ${gap} appended to the distance list.`, 3, i, { trigram, gap });
        }
        seen.push(i);
        positions.set(trigram, seen);
    }

    yield emit(`Scan complete: ${distances.length} gap(s) collected.`, 4, -1);

    const overall = distances.length > 0 ? distances.reduce(gcd) : 0;
    yield emit(`The greatest common divisor of the gaps is ${overall}.`, 5, -1, { gcd: overall });

    const candidates = overall > 1 ? divisors(overall) : [1];
    let bestLength = 1;
    let bestScore = -1;
    const scores: string[] = [];
    for (const candidate of candidates) {
        const score = distances.filter((d) => d % candidate === 0).length;
        scores.push(`${candidate}:${score}`);
        if (candidate > 1 && score > bestScore) {
            bestScore = score;
            bestLength = candidate;
        }
    }
    yield emit(
        `Scoring divisors of ${overall}: ${scores.join(", ")}; the strongest length above one is ${bestLength}.`,
        6,
        -1,
        { gcd: overall, keyLength: bestLength },
    );

    yield emit(`Likely Vigenere key length: ${bestLength}.`, 7, -1, { gcd: overall, keyLength: bestLength });
}

const module: AlgorithmModule = {
    id: "kasiski-examination",
    name: "Kasiski Examination",
    category: "cryptography-security",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    education: {
        intuition:
            "In a polyalphabetic cipher the same plaintext letter encrypts differently depending on where it falls in the key. When a common word appears twice at positions separated by a multiple of the key length, both copies line up with the same key letters and produce the same ciphertext fragment. Finding those repeats and factoring the distances between them therefore leaks the key length before any key letter is known.",
        invariants: [
            "Every recorded gap is the difference between two occurrences of the same trigram.",
            "A gap caused by an aligned repeat is a multiple of the true key length.",
            "The GCD of the gaps is a multiple of any length that divides every gap.",
        ],
        correctness:
            "If the same trigram encrypts the same plaintext fragment under the same key alignment, the two positions differ by a multiple of the key length, so each such gap is divisible by the key length. The GCD of all gaps is therefore also divisible by the key length, and the key length appears among the divisors of the GCD. Coincidental trigram repeats only add gaps that need not be multiples, which is why the method ranks candidates by how many gaps each one divides instead of trusting a single number.",
        complexityRationale:
            "Each of the n positions reads a three-character trigram and performs one hash-map lookup, so the scan is linear in expectation. Storing the position list of every distinct trigram takes space proportional to n.",
        uses: [
            "Breaking classical polyalphabetic ciphers during cryptanalysis",
            "Teaching how repeated structure leaks information about keys",
            "Preprocessing before index-of-coincidence analysis",
        ],
        references: [
            "Kasiski, Die Geheimschriften und die Dechiffrir-Kunst, 1863",
            "Kahn, The Codebreakers, chapter on polyalphabetic cryptanalysis",
            "Wikipedia, Kasiski examination",
        ],
        workedExample:
            "If a repeated trigram occurs at positions 0 and 25 and again at 35 and 70, the gaps are 25, 10, 35, 5 and 25. Their GCD is 5, so a five-letter key such as LEMON explains every repeat, and divisors 5 and 25 both score well while 5 is the smallest strong candidate.",
    },
    pseudocode: [
        "start with the ciphertext and a trigram length of three",
        "scan every position and read the trigram starting there",
        "record each position where a trigram has been seen before",
        "for each repeated trigram compute the gaps between its positions",
        "collect all gaps into one distance list",
        "take the greatest common divisor of the distances",
        "score each key length by how many distances it divides",
        "done: report the best-scoring key length",
    ],
};

export default module;

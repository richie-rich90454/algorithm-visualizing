/**
 * slepian-wolf-coding.ts - Asymmetric Slepian-Wolf Coset Coding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two correlated sources X and Y need not be sent at their full rates when a
 * decoder sees one of them. Slepian and Wolf showed that X can be compressed
 * to H(X|Y) as long as the decoder knows Y. A practical scheme bins X by the
 * syndrome of a linear code: the encoder sends b = H X (mod 2), and the decoder
 * searches the bin {x' : H x' = b} for the word closest to its side
 * information Y. If the true X is the unique nearest member, decoding succeeds
 * with rate m/n, which approaches H(X|Y) for a good code.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * m * n) for exhaustive coset search
 *   Space: O(n) aside from the candidate list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows show the source X, the side information Y, the syndrome, and the
 *     chosen candidate with its Hamming distance.
 *   - The rate and the empirical conditional entropy are shown side by side.
 *   - The final frame reports whether decoding recovered X.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    x?: number[];
    y?: number[];
    matrix?: number[][];
}

const DEFAULT_MATRIX = [
    [1, 0, 1, 0, 1, 0],
    [0, 1, 1, 0, 0, 1],
    [1, 1, 0, 1, 0, 0],
    [0, 0, 1, 1, 1, 0],
];

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function syndromeOf(matrix: number[][], word: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, entry, j) => sum + entry * (word[j] ?? 0), 0) % 2);
}

function hamming(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + (value === (b[i] ?? 0) ? 0 : 1), 0);
}

function binaryEntropy(p: number): number {
    if (p <= 0 || p >= 1) return 0;
    return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const matrix =
        Array.isArray(task.matrix) &&
        task.matrix.length > 0 &&
        task.matrix.every((row) => Array.isArray(row))
            ? task.matrix.map((row) => row.map((value) => (Number(value) ? 1 : 0)))
            : DEFAULT_MATRIX;
    const rows = matrix.length;
    const n = Math.min(matrix[0]?.length ?? 0, 16);
    if (rows === 0 || n === 0) return;
    const source =
        Array.isArray(task.x) && task.x.length === n
            ? task.x.map((value) => (Number(value) ? 1 : 0))
            : [1, 0, 1, 1, 0, 1];
    const side =
        Array.isArray(task.y) && task.y.length === n
            ? task.y.map((value) => (Number(value) ? 1 : 0))
            : [1, 0, 0, 1, 0, 1];

    const syndrome = syndromeOf(matrix, source);
    const candidates: number[][] = [];
    for (let mask = 0; mask < 2 ** n; mask += 1) {
        const word = Array.from({ length: n }, (_, i) => (mask >> i) & 1);
        if (syndromeOf(matrix, word).every((value, i) => value === (syndrome[i] ?? 0)))
            candidates.push(word);
    }
    let bestDistance = Infinity;
    for (const candidate of candidates)
        bestDistance = Math.min(bestDistance, hamming(candidate, side));
    const winners = candidates.filter((candidate) => hamming(candidate, side) === bestDistance);
    const best = winners[0] ?? [];
    const unique = winners.length === 1;
    const decoded = best;
    const success = unique && decoded.every((value, i) => value === (source[i] ?? 0));
    const errorRate = hamming(source, side) / n;
    const conditionalEntropy = binaryEntropy(errorRate);
    const rate = rows / n;

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let j = 0; j < n; j += 1) {
            entities.push(cell(0, j, String(source[j] ?? 0), source[j] ?? 0, "idle"));
            entities.push(cell(1, j, String(side[j] ?? 0), side[j] ?? 0, "visited"));
        }
        for (let i = 0; i < rows; i += 1) {
            entities.push(cell(2, i, String(syndrome[i] ?? 0), syndrome[i] ?? 0, "highlight"));
        }
        for (let j = 0; j < n; j += 1) {
            entities.push(
                cell(3, j, String(decoded[j] ?? 0), decoded[j] ?? 0, success ? "sorted" : "error"),
            );
        }
        entities.push(cell(4, 0, `d=${bestDistance}`, bestDistance, "idle"));
        entities.push(cell(4, 1, `R=${rate.toFixed(2)}`, rate, "idle"));
        entities.push(cell(4, 2, `H=${conditionalEntropy.toFixed(2)}`, conditionalEntropy, "idle"));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                family: "slepian-wolf",
                n,
                rate: Number(rate.toFixed(6)),
                conditionalEntropy: Number(conditionalEntropy.toFixed(6)),
                candidates: candidates.length,
                distance: bestDistance,
                unique,
                success,
                decoded: decoded.slice(),
                ...extra,
            },
        };
    };

    yield frame("Source X and side information Y, with a parity-check matrix H for binning.", 0);
    yield frame(`Encoder sends the syndrome b = H·X = [${syndrome.join("")}].`, 1);
    yield frame(`The bin contains ${candidates.length} words x' with H·x' = b.`, 2);
    yield frame(`Nearest candidate to Y is [${decoded.join("")}] at distance ${bestDistance}.`, 3);
    yield frame(
        unique
            ? "The nearest candidate is unique, so decode it as X."
            : "The nearest candidate is not unique; decoding is ambiguous.",
        4,
        { ambiguous: !unique },
    );
    yield frame(
        `Binning rate R = ${rate.toFixed(2)} bits, empirical H(X|Y) = ${conditionalEntropy.toFixed(2)} bits.`,
        5,
    );
    yield frame(
        `Done: decoded [${decoded.join("")}], which ${success ? "matches" : "does not match"} X.`,
        6,
        { success },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If the decoder already knows Y, most of the uncertainty about X is gone, so only the residual uncertainty H(X|Y) must be transmitted. Binning groups X values that are easily confused given Y into the same bin and sends only the bin index. The decoder then picks, within that bin, the member that looks most like its Y. This is the same coset idea as syndrome decoding, applied to distributed compression.",
        invariants: [
            "The true source X always lies in the bin whose index is H X.",
            "The decoder only ever considers words satisfying H x' = b.",
            "The chosen candidate minimizes Hamming distance to Y within the bin.",
        ],
        correctness:
            "Random binning achieves the Slepian-Wolf region with high probability: if the rate exceeds H(X|Y), the probability that another member of X's bin is closer to Y than X vanishes as n grows. For a fixed linear binning the guarantee is conditional, so the algorithm reports whether the nearest candidate was unique and whether it recovered X.",
        complexityRationale:
            "Enumerating all 2^n words and testing each syndrome costs O(2^n * m * n), and scoring the matching candidates costs a further O(2^n * n). The algorithm stores the candidate list and constant-size state, so space is O(2^n) in the worst case for the list.",
        uses: [
            "Distributed source coding in sensor networks",
            "Uplink compression before joint decoding",
            "Theory foundations for Wyner-Ziv video coding",
        ],
        references: [
            "Slepian and Wolf, Noiseless coding of correlated information sources, IEEE Transactions on Information Theory, 1973",
            "Cover and Thomas, Elements of Information Theory, Chapter 15",
        ],
        workedExample:
            "With six bits, a 4-by-6 matrix, and Y equal to X with one flipped bit, the bin holds four words. The true X sits at distance one from Y, and the other three bin members are typically farther, so the decoder recovers X at rate 4/6, above the conditional entropy of about 0.65 bits for a 10% error rate.",
    },
    id: "slepian-wolf-coding",
    name: "Slepian-Wolf Coset Coding",
    category: "information-theory",
    complexity: { time: "O(2^n m n)", space: "O(2^n)" },
    defaultInput: { x: [1, 0, 1, 1, 0, 1], y: [1, 0, 0, 1, 0, 1], matrix: DEFAULT_MATRIX },
    visualType: "grid",
    run,
    pseudocode: [
        "input: source X, side information Y, parity-check matrix H",
        "encoder sends the syndrome b = H·X mod 2 (the bin index)",
        "decoder lists every x' with H·x' = b",
        "choose the candidate x' closest to Y in Hamming distance",
        "if the closest candidate is unique, decode it as X",
        "the binning rate m/n approaches the conditional entropy H(X|Y)",
        "done: report the decoded word and whether it is correct",
    ],
};

export default module;

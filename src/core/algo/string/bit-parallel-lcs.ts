/**
 * bit-parallel-lcs.ts – Bit-Parallel Longest Common Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The DP for LCS fills an n-by-m table, but only one bit per column matters at
 * a time. For a fixed string b, a match mask M[c] has bit j set whenever
 * b[j] = c. Scanning a, a single bit vector V is updated with
 * V <- (V + U) | (V - U) where U = V AND M[c]. The number of zero bits in V
 * after the scan is exactly the LCS length, so m characters of DP collapse
 * into m bits and a handful of word operations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · m / w) word operations for strings of length n and m
 *   Space: O(m / w) words for V plus O(alphabet) masks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character of a being processed is YELLOW (comparing).
 *   - b characters that match it are PINK (highlight).
 *   - V bits are shown below: a 0 bit is GREEN, a 1 bit is GRAY.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function popcount(value: bigint): number {
    let count = 0;
    let bits = value;
    while (bits > 0n) {
        count += Number(bits & 1n);
        bits >>= 1n;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    const a = typeof task.a === "string" ? task.a : "abracadabra";
    const b = typeof task.b === "string" ? task.b : "bcadbra";
    const m = b.length;

    const masks = new Map<string, bigint>();
    for (let j = 0; j < m; j += 1) {
        const char = b[j] ?? "";
        masks.set(char, (masks.get(char) ?? 0n) | (1n << BigInt(j)));
    }

    const fullMask = (1n << BigInt(m)) - 1n;
    let V = fullMask;
    let step = 0;

    const makeCells = (active: number, mask: bigint): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let j = 0; j < m; j += 1) {
            const matched = ((mask >> BigInt(j)) & 1n) === 1n;
            cells.push({
                id: `b-${j}`,
                type: "character" as const,
                label: b[j] ?? "",
                value: b[j] ?? "",
                state: (matched ? "highlight" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: j, index: j },
            });
        }
        for (let i = 0; i < a.length; i += 1) {
            cells.push({
                id: `a-${i}`,
                type: "character" as const,
                label: a[i] ?? "",
                value: a[i] ?? "",
                state: (i === active ? "comparing" : i < active ? "visited" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: i, index: i },
            });
        }
        for (let j = 0; j < m; j += 1) {
            const bit = (V >> BigInt(j)) & 1n;
            cells.push({
                id: `v-${j}`,
                type: "cell" as const,
                label: bit === 1n ? "1" : "0",
                value: Number(bit),
                state: (bit === 1n ? "visited" : "sorted") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: j, bit: Number(bit) },
            });
        }
        return cells;
    };

    const frame = (
        active: number,
        mask: bigint,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(active, mask),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            a,
            b,
            V: V.toString(2).padStart(m, "0"),
            lcs: m - popcount(V & fullMask),
            ...extra,
        },
    });

    yield frame(-1, 0n, `LCS of "${a}" and "${b}": build one match mask per character.`, 0);

    yield frame(-1, 0n, `Initialize V to ${m} one bits.`, 1);

    for (let i = 0; i < a.length; i += 1) {
        const char = a[i] ?? "";
        const mask = masks.get(char) ?? 0n;
        const U = V & mask;
        yield frame(
            i,
            mask,
            `Character "${char}": U = V AND M["${char}"] = ${U.toString(2)}.`,
            2,
            { U: U.toString(2) },
        );
        V = (V + U) | (V - U);
        yield frame(i, mask, `Update V = ${V.toString(2)}; implied LCS ${m - popcount(V & fullMask)}.`, 3);
    }

    const lcs = m - popcount(V & fullMask);
    yield frame(-1, 0n, `LCS length = ${m} − popcount(V) = ${lcs}.`, 4);

    yield frame(-1, 0n, `Done: the longest common subsequence has length ${lcs}.`, 5);
}

const module: AlgorithmModule = {
    id: "bit-parallel-lcs",
    name: "Bit-Parallel LCS",
    category: "string",
    complexity: { time: "O(n · m / w)", space: "O(m / w)" },
    defaultInput: { a: "abracadabra", b: "bcadbra" },
    visualType: "grid",
    run,
    pseudocode: [
        "build match masks M[c]: bit j is set when b[j] = c",
        "initialize V ← m one bits",
        "for each character c of a: U ← V AND M[c]",
        "V ← (V + U) OR (V − U)",
        "LCS length ← m − popcount(V masked to m bits)",
        "done: report the LCS length",
    ],
    education: {
        intuition:
            "The LCS recurrence compares one character of a against every column of b at once. A column whose b character matches the current a character gets a 1 in its mask. Adding the masked bits to V propagates matches leftward through runs of ones, and the last set bit of each run marks where the LCS length increases. Counting the zero bits that survive gives the answer.",
        invariants: [
            "After processing a prefix of a, V encodes which columns of the DP row have a strictly larger value than the column before them.",
            "U is always a subset of V, so V − U simply clears the bits of U.",
            "The number of zero bits in V equals the LCS of the processed prefix with b.",
        ],
        correctness:
            "Each bit of V corresponds to a column boundary j where DP[j] − DP[j−1] is either 0 or 1. A match at column j lets the value flow one step further, which the addition V + U performs by carrying through consecutive ones, while V − U clears the vacated bits. This is exactly the row-by-row LCS recurrence in bit form, so the final zero-bit count equals the last DP value, which is the LCS length.",
        complexityRationale:
            "The scan performs one mask lookup, one AND, one addition, one subtraction, and one OR per character of a. Each operation touches m bits, which is m / w machine words, giving O(n · m / w) time. Only V, U, and the masks are stored, for O(m / w) words plus O(alphabet) masks.",
        uses: [
            "Fast diff and similarity scoring in text tools",
            "Bioinformatics sequence comparison on short reads",
            "Bit-vector algorithms for edit distance and alignment",
        ],
        references: [
            "Allison and Dix, A bit-string longest-common-subsequence algorithm, Information Processing Letters (1986)",
            "Crochemore, Iliopoulos, Pinzon, and Reid, A fast bit-vector algorithm for computing the longest common subsequence (2001)",
            "Hyyrö, Bit-parallel LCS-length computation revisited (2004)",
        ],
        workedExample:
            'For a = "ab" and b = "ab", V starts as 11. After "a", U = 01 and V becomes 110; after "b", U = 10 and V becomes 1100. Masking to two bits leaves 00, so the LCS is 2 − 0 = 2. For b = "ba" the final masked V is 10, giving 2 − 1 = 1, matching the single shared character.',
    },
};

export default module;

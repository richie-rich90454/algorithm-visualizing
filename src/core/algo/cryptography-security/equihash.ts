/**
 * equihash.ts - Equihash Generalized-Birthday Proof of Work
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Equihash asks for 2^k distinct indices whose n-bit hashes xor to zero. It is
 * solved with Wagner's generalized birthday algorithm: start from 2^(c+1)
 * candidate hashes where c = n / (k + 1), then repeat k times: sort the list by
 * the next c-bit collision block, pair items that share that block, and xor each
 * pair. Each round clears c more bits, so after k rounds a surviving item whose
 * value is zero gives a complete solution. Different nonces change the hashes,
 * and the miner tries nonces until one succeeds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * L log L) per nonce with L = 2^(c+1) list entries
 *   Space: O(L * 2^k) for the xor values and their index lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per list entry, labeled with the hex xor value.
 *   - Paired entries are yellow; the final solution is green.
 *   - meta carries the nonce, the round, and the solution indices.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Item {
    xor: number;
    indices: number[];
}

const MAX_ATTEMPTS = 128;
const ROW_WIDTH = 8;

/** 32-bit integer mixer used as the toy hash core. */
function mix32(value: number): number {
    let h = value >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
}

/** n-bit hash of one candidate index for a nonce. */
function hashCandidate(nonce: number, index: number, n: number): number {
    const mixed = mix32(Math.imul(nonce + 1, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b));
    return mixed & (2 ** n - 1);
}

/** The c-bit collision block inspected in a round. */
function prefixAt(xor: number, round: number, c: number): number {
    return Math.floor(xor / 2 ** (round * c)) % 2 ** c;
}

/** Build one row-major grid of list entries. */
function makeCells(
    list: Item[],
    round: number,
    highlighted: Set<number>,
    done: boolean,
    hexWidth: number,
): VisualEntity[] {
    return list.map((item, index) => {
        const state: EntityState = done ? "sorted" : highlighted.has(index) ? "comparing" : "idle";
        return {
            id: `item-${index}`,
            type: "cell" as const,
            label: item.xor.toString(16).padStart(hexWidth, "0"),
            value: item.xor,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: Math.floor(index / ROW_WIDTH),
                col: index % ROW_WIDTH,
                round,
                size: item.indices.length,
                indices: item.indices.join(" "),
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number } | null) ?? {};
    const requestedK =
        typeof task.k === "number" && Number.isFinite(task.k) ? Math.floor(task.k) : 3;
    const k = Math.max(2, Math.min(4, requestedK));
    const requestedN =
        typeof task.n === "number" && Number.isFinite(task.n) ? Math.floor(task.n) : 12;
    const c = Math.max(1, Math.min(8, Math.floor(requestedN / (k + 1))));
    const n = c * (k + 1);
    const initialSize = 2 ** (c + 1);
    const hexWidth = Math.max(1, Math.ceil(n / 4));

    let step = 0;
    const meta = (
        attempt: number,
        nonce: number,
        round: number,
        listSize: number,
        pairs: number,
        solution: number[],
        found: boolean,
        hashes: number[],
    ) => ({
        n,
        k,
        c,
        attempt,
        nonce,
        round,
        listSize,
        pairs,
        solution: [...solution],
        found,
        hashes: [...hashes],
    });

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Equihash parameters: n = ${n} bits, k = ${k}, so each of ${k + 1} blocks collides on ${c} bits and a solution has ${2 ** k} indices.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, -1, 0, 0, 0, [], false, []),
    };
    step += 1;

    let solution: number[] = [];
    let solvedHashes: number[] = [];
    let attempt = 0;
    for (; attempt < MAX_ATTEMPTS && solution.length === 0; attempt += 1) {
        const nonce = attempt;
        const hashes = Array.from({ length: initialSize }, (_, index) =>
            hashCandidate(nonce, index, n),
        );
        let list: Item[] = hashes.map((value, index) => ({ xor: value, indices: [index] }));

        yield {
            stepNumber: step,
            entities: makeCells(list, 0, new Set(), false, hexWidth),
            edges: [],
            description: `Nonce ${nonce}: hashed ${initialSize} candidate indices to ${n} bits each.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(attempt + 1, nonce, 0, list.length, 0, [], false, hashes),
        };
        step += 1;

        for (let round = 0; round < k; round += 1) {
            const sorted = [...list].sort((a, b) => {
                const pa = prefixAt(a.xor, round, c);
                const pb = prefixAt(b.xor, round, c);
                if (pa !== pb) return pa - pb;
                if (a.xor !== b.xor) return a.xor - b.xor;
                return a.indices.join(",").localeCompare(b.indices.join(","));
            });

            yield {
                stepNumber: step,
                entities: makeCells(sorted, round, new Set(), false, hexWidth),
                edges: [],
                description: `Round ${round + 1}: sorted ${sorted.length} entries by collision block ${round + 1}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta(attempt + 1, nonce, round + 1, sorted.length, 0, [], false, hashes),
            };
            step += 1;

            const next: Item[] = [];
            const paired = new Set<number>();
            const seen = new Set<string>();
            for (let start = 0; start < sorted.length;) {
                let end = start + 1;
                const prefix = prefixAt(sorted[start]!.xor, round, c);
                while (end < sorted.length && prefixAt(sorted[end]!.xor, round, c) === prefix)
                    end += 1;
                for (let p = start; p + 1 < end; p += 2) {
                    const left = sorted[p]!;
                    const right = sorted[p + 1]!;
                    paired.add(p);
                    paired.add(p + 1);
                    const indices = [...left.indices, ...right.indices].sort((x, y) => x - y);
                    const key = indices.join(",");
                    if (!seen.has(key)) {
                        seen.add(key);
                        next.push({ xor: (left.xor ^ right.xor) >>> 0, indices });
                    }
                }
                start = end;
            }

            yield {
                stepNumber: step,
                entities: makeCells(sorted, round, paired, false, hexWidth),
                edges: [],
                description: `Round ${round + 1}: paired ${paired.size / 2} entries that share the block and xored each pair.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta(
                    attempt + 1,
                    nonce,
                    round + 1,
                    sorted.length,
                    paired.size / 2,
                    [],
                    false,
                    hashes,
                ),
            };
            step += 1;

            list = next;
            yield {
                stepNumber: step,
                entities: makeCells(
                    list,
                    round,
                    new Set(list.map((_, index) => index)),
                    false,
                    hexWidth,
                ),
                edges: [],
                description: `Round ${round + 1}: kept ${list.length} combined entries with their index lists.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(
                    attempt + 1,
                    nonce,
                    round + 1,
                    list.length,
                    paired.size / 2,
                    [],
                    false,
                    hashes,
                ),
            };
            step += 1;
        }

        const hit = list.find((item) => item.xor === 0);
        if (hit) {
            solution = [...hit.indices];
            solvedHashes = hashes;
            yield {
                stepNumber: step,
                entities: makeCells(
                    list,
                    k,
                    new Set(list.map((_, index) => index)),
                    true,
                    hexWidth,
                ),
                edges: [],
                description: `After ${k} rounds an entry xored to zero, so indices [${solution.join(", ")}] are a valid solution.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta(attempt + 1, nonce, k, list.length, 0, solution, true, hashes),
            };
            step += 1;
        } else {
            yield {
                stepNumber: step,
                entities: makeCells(list, k, new Set(), false, hexWidth),
                edges: [],
                description: `No zero entry for nonce ${nonce}; retry with the next nonce.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: meta(attempt + 1, nonce, k, list.length, 0, [], false, hashes),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description:
            solution.length > 0
                ? `Done: nonce ${attempt - 1} solved Equihash with ${solution.length} indices.`
                : `Done: no solution within ${MAX_ATTEMPTS} nonces.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(attempt, attempt - 1, k, 0, 0, solution, solution.length > 0, solvedHashes),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Equihash turns a proof of work into a birthday collision hunt. Instead of demanding a hash below a target, it demands many hashes whose xor cancels. The generalized birthday algorithm finds such sets cheaply by repeatedly grouping entries that agree on a block of bits and xoring pairs, so the work grows with the square root of the search space rather than its full size.",
        invariants: [
            "Every list entry's xor equals the xor of the original hashes named by its index list.",
            "After round r, every surviving xor has its low r*c bits equal to zero.",
            "Index lists stay disjoint and sorted, so a final solution names 2^k distinct candidates.",
        ],
        correctness:
            "Pairing two entries that share the next c-bit block makes those c bits cancel under xor. By induction every entry after round r has r*c low bits zero. After k rounds an entry with value zero therefore has all n = k*c + c bits zero, which is exactly a zero xor of 2^k distinct hashes. Searching nonces only changes the hash values, so any found solution is a valid Equihash witness.",
        complexityRationale:
            "The list starts at L = 2^(c+1) entries and roughly halves each round, so sorting costs O(L log L) per round and O(k L log L) per nonce. Every entry carries an index list of up to 2^k entries, giving O(L 2^k) space. The expected number of nonces is a small constant because each final entry is zero with probability 2^-c.",
        uses: [
            "Memory-hard proof-of-work in the Zcash cryptocurrency",
            "Teaching the generalized birthday problem and Wagner's algorithm",
            "Benchmarking asymmetric proof-of-work designs",
        ],
        references: [
            "Biryukov and Khovratovich, Equihash: Asymmetric Proof-of-Work Based on the Generalized Birthday Problem, NDSS 2016",
            "Wagner, A Generalized Birthday Problem, CRYPTO 2002",
        ],
        workedExample:
            "With n = 12 and k = 3 we have c = 3 and start from 16 hashes. Round one pairs hashes sharing their low 3 bits, round two pairs the results sharing the next 3 bits, and round three pairs again. A final entry whose remaining 3 bits are zero is a solution because all 12 bits have canceled.",
    },
    id: "equihash",
    name: "Equihash Proof of Work",
    category: "cryptography-security",
    complexity: { time: "O(k * L log L)", space: "O(L * 2^k)" },
    defaultInput: { n: 16, k: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a nonce and hash 2^(c+1) candidate indices to n bits",
        "for round r from 0 to k-1",
        "sort the list by the next c-bit collision block",
        "pair adjacent entries whose block matches and xor each pair",
        "keep the paired xor values with their combined index lists",
        "after k rounds, accept an entry whose xor is zero",
        "done: report the solution indices or retry with the next nonce",
    ],
};

export default module;

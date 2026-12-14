/**
 * hash-flooding-attack.ts - Algorithmic Complexity Attack on a Weak Hash
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many hash tables use a polynomial string hash such as h = h * 31 + c. That
 * hash is linear in the characters, so two different two-character blocks can
 * have the same value: "Aa" and "BB" both hash to 2112. Swapping one block for
 * the other anywhere in a string leaves the hash unchanged, so a string of k
 * such blocks has 2^k distinct spellings with one shared hash. An attacker who
 * sends all of them makes every key land in one bucket and turns the table's
 * constant-time lookup into a linear scan. This module builds the colliding
 * family and compares its bucket distribution with random keys.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^k * k) to hash every colliding key
 *   Space: O(2^k) for the generated keys
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show hash values while the block collision is explained.
 *   - The bucket histogram shows how the colliding family concentrates in one
 *     bucket, while random keys spread out.
 *   - The final frame reports the worst-case chain length.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FloodInput {
    blocks?: number;
    buckets?: number;
}

/** The polynomial string hash used by Java's String.hashCode. */
export function polynomialHash(text: string, multiplier = 31): number {
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
        hash = (Math.imul(hash, multiplier) + text.charCodeAt(i)) >>> 0;
    }
    return hash;
}

/** The two-character blocks that collide under the multiplier 31. */
const BLOCK_A = "Aa";
const BLOCK_B = "BB";

/** Build every string made of the given number of colliding blocks. */
export function collidingKeys(blocks: number): string[] {
    const total = 1 << blocks;
    const keys: string[] = [];
    for (let mask = 0; mask < total; mask += 1) {
        let text = "";
        for (let i = 0; i < blocks; i += 1) {
            text += (mask >> i) & 1 ? BLOCK_B : BLOCK_A;
        }
        keys.push(text);
    }
    return keys;
}

/** Deterministic pseudo-random keys of the same length for comparison. */
export function randomKeys(count: number, length: number, seed = 12345): string[] {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    let state = seed >>> 0;
    const next = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    };
    const keys: string[] = [];
    for (let i = 0; i < count; i += 1) {
        let text = "";
        for (let j = 0; j < length; j += 1) text += alphabet[next() % alphabet.length];
        keys.push(text);
    }
    return keys;
}

/** Bucket histogram for a list of keys. */
export function bucketHistogram(keys: string[], buckets: number): number[] {
    const histogram = new Array<number>(buckets).fill(0);
    for (const key of keys) histogram[polynomialHash(key) % buckets] += 1;
    return histogram;
}

/** Build bars for one frame. */
function makeBars(
    values: Array<{ label: string; value: number }>,
    active: number,
    done = false,
): VisualEntity[] {
    return values.map((entry, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === active) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `${entry.label}: ${entry.value}`,
            value: entry.value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: entry.label },
        };
    });
}

/** The hash-flooding generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FloodInput | null) ?? {};
    const blocks = typeof task.blocks === "number" ? Math.max(1, Math.min(10, Math.floor(task.blocks))) : 8;
    const buckets = typeof task.buckets === "number" ? Math.max(2, Math.floor(task.buckets)) : 32;
    const keys = collidingKeys(blocks);
    const collidingHash = polynomialHash(keys[0] ?? "");
    const random = randomKeys(keys.length, blocks * 2);
    const floodHistogram = bucketHistogram(keys, buckets);
    const randomHistogram = bucketHistogram(random, buckets);
    const maxChain = Math.max(...floodHistogram);
    const expected = keys.length / buckets;

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(
            [
                { label: "multiplier", value: 31 },
                { label: "blocks", value: blocks },
                { label: "buckets", value: buckets },
            ],
            0,
        ),
        edges: [],
        description: `Hash flooding against a polynomial hash with multiplier 31, ${blocks} blocks, and ${buckets} buckets.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { multiplier: 31, blocks, buckets, keyCount: keys.length, phase: "setup" },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(
            [
                { label: '"Aa"', value: polynomialHash(BLOCK_A) },
                { label: '"BB"', value: polynomialHash(BLOCK_B) },
            ],
            0,
        ),
        edges: [],
        description: `The blocks "Aa" and "BB" both hash to ${polynomialHash(BLOCK_A)} under h = 31 h + c.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { blockA: polynomialHash(BLOCK_A), blockB: polynomialHash(BLOCK_B), phase: "block-collision" },
    };

    const sample = `${BLOCK_A}${BLOCK_A}`;
    const replaced = `${BLOCK_B}${BLOCK_A}`;
    yield {
        stepNumber: step++,
        entities: makeBars(
            [
                { label: `"${sample}"`, value: polynomialHash(sample) },
                { label: `"${replaced}"`, value: polynomialHash(replaced) },
            ],
            1,
        ),
        edges: [],
        description: `Replacing one block keeps the hash at ${polynomialHash(sample)} because both blocks contribute the same value.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { original: polynomialHash(sample), replaced: polynomialHash(replaced), phase: "replace" },
    };

    for (let k = 1; k <= blocks; k += 1) {
        const count = 1 << k;
        yield {
            stepNumber: step++,
            entities: makeBars(
                [
                    { label: "keys", value: count },
                    { label: "distinct hashes", value: 1 },
                ],
                0,
            ),
            edges: [],
            description: `After ${k} block(s) there are ${count} distinct keys but only one hash value, ${collidingHash}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { block: k, keyCount: count, distinctHashes: 1, hash: collidingHash, phase: "grow" },
        };
    }

    yield {
        stepNumber: step++,
        entities: makeBars(
            floodHistogram.map((value, index) => ({ label: `bucket ${index}`, value })),
            floodHistogram.indexOf(maxChain),
        ),
        edges: [],
        description: `Inserting the ${keys.length} colliding keys fills bucket ${floodHistogram.indexOf(maxChain)} with all of them.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { buckets, maxChain, keyCount: keys.length, distribution: "colliding", phase: "insert" },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(
            randomHistogram.map((value, index) => ({ label: `bucket ${index}`, value })),
            randomHistogram.indexOf(Math.max(...randomHistogram)),
        ),
        edges: [],
        description: `The same number of random keys spreads across the buckets with a longest chain of ${Math.max(...randomHistogram)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { buckets, maxChain: Math.max(...randomHistogram), keyCount: random.length, distribution: "random", phase: "compare" },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(
            [
                { label: "flooded chain", value: maxChain },
                { label: "uniform expectation", value: Number(expected.toFixed(2)) },
            ],
            0,
        ),
        edges: [],
        description: `One bucket holds ${maxChain} keys instead of about ${expected.toFixed(2)}, so lookup degrades to a linear scan.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { maxChain, expected, slowdown: maxChain / Math.max(expected, 1), phase: "impact" },
    };

    yield {
        stepNumber: step,
        entities: makeBars(
            floodHistogram.map((value, index) => ({ label: `bucket ${index}`, value })),
            -1,
            true,
        ),
        edges: [],
        description: `Attack complete: worst-case chain ${maxChain} versus ${expected.toFixed(2)} expected for a uniform hash.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            maxChain,
            expected,
            keyCount: keys.length,
            buckets,
            hash: collidingHash,
            phase: "done",
        },
    };
}

/** The hash-flooding module. */
const module: AlgorithmModule = {
    id: "hash-flooding-attack",
    name: "Hash Flooding Attack",
    category: "cryptography-security",
    complexity: { time: "O(2^k * k)", space: "O(2^k)" },
    defaultInput: { blocks: 8, buckets: 32 },
    visualType: "array",
    run,
    pseudocode: [
        "read the table size, block count, and hash multiplier",
        "note that the two-character blocks Aa and BB hash to the same value",
        "replace any such block by the other without changing the polynomial hash",
        "enumerate all block combinations to build many colliding keys",
        "insert the keys into a table of B buckets indexed by hash mod B",
        "every colliding key lands in one bucket, so that chain grows linearly",
        "done: report the worst-case chain length and the uniform expectation",
    ],
    education: {
        intuition:
            "A hash table is fast only while its keys spread evenly. A polynomial hash is linear, so if two short blocks have equal value, swapping them anywhere produces new strings with the identical hash. Enumerating the swaps gives exponentially many distinct keys that all share one bucket. The table still works, but each lookup now walks a long chain, which can exhaust a server's CPU with a small request.",
        invariants: [
            "Every generated key has the same polynomial hash as the empty-block base string.",
            "The colliding family has 2^k distinct strings of equal length for k blocks.",
            "All colliding keys map to the same bucket, so their histogram has one nonzero entry.",
            "The sum of any bucket histogram equals the number of inserted keys.",
        ],
        correctness:
            "For equal-length strings the polynomial hash is a linear combination of the character codes with fixed powers of 31. The blocks Aa and BB satisfy 31 * 65 + 97 = 31 * 66 + 66 = 2112, so they contribute equal terms wherever they appear. Substituting one for the other therefore leaves the total unchanged, and the 2^k block choices are distinct strings with one hash value. Reducing that value modulo the bucket count places every key in the same bucket.",
        complexityRationale:
            "Each of the 2^k keys has length 2k, so hashing all of them costs O(2^k * k) character operations. The keys and the histogram need O(2^k) and O(B) storage. A table that expects O(1) lookups instead pays O(2^k) per lookup of a colliding key.",
        uses: [
            "Explaining algorithmic complexity attacks on hash tables",
            "Motivating keyed hashes such as SipHash in language runtimes",
            "Teaching why untrusted input needs a collision-resistant hash",
        ],
        references: [
            "Crosby and Wallach, Denial of Service via Algorithmic Complexity Attacks, USENIX Security 2003",
            "Aumasson and Bernstein, SipHash: a fast short-input PRF, 2012",
            "Java Platform SE, String.hashCode specification",
        ],
        workedExample:
            "With four blocks, the strings AaAaAaAa, AaAaAaBB, AaAaBBAa, and thirteen others are all distinct but share one hash. Inserted into 32 buckets they all go to bucket hash mod 32, so that bucket holds sixteen keys while the other thirty-one hold none. Random keys of the same count would average half a key per bucket.",
    },
};

export default module;

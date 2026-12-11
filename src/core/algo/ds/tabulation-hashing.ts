/**
 * tabulation-hashing.ts – Tabulation Hashing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tabulation hashing turns a key into a hash by chopping it into small
 * chunks, looking each chunk up in its own random table, and XOR-ing the
 * results:
 *
 *   h(x) = T1[x1] XOR T2[x2] XOR T3[x3]
 *
 * Because each table is filled with independent random values, the resulting
 * family is 3-independent: for any three distinct keys the three hash values
 * are jointly uniform. That is strong enough for linear-probing hash tables
 * to keep expected constant-time operations, and the whole function is a
 * handful of array lookups – no multiplication, no mixing rounds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per key (one lookup per chunk)
 *   Space: O(c · 2^b) for c chunks of b bits each
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The keys sit in the top row, one cell each.
 *   - The three lookup tables are the rows below, 16 cells each.
 *   - The chunk being looked up is ACTIVE; the table entry is COMPARING.
 *   - A finished hash is recorded in the bottom row as SORTED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - XOR is its own inverse, so a single changed table entry changes the
 *     hash of exactly the keys that use that entry.
 *   - The output width equals the width of a table entry (8 bits here).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of chunks a key is split into. */
const CHUNKS = 3;

/** Entries per lookup table (one nibble). */
const TABLE_SIZE = 16;

/** Bits per chunk. */
const CHUNK_BITS = 4;

/**
 * A tiny deterministic PRNG (mulberry32) so the tables are reproducible.
 *
 * @param seed The starting state.
 * @returns A function producing floats in [0, 1).
 */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Extract the i-th 4-bit chunk of a key, most significant chunk first.
 *
 * @param key The key.
 * @param index The chunk index (0, 1, or 2).
 * @returns The nibble value.
 */
function chunkOf(key: number, index: number): number {
    return (key >>> (CHUNK_BITS * (CHUNKS - 1 - index))) & (TABLE_SIZE - 1);
}

/**
 * The tabulation hashing generator.
 *
 * @param input `{ keys, seed }` – the keys to hash and the table seed.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: number[]; seed?: number } | null) ?? {};
    const keys = (task.keys ?? [0x123, 0x456, 0x789, 0xabc]).map(
        (key) => key & 0xfff,
    );
    const seed = task.seed ?? 20240517;

    const rng = mulberry32(seed);
    const tables: number[][] = Array.from({ length: CHUNKS }, () =>
        Array.from({ length: TABLE_SIZE }, () => Math.floor(rng() * 256)),
    );

    const hashes: Array<number | null> = keys.map(() => null);

    let step = 0;

    interface Highlight {
        keyIndex?: number;
        chunkIndex?: number;
        tableCell?: [number, number];
        hashIndex?: number;
    }

    const buildEntities = (highlight: Highlight): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        keys.forEach((key, index) => {
            const state: EntityState = highlight.keyIndex === index ? "active" : "idle";
            entities.push({
                id: `key-${index}`,
                type: "cell",
                label: `0x${key.toString(16)}`,
                value: key,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            });
        });
        tables.forEach((table, tableIndex) => {
            table.forEach((entry, entryIndex) => {
                const active =
                    highlight.tableCell?.[0] === tableIndex &&
                    highlight.tableCell?.[1] === entryIndex;
                entities.push({
                    id: `t-${tableIndex}-${entryIndex}`,
                    type: "cell",
                    label: String(entry),
                    value: entry,
                    state: active ? "comparing" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: tableIndex + 1, col: entryIndex, table: tableIndex },
                });
            });
        });
        hashes.forEach((hash, index) => {
            entities.push({
                id: `hash-${index}`,
                type: "cell",
                label: hash === null ? "–" : String(hash),
                value: hash ?? -1,
                state: hash === null ? "idle" : highlight.hashIndex === index ? "active" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 5, col: index },
            });
        });
        return entities;
    };

    const frame = (description: string, line: number, highlight: Highlight): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: buildEntities(highlight),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                seed,
                keys: keys.length,
                tableSize: TABLE_SIZE,
                hashes: hashes.map((hash) => (hash === null ? "-" : String(hash))).join(","),
            },
        };
    };

    yield frame(
        `Tabulation hashing of ${keys.length} keys with 3 tables of ${TABLE_SIZE} random entries (seed ${seed}).`,
        0,
        {},
    );

    for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
        const key = keys[keyIndex] ?? 0;
        const chunks = [chunkOf(key, 0), chunkOf(key, 1), chunkOf(key, 2)];
        yield frame(
            `Key 0x${key.toString(16)} is next; its chunks are ${chunks.join(", ")}.`,
            1,
            { keyIndex },
        );
        yield frame(
            `Split 0x${key.toString(16)} into nibbles ${chunks.map((c) => c.toString(16)).join(" · ")}.`,
            2,
            { keyIndex, chunkIndex: 0 },
        );

        for (let chunkIndex = 0; chunkIndex < CHUNKS; chunkIndex += 1) {
            const entry = chunks[chunkIndex] ?? 0;
            yield frame(
                `Look up T${chunkIndex + 1}[${entry}] = ${tables[chunkIndex]?.[entry]}.`,
                3,
                { keyIndex, chunkIndex, tableCell: [chunkIndex, entry] },
            );
        }

        const hash = chunks.reduce(
            (acc, entry, tableIndex) => acc ^ (tables[tableIndex]?.[entry] ?? 0),
            0,
        );
        hashes[keyIndex] = hash;
        yield frame(
            `XOR the three entries: hash(0x${key.toString(16)}) = ${hash}.`,
            4,
            { keyIndex, hashIndex: keyIndex },
        );
    }

    yield frame(
        `All keys hashed: ${hashes.map((hash) => String(hash)).join(", ")}.`,
        5,
        {},
    );
}

/** The Tabulation Hashing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tabulation-hashing",
    name: "Tabulation Hashing",
    category: "data-structures",
    complexity: { time: "O(1) per key", space: "O(c · 2^b)" },
    defaultInput: { keys: [0x123, 0x456, 0x789, 0xabc], seed: 20240517 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize three random tables T1, T2, T3, each with 16 entries",
        "for each key x in the input:",
        "split x into three 4-bit chunks x1, x2, x3",
        "h1 ← T1[x1]; h2 ← T2[x2]; h3 ← T3[x3]",
        "hash(x) ← h1 XOR h2 XOR h3",
        "done: every key mapped to an 8-bit hash",
    ],
    education: {
        intuition:
            "Tabulation hashing replaces arithmetic mixing with table lookups. A key is cut into small chunks, each chunk indexes its own random table, and the looked-up values are XOR-ed together. The tables are independent, so the output behaves like a random function on any three distinct keys at once, which is exactly the 3-independence that makes linear probing and cuckoo-style tables behave well in expectation.",
        invariants: [
            "The hash of a key is the XOR of exactly one entry from each table.",
            "Changing one table entry changes the hash of exactly the keys whose chunk indexes that entry.",
            "With random tables, any three distinct keys have jointly uniform hash values.",
        ],
        correctness:
            "Each key maps to a fixed set of table cells, so the function is well defined and deterministic once the tables are fixed. Three-independence follows because for three distinct keys there is always a chunk position where one key differs from the other two; the independent table entry at that position randomizes the XOR uniformly, regardless of the other entries.",
        complexityRationale:
            "A hash is one lookup per chunk plus two XOR operations, so it is O(1) for a fixed chunk count. The tables hold c · 2^b entries, which is constant for fixed chunk width; wider keys simply need more chunks.",
        uses: [
            "Linear-probing and cuckoo hash tables that need provable expected bounds",
            "Bloom and XOR filters with independence guarantees",
            "Fast non-cryptographic hashing in databases and network switches",
        ],
        references: [
            "M. Pătraşcu and M. Thorup, \"The Power of Simple Tabulation Hashing\", Journal of the ACM, 2012",
            "D. Lemire and O. Kaser, \"Recursive n-gram Hashing\", 2015",
        ],
        workedExample:
            "With 12-bit keys and 4-bit chunks, key 0x123 splits into 1, 2, 3. If T1[1] = 90, T2[2] = 200, and T3[3] = 45, the hash is 90 XOR 200 XOR 45 = 137. A second key 0x923 shares the last two chunks, so its hash is 137 XOR T1[1] XOR T1[9] – only the first table changes.",
    },
};

export default module;

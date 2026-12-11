/**
 * bbhash.ts - BBHash Minimal Perfect Hash
 *
 * A minimal perfect hash maps n keys onto exactly the indices 0..n-1 with no
 * collisions. BBHash builds it as a cascade of sparse bit arrays: at each level
 * keys are hashed into buckets, singleton buckets place their key, and keys in
 * colliding buckets are retried at the next level. The index of a key is the
 * offset of its level plus the rank of its bucket among the set bits.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** A deterministic 32-bit avalanche used instead of a seeded PRNG. */
const mix = (value: number): number => {
    let x = value >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
};

/** Hash a string at a given level; the level acts as an independent seed. */
const hashKey = (key: string, level: number): number => {
    let h = (2166136261 ^ Math.imul(level + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < key.length; i += 1) {
        h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
    }
    return mix(h);
};

interface Level {
    level: number;
    m: number;
    bits: boolean[];
    ranks: number[];
    offset: number;
    placed: number;
}

const build = (keys: string[], gamma: number): Level[] => {
    const levels: Level[] = [];
    let remaining = [...keys];
    let offset = 0;
    for (let level = 0; remaining.length > 0 && level < 32; level += 1) {
        const m = Math.max(1, Math.ceil(gamma * remaining.length));
        const buckets: string[][] = Array.from({ length: m }, () => []);
        for (const key of remaining) {
            const slot = hashKey(key, level) % m;
            (buckets[slot] as string[]).push(key);
        }
        const bits = buckets.map((bucket) => bucket.length === 1);
        const ranks: number[] = [];
        let seen = 0;
        for (const bit of bits) {
            ranks.push(seen);
            if (bit) seen += 1;
        }
        levels.push({ level, m, bits, ranks, offset, placed: seen });
        offset += seen;
        remaining = buckets.filter((bucket) => bucket.length >= 2).flat();
    }
    return levels;
};

const lookup = (key: string, levels: Level[]): number | null => {
    for (const lv of levels) {
        const slot = hashKey(key, lv.level) % lv.m;
        if (lv.bits[slot] === true) {
            return lv.offset + (lv.ranks[slot] as number);
        }
    }
    return null;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: string[]; query?: string } | null) ?? {};
    const keys = [...new Set((Array.isArray(task.keys) ? task.keys : ["alice", "bob", "carol", "dave"]).map(String))];
    const query = typeof task.query === "string" ? task.query : "carol";
    const gamma = 2;
    let step = 0;

    const grid = (levels: Level[], hot: Map<string, EntityState> = new Map()): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        levels.forEach((lv, row) => {
            for (let col = 0; col < lv.m; col += 1) {
                const bit = lv.bits[col] === true;
                cells.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: bit ? "1" : "0",
                    value: bit ? 1 : 0,
                    state: hot.get(`${row}:${col}`) ?? (bit ? "active" : "idle"),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, level: lv.level },
                });
            }
        });
        return cells;
    };

    const frame = (
        levels: Level[],
        line: number,
        description: string,
        hot: Map<string, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: grid(levels, hot),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    const seed: Level = {
        level: 0,
        m: Math.max(1, keys.length),
        bits: Array.from({ length: Math.max(1, keys.length) }, () => false),
        ranks: Array.from({ length: Math.max(1, keys.length) }, () => 0),
        offset: 0,
        placed: 0,
    };
    yield frame([seed], 0, "BBHash: no level has placed a key yet.", new Map(), {
        keys: keys.length,
    });

    const levels: Level[] = [];
    let remaining = [...keys];
    let offset = 0;

    for (let level = 0; remaining.length > 0 && level < 32; level += 1) {
        const m = Math.max(1, Math.ceil(gamma * remaining.length));
        const buckets: string[][] = Array.from({ length: m }, () => []);
        for (const key of remaining) {
            const slot = hashKey(key, level) % m;
            (buckets[slot] as string[]).push(key);
        }
        const levelsSoFar = [...levels];
        const scratch: Level = {
            level,
            m,
            bits: buckets.map(() => false),
            ranks: buckets.map(() => 0),
            offset,
            placed: 0,
        };
        const row = levelsSoFar.length;
        const bucketHot = new Map<string, EntityState>();
        buckets.forEach((bucket, col) => {
            if (bucket.length >= 2) bucketHot.set(`${row}:${col}`, "comparing");
        });
        yield frame([...levelsSoFar, scratch], 1, `Level ${level}: ${remaining.length} keys hashed into ${m} buckets.`, bucketHot, {
            level,
            arriving: remaining.length,
        });

        const bits = buckets.map((bucket) => bucket.length === 1);
        const ranks: number[] = [];
        let seen = 0;
        for (const bit of bits) {
            ranks.push(seen);
            if (bit) seen += 1;
        }
        const placedLevel: Level = { level, m, bits, ranks, offset, placed: seen };
        const singletonHot = new Map<string, EntityState>();
        bits.forEach((bit, col) => {
            if (bit) singletonHot.set(`${row}:${col}`, "active");
        });
        yield frame([...levelsSoFar, placedLevel], 2, `Level ${level}: ${seen} singleton buckets get a set bit.`, singletonHot, {
            level,
            singletons: seen,
        });

        const assignedHot = new Map<string, EntityState>();
        bits.forEach((bit, col) => {
            if (bit) assignedHot.set(`${row}:${col}`, "highlight");
        });
        yield frame([...levelsSoFar, placedLevel], 3, `Level ${level}: indices ${offset}..${offset + seen - 1} assigned by rank.`, assignedHot, {
            level,
            offset,
        });

        levels.push(placedLevel);
        offset += seen;
        remaining = buckets.filter((bucket) => bucket.length >= 2).flat();
        yield frame(levels, 4, remaining.length > 0 ? `Level ${level}: ${remaining.length} colliding keys retry at the next level.` : `Level ${level}: no collisions remain.`, new Map(), {
            level,
            remaining: remaining.length,
        });
    }

    const indices = new Map<string, number>();
    for (const key of keys) {
        const index = lookup(key, levels);
        if (index !== null) indices.set(key, index);
    }

    for (let i = 0; i < levels.length; i += 1) {
        const partial = levels.slice(0, i + 1);
        const slot = hashKey(query, i) % (levels[i] as Level).m;
        const hot = new Map<string, EntityState>([[`${i}:${slot}`, "comparing"]]);
        const hit = (levels[i] as Level).bits[slot] === true;
        yield frame(partial, 5, hit ? `Lookup "${query}": level ${i} bit is set, index ${lookup(query, partial)}.` : `Lookup "${query}": level ${i} bit is clear, descend.`, hot, {
            level: i,
            hit,
        });
    }

    const queryIndex = lookup(query, levels);
    const mapping: Record<string, number> = {};
    for (const [key, index] of indices) mapping[key] = index;
    yield frame(levels, 6, queryIndex === null ? `"${query}" is not in the key set.` : `"${query}" maps to index ${queryIndex}; all ${keys.length} keys occupy 0..${keys.length - 1}.`, new Map(), {
        index: queryIndex ?? -1,
        distinct: new Set(indices.values()).size,
        indices: mapping,
    });
}

const module: AlgorithmModule = {
    id: "bbhash",
    name: "BBHash Minimal Perfect Hash",
    category: "data-structures",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: { keys: ["alice", "bob", "carol", "dave"], query: "carol" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize empty levels and offset zero",
        "hash remaining keys into buckets of the current level",
        "mark a bit for each bucket that holds exactly one key",
        "assign each placed key the offset plus its rank",
        "move keys from colliding buckets to the next level",
        "look up a key by walking levels until a set bit",
        "done: every key has a unique index in [0, n)",
    ],
    education: {
        intuition:
            "A minimal perfect hash squeezes n keys into exactly n slots. BBHash does it level by level: each level hashes the keys that are still unplaced into a sparse bit array, a bucket holding one key places it immediately, and keys that share a bucket try again with a fresh hash at the next level. Rank over the bit array turns a bucket into a compact index.",
        invariants: [
            "Every key placed at a level came from a bucket with exactly one key, so no two placed keys share an index.",
            "A key that collided at a level sees a clear bit there and must descend, so lookup never stops early.",
            "Level offsets partition the final index range 0..n-1 without gaps.",
        ],
        correctness:
            "Within a level the set bits are in one-to-one correspondence with placed keys, and the rank of a set bit counts how many placed keys precede it, so offset plus rank is injective. A key that was not placed at a level was in a bucket of size at least two, and that bucket's bit stayed clear, so the lookup loop skips exactly the levels where the key was not placed. It stops at the first level that placed the key and returns its assigned index. Since every key is eventually placed, all n indices are distinct and cover the range.",
        complexityRationale:
            "With load factor gamma greater than one, the expected number of keys surviving to level i falls geometrically, so total work and total bits are O(n). Rank is stored as a prefix array, so a lookup visits O(log n) levels in the worst case and O(1) expected.",
        uses: [
            "Compact static dictionaries and read-only hash tables",
            "Database indexes and file formats that need dense identifiers",
            "Deduplicating keys before storing them on disk",
        ],
        references: [
            "A. Limasset, G. Rizk, R. Chikhi, and P. Peterlongo, \"Fast and Scalable Minimal Perfect Hashing for Massive Key Sets\", SEA 2017",
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, hashing chapters",
        ],
        workedExample:
            "With keys alice, bob, carol, dave and gamma 2, level 0 has 8 buckets. Suppose alice and bob land alone, carol and dave collide. Level 0 sets two bits and assigns indices 0 and 1. carol and dave retry at level 1 with 4 buckets, both land alone, and receive indices 2 and 3. Lookup of carol sees a clear bit at level 0, descends, then finds a set bit at level 1 and returns 2.",
    },
};

export default module;

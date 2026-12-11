/**
 * bloomier-filter.ts - Bloomier Filter
 *
 * A Bloomier filter stores key -> value associations in a compact table instead
 * of only answering membership. Each key owns three table cells, and every cell
 * is the XOR of the values of the keys that touch it. If the key/cell graph is
 * peelable, the system solves in reverse peeling order; a lookup XORs the three
 * cells and checks a fingerprint to reject most absent keys.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const mix = (value: number): number => {
    let x = value >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    x = Math.imul(x, 0x7feb352d) >>> 0;
    x = (x ^ (x >>> 15)) >>> 0;
    x = Math.imul(x, 0x846ca68b) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
};

const hashKey = (key: string, seed: number, lane: number): number => {
    let h = (2166136261 ^ Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(lane + 1, 0x85ebca6b)) >>> 0;
    for (let i = 0; i < key.length; i += 1) {
        h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
    }
    return mix(h);
};

const fingerprint = (key: string): number => mix(hashKey(key, 0, 7)) & 0xff;

const encode = (key: string, payload: number): number => ((payload & 0xff) << 8) | fingerprint(key);

interface Peeled {
    positions: number[][];
    order: Array<{ key: number; cell: number }>;
}

const tryPeel = (keys: string[], seed: number, m: number): Peeled | null => {
    const positions = keys.map((key) => {
        const slots: number[] = [];
        for (let lane = 0; lane < 3; lane += 1) {
            let slot = hashKey(key, seed, lane) % m;
            while (slots.includes(slot)) slot = (slot + 1) % m;
            slots.push(slot);
        }
        return slots;
    });
    const members: number[][] = Array.from({ length: m }, () => []);
    positions.forEach((slots, key) => {
        for (const slot of slots) (members[slot] as number[]).push(key);
    });
    const degree = members.map((list) => list.length);
    const queue: number[] = [];
    degree.forEach((d, cell) => {
        if (d === 1) queue.push(cell);
    });
    const removed = new Set<number>();
    const order: Array<{ key: number; cell: number }> = [];
    while (queue.length > 0) {
        const cell = queue.shift() as number;
        if (degree[cell] !== 1) continue;
        const key = (members[cell] as number[]).find((candidate) => !removed.has(candidate));
        if (key === undefined) continue;
        removed.add(key);
        order.push({ key, cell });
        for (const other of positions[key] as number[]) {
            degree[other] = (degree[other] as number) - 1;
            if (degree[other] === 1) queue.push(other);
        }
    }
    return order.length === keys.length ? { positions, order } : null;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { entries?: Array<[string, number]>; query?: string } | null) ?? {};
    const rawEntries: Array<[string, number]> = Array.isArray(task.entries)
        ? task.entries.map((entry) => [String(entry[0]), Number(entry[1])] as [string, number])
        : [
              ["red", 1],
              ["green", 2],
              ["blue", 3],
              ["cyan", 4],
              ["magenta", 5],
          ];
    const entries: Array<[string, number]> = [...new Map(rawEntries).entries()];
    const query = typeof task.query === "string" ? task.query : "green";
    const keys = entries.map(([key]) => key);
    const n = keys.length;
    const m = Math.max(4, Math.ceil(1.6 * n) + 3);
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: [
                {
                    id: "empty-note",
                    type: "cell" as const,
                    label: "(empty)",
                    value: 0,
                    state: "idle" as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 0, col: 0 },
                },
            ],
            edges: [],
            description: "Empty input - nothing to store in the filter.",
            codeLineNumber: 8,
            layout: "grid",
            meta: { size: 0, query: "absent" },
        };
        return;
    }

    const table: number[] = Array.from({ length: m }, () => 0);

    const cells = (hot: Map<number, EntityState> = new Map()): VisualEntity[] =>
        table.map((value, index) => ({
            id: `cell-${index}`,
            type: "cell" as const,
            label: value === 0 ? "." : String(value),
            value,
            state: hot.get(index) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        }));

    const frame = (
        line: number,
        description: string,
        hot: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(hot),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    let chosen: Peeled | null = null;
    let nextSeed = 0;
    for (; nextSeed < 64 && chosen === null; nextSeed += 1) chosen = tryPeel(keys, nextSeed, m);
    if (chosen === null) {
        yield frame(8, "No seed produced a peelable key/cell graph for this table size.", new Map(), {
            accepted: false,
            payload: -1,
        });
        return;
    }
    const usedSeed = nextSeed - 1;
    const positions = chosen.positions;

    yield frame(0, `Bloomier filter: ${m} cells, all zero, for ${n} keys.`, new Map(), { size: m, keys: n });

    for (let key = 0; key < positions.length; key += 1) {
        const slots = positions[key] as number[];
        const hot = new Map<number, EntityState>(slots.map((slot) => [slot, "comparing"]));
        yield frame(1, `Hash "${keys[key]}" to cells ${slots.join(", ")}.`, hot, { key: keys[key] as string });
    }

    const members: number[][] = Array.from({ length: m }, () => []);
    positions.forEach((slots, key) => {
        for (const slot of slots) (members[slot] as number[]).push(key);
    });
    const degree = members.map((list) => list.length);
    const degreeHot = new Map<number, EntityState>();
    degree.forEach((d, cell) => {
        if (d === 1) degreeHot.set(cell, "active");
        else if (d >= 2) degreeHot.set(cell, "comparing");
    });
    yield frame(2, `Count keys per cell; ${degree.filter((d) => d === 1).length} cells are touched exactly once.`, degreeHot, {
        singletons: degree.filter((d) => d === 1).length,
    });

    const queue: number[] = [];
    degree.forEach((d, cell) => {
        if (d === 1) queue.push(cell);
    });
    const removed = new Set<number>();
    const peeling: Array<{ key: number; cell: number }> = [];
    while (queue.length > 0) {
        const cell = queue.shift() as number;
        if (degree[cell] !== 1) continue;
        const key = (members[cell] as number[]).find((candidate) => !removed.has(candidate));
        if (key === undefined) continue;
        yield frame(3, `Cell ${cell} has one unpeeled key "${keys[key]}"; it can be solved last among these.`, new Map([[cell, "pivot"]]), {
            cell,
            key: keys[key] as string,
        });
        removed.add(key);
        peeling.push({ key, cell });
        for (const other of positions[key] as number[]) {
            degree[other] = (degree[other] as number) - 1;
            if (degree[other] === 1) queue.push(other);
        }
        yield frame(4, `Remove "${keys[key]}"; ${removed.size} of ${n} keys peeled.`, new Map([[cell, "sorted"]]), {
            peeled: removed.size,
        });
    }

    for (let i = peeling.length - 1; i >= 0; i -= 1) {
        const { key, cell } = peeling[i] as { key: number; cell: number };
        let value = encode(keys[key] as string, entries[key]?.[1] ?? 0);
        for (const other of positions[key] as number[]) {
            if (other !== cell) value ^= table[other] as number;
        }
        table[cell] = value;
        const hot = new Map<number, EntityState>(positions[key]?.map((slot) => [slot, "active"]) ?? []);
        hot.set(cell, "sorted");
        yield frame(5, `Solve cell ${cell} for "${keys[key]}": XOR the other two cells into ${value}.`, hot, {
            cell,
            value,
        });
    }

    const querySlots = positions[keys.indexOf(query)] ?? (() => {
        const slots: number[] = [];
        for (let lane = 0; lane < 3; lane += 1) {
            let slot = hashKey(query, usedSeed, lane) % m;
            while (slots.includes(slot)) slot = (slot + 1) % m;
            slots.push(slot);
        }
        return slots;
    })();
    let recovered = 0;
    for (const slot of querySlots) {
        recovered ^= table[slot] as number;
        yield frame(6, `Lookup "${query}": XOR cell ${slot} into the running value ${recovered}.`, new Map([[slot, "comparing"]]), {
            slot,
            running: recovered,
        });
    }
    const accepted = (recovered & 0xff) === fingerprint(query);
    const payload = (recovered >> 8) & 0xff;
    yield frame(7, accepted ? `Fingerprint matches: "${query}" maps to value ${payload}.` : `Fingerprint mismatch: "${query}" is probably absent.`, new Map(), {
        accepted,
    });
    yield frame(8, `Done: ${n} associations stored, query "${query}" ${accepted ? `resolved to ${payload}` : "rejected"}.`, new Map(), {
        accepted,
        payload,
    });
}

const module: AlgorithmModule = {
    id: "bloomier-filter",
    name: "Bloomier Filter",
    category: "data-structures",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: {
        entries: [
            ["red", 1],
            ["green", 2],
            ["blue", 3],
            ["cyan", 4],
            ["magenta", 5],
        ],
        query: "green",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize a table of m cells with zero values",
        "hash each key to three distinct cell positions",
        "count how many keys touch each cell",
        "peel a cell that is touched by exactly one key",
        "record that key and cell, then remove the key",
        "assign cell values in reverse peeling order by XOR",
        "look up a key by XOR of its three cells",
        "check the stored fingerprint to accept or reject",
        "done: inserted keys return their associated values",
    ],
    education: {
        intuition:
            "A Bloomier filter generalizes a Bloom filter from membership to association. Every key owns a few table cells, and each cell holds the XOR of the values of the keys that own it. If the key/cell graph can be peeled down to nothing, the values are recovered by solving the last key first. A small fingerprint rides along with each value so most absent keys are rejected after lookup.",
        invariants: [
            "For every stored key, XORing its cells reproduces its encoded value.",
            "A peeled cell is touched by exactly one key that has not yet been removed.",
            "The peeling order is a topological order of the key/cell dependency graph.",
        ],
        correctness:
            "Peeling removes a key only when one of its cells has no other unpeeled owner, so that cell can be assigned last without affecting any other key. Processing the order in reverse assigns each cell from the already-solved cells of its key, which maintains the XOR equation for every peeled key. If all keys peel, every equation holds simultaneously. A lookup XORs the same cells, so a stored key recovers its payload exactly; the fingerprint check then rejects an absent key unless the recovered junk happens to match its fingerprint.",
        complexityRationale:
            "Each key owns three cells and each cell is visited once per incident key during peeling, so the work is linear in keys plus cells for a load factor that peels with high probability. A failed seed costs one more linear pass. The table stores m integers and the peeling order stores n pairs, both O(n) space.",
        uses: [
            "Compact key-value dictionaries in embedded systems",
            "Associative caches and routing tables with tiny memory budgets",
            "Approximate set queries that also need a small satellite value",
        ],
        references: [
            "B. Chazelle, J. Kilian, R. Rubinfeld, and A. Tal, \"The Bloomier Filter: An Efficient Data Structure for Static Support Lookup Tables\", SODA 2004",
            "T. M. Graf and D. Lemire, \"Xor Filters: Faster and Smaller Than Bloom and Cuckoo Filters\", ACM JEA 2020",
        ],
        workedExample:
            "With five keys and m = 11 cells, suppose red owns cells 2, 5, 9, green owns 2, 7, 10, and so on. Cell 5 may be touched only by red, so red is peeled first and cell 5 solved last. Reversing the order fills every cell so that XORing red's three cells gives its encoded value. Looking up green XORs 2, 7, 10, recovers value 2 with green's fingerprint, and accepts it.",
    },
};

export default module;

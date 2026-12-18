/**
 * swiss-table.ts – Swiss Table (Group-Probed Hash Table)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Swiss table is an open-addressing hash table that keeps a parallel array
 * of one-byte control values next to the keys. A control byte is either EMPTY,
 * DELETED, or a 7-bit fingerprint (H2) of the key's hash. Lookups scan whole
 * groups of slots at once – four here, sixteen in a production SSE2 table –
 * first comparing the cheap control bytes and only then the real keys.
 *
 * The H2 fingerprint rejects almost every wrong slot without touching the key
 * array, and the EMPTY marker lets a probe stop early: a key can never sit
 * past an empty slot in its probe sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / lookup / delete: O(1) expected, O(n) worst case
 *   Space:                    O(n), with one control byte per slot
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every slot is a cell labeled key and control byte.
 *   - Slots in the current probe group are YELLOW (comparing).
 *   - The matching or newly written slot is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Load factor never exceeds 7/8 after an insert.
 *   - A lookup stops at the first group containing an EMPTY control byte.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const GROUP = 4;
const EMPTY = 128;
const DELETED = 127;

interface SwissOp {
    op: "insert" | "lookup" | "delete";
    key: number;
}

interface SwissTask {
    operations?: SwissOp[];
}

/** 32-bit integer mix (murmur-style finalizer). */
function mix32(value: number): number {
    let h = value | 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h ^= h >>> 16;
    return h >>> 0;
}

/** A tiny Swiss table with group probing and control bytes. */
class SwissTable {
    keys: Array<number | null>;
    ctrl: number[];
    size = 0;
    probes = 0;

    constructor(public capacity = 8) {
        this.keys = new Array<number | null>(capacity).fill(null);
        this.ctrl = new Array<number>(capacity).fill(EMPTY);
    }

    private h2(key: number): number {
        return ((mix32(key) >>> 8) % 126) + 1;
    }

    /**
     * Probe for a key.
     *
     * @returns The matching slot, or the slot where the key should be written.
     */
    find(key: number): { found: boolean; slot: number; group: number[] } {
        const mask = this.capacity - 1;
        const h2 = this.h2(key);
        const start = mix32(key) & mask;
        const groupStart = start & ~(GROUP - 1);
        let firstFree = -1;
        const visited: number[] = [];

        for (let g = 0; g < this.capacity / GROUP; g += 1) {
            const base = (groupStart + g * GROUP) & mask;
            let hasEmpty = false;
            for (let i = 0; i < GROUP; i += 1) {
                const slot = (base + i) & mask;
                visited.push(slot);
                this.probes += 1;
                const control = this.ctrl[slot] ?? EMPTY;
                if (control === h2 && this.keys[slot] === key) {
                    return { found: true, slot, group: visited };
                }
                if (control === EMPTY && firstFree === -1) {
                    firstFree = slot;
                }
                if (control === EMPTY) {
                    hasEmpty = true;
                }
                if (control === DELETED && firstFree === -1) {
                    firstFree = slot;
                }
            }
            if (hasEmpty) {
                break;
            }
        }
        return { found: false, slot: firstFree, group: visited };
    }

    insert(key: number): number {
        const result = this.find(key);
        if (result.found) {
            return result.slot;
        }
        const slot = result.slot;
        if (slot === -1) {
            return -1;
        }
        this.keys[slot] = key;
        this.ctrl[slot] = this.h2(key);
        this.size += 1;
        if (this.size > Math.floor((this.capacity * 7) / 8)) {
            this.grow();
        }
        return slot;
    }

    lookup(key: number): boolean {
        return this.find(key).found;
    }

    remove(key: number): boolean {
        const result = this.find(key);
        if (!result.found) {
            return false;
        }
        this.keys[result.slot] = null;
        this.ctrl[result.slot] = DELETED;
        this.size -= 1;
        return true;
    }

    grow(): void {
        const oldKeys = this.keys.filter((key): key is number => key !== null);
        this.capacity *= 2;
        this.keys = new Array<number | null>(this.capacity).fill(null);
        this.ctrl = new Array<number>(this.capacity).fill(EMPTY);
        this.size = 0;
        for (const key of oldKeys) {
            this.insert(key);
        }
    }

    entries(): number[] {
        return this.keys.filter((key): key is number => key !== null).sort((a, b) => a - b);
    }
}

/** Render the slot array as grid cells. */
function makeCells(
    table: SwissTable,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const controlLabel = (control: number): string => {
        if (control === EMPTY) {
            return "E";
        }
        if (control === DELETED) {
            return "D";
        }
        return control.toString(16).padStart(2, "0");
    };
    return table.keys.map((key, slot) => ({
        id: `slot-${slot}`,
        type: "cell",
        label: `${key === null ? "·" : key} ${controlLabel(table.ctrl[slot] ?? EMPTY)}`,
        value: key ?? -1,
        state: states.get(slot) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: slot },
    }));
}

/**
 * The Swiss Table generator.
 *
 * @param input `{ operations }` – insert / lookup / delete on integer keys.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SwissTask | null) ?? {};
    const operations = task.operations ?? [
        { op: "insert", key: 10 },
        { op: "insert", key: 20 },
        { op: "insert", key: 30 },
        { op: "insert", key: 40 },
        { op: "insert", key: 50 },
        { op: "insert", key: 60 },
        { op: "insert", key: 70 },
        { op: "insert", key: 80 },
        { op: "lookup", key: 30 },
        { op: "lookup", key: 99 },
        { op: "delete", key: 20 },
        { op: "lookup", key: 20 },
        { op: "insert", key: 90 },
    ];

    const table = new SwissTable(8);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: "Swiss table – eight empty slots, four slots per probe group.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { capacity: table.capacity, size: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `h = hash(key); h2 = 7-bit fingerprint; start = h mod ${table.capacity}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { capacity: table.capacity, size: table.size },
    };
    step += 1;

    let firstInsert = true;
    let firstLookup = true;
    for (const operation of operations) {
        table.probes = 0;
        const beforeCapacity = table.capacity;
        if (firstInsert && operation.op === "insert") {
            yield {
                stepNumber: step,
                entities: makeCells(table),
                edges: [],
                description: `For each probe group from start ${operation.key % table.capacity}:`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { capacity: table.capacity, size: table.size },
            };
            step += 1;
        }
        if (operation.op === "insert") {
            const result = table.find(operation.key);
            const states = new Map<number, EntityState>();
            for (const slot of result.group) {
                if (states.get(slot) !== "sorted") {
                    states.set(slot, "comparing");
                }
            }
            const slot = table.insert(operation.key);
            if (slot >= 0) {
                states.set(slot, "sorted");
            }
            yield {
                stepNumber: step,
                entities: makeCells(table, states),
                edges: [],
                description: `Insert ${operation.key}: ${table.probes} control bytes compared, placed in slot ${slot}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    op: "insert",
                    key: operation.key,
                    probes: table.probes,
                    size: table.size,
                    capacity: table.capacity,
                },
            };
            step += 1;
            if (firstInsert) {
                firstInsert = false;
                yield {
                    stepNumber: step,
                    entities: makeCells(table),
                    edges: [],
                    description: `Write ${operation.key} at the first free slot and set its control byte.`,
                    codeLineNumber: 7,
                    layout: "grid",
                    meta: {
                        op: "insert",
                        key: operation.key,
                        size: table.size,
                        capacity: table.capacity,
                    },
                };
                step += 1;
            }
            if (table.capacity !== beforeCapacity) {
                yield {
                    stepNumber: step,
                    entities: makeCells(table),
                    edges: [],
                    description: `Load factor above 7/8 – rehashed into ${table.capacity} slots.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { op: "grow", capacity: table.capacity, size: table.size },
                };
                step += 1;
            }
        } else if (operation.op === "lookup") {
            const result = table.find(operation.key);
            if (firstLookup && result.found) {
                firstLookup = false;
                yield {
                    stepNumber: step,
                    entities: makeCells(table),
                    edges: [],
                    description: `Control byte matched for ${operation.key}; compare the full key.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: {
                        op: "key-compare",
                        key: operation.key,
                        found: result.found,
                        size: table.size,
                        capacity: table.capacity,
                    },
                };
                step += 1;
            }
            const states = new Map<number, EntityState>();
            for (const slot of result.group) {
                states.set(slot, "comparing");
            }
            if (result.found) {
                states.set(result.slot, "sorted");
            }
            yield {
                stepNumber: step,
                entities: makeCells(table, states),
                edges: [],
                description: `Lookup ${operation.key}: ${result.found ? "found" : "absent"} after ${table.probes} control bytes.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: {
                    op: "lookup",
                    key: operation.key,
                    found: result.found,
                    probes: table.probes,
                    size: table.size,
                    capacity: table.capacity,
                },
            };
            step += 1;
        } else {
            const result = table.find(operation.key);
            const states = new Map<number, EntityState>();
            for (const slot of result.group) {
                states.set(slot, "comparing");
            }
            const removed = table.remove(operation.key);
            if (removed) {
                states.set(result.slot, "visited");
            }
            yield {
                stepNumber: step,
                entities: makeCells(table, states),
                edges: [],
                description: `Delete ${operation.key}: ${removed ? "slot tombstoned" : "not present"}.`,
                codeLineNumber: 8,
                layout: "grid",
                meta: {
                    op: "delete",
                    key: operation.key,
                    removed,
                    probes: table.probes,
                    size: table.size,
                    capacity: table.capacity,
                },
            };
            step += 1;
        }
    }

    const entries = table.entries();
    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Done – ${entries.length} keys in ${table.capacity} slots: [${entries.join(", ")}].`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { entries, size: table.size, capacity: table.capacity },
    };
}

/** The Swiss Table module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Open addressing wastes time comparing full keys. A Swiss table stores a one-byte fingerprint per slot next to the keys, so a probe can reject a group of slots by comparing cheap control bytes first. The same bytes mark empty and deleted slots, which tells the probe when to stop.",
        invariants: [
            "A slot is either empty, deleted, or holds the fingerprint of its key.",
            "The key of a slot always hashes to the fingerprint stored in its control byte.",
            "A key never lies past an EMPTY slot in its probe sequence.",
            "After insertion the load factor is at most 7/8.",
        ],
        correctness:
            "Probing follows a fixed group sequence determined only by the hash, so equal keys visit the same slots. The first EMPTY control byte proves the key is absent beyond it, which justifies stopping early. Fingerprints only filter candidates; the final equality test on the key prevents false positives. Deletions leave a tombstone instead of an empty slot so later probes do not stop prematurely.",
        complexityRationale:
            "With a load factor bounded by 7/8, the expected probe length is constant, and each group scan touches a constant number of slots, so operations are O(1) expected. A resize doubles capacity and reinserts n keys, O(n), but is amortized over the insertions since the last doubling. One control byte per slot adds a constant factor to O(n) space.",
        uses: [
            "High-throughput hash maps such as Abseil flat_hash_map",
            "Database hash indexes and join hash tables",
            "Caches and symbol tables that need short probe chains",
            "Any open-addressing table where key comparisons are expensive",
        ],
        references: [
            'M. Usui, "Swiss Tables and capacity_bytes", CppCon, 2018',
            'Abseil documentation, "Designing a Fast, Efficient, Cache-friendly Hash Table"',
            'H. B. Keller, "Swiss Table: An Efficient Hash Table Design", 2017',
        ],
        workedExample:
            "With eight slots and keys 10, 20, ..., 80, the eighth insertion pushes the load factor to 8/8, above 7/8, so the table doubles to sixteen slots and reinserts the keys. Looking up 30 scans the group containing its hash position: two control bytes mismatch, one equals 30's fingerprint and the key compares equal. Looking up 99 hits an EMPTY byte and stops after one group.",
    },
    id: "swiss-table",
    name: "Swiss Table",
    category: "data-structures",
    complexity: { time: "O(1) expected ops", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "insert", key: 10 },
            { op: "insert", key: 20 },
            { op: "insert", key: 30 },
            { op: "insert", key: 40 },
            { op: "insert", key: 50 },
            { op: "insert", key: 60 },
            { op: "insert", key: 70 },
            { op: "insert", key: 80 },
            { op: "lookup", key: 30 },
            { op: "lookup", key: 99 },
            { op: "delete", key: 20 },
            { op: "lookup", key: 20 },
            { op: "insert", key: 90 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate 2^k slots, all control bytes EMPTY",
        "h ← hash(key); h2 ← 7-bit fingerprint; start ← h mod capacity",
        "for each probe group from start:",
        "  compare the group's control bytes with h2",
        "  on a control match, compare the full key",
        "  stop when the group contains an EMPTY byte",
        "insert: write key at the first free slot and set its control byte",
        "delete: replace the control byte with DELETED",
        "grow and rehash when load factor exceeds 7/8",
        "done: return the stored key set",
    ],
};

export default module;

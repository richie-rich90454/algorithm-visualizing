/**
 * binary-fuse-filter.ts – Binary Fuse Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary fuse filter, described by Graf and Lemire in 2022, is a compact
 * probabilistic set: it answers "is x in the set?" with no false negatives and
 * a small false-positive rate. The structure is an array of 8-bit
 * fingerprints split into three segments. Each key is hashed to one slot in
 * each segment, and the slots are filled so that
 *
 *   slot₁(x) XOR slot₂(x) XOR slot₃(x) = fingerprint(x)
 *
 * for every stored key. Construction is a peeling process: find a slot used by
 * exactly one unplaced key, record that key, and remove it; repeat. The
 * recorded keys are then assigned in reverse, each filling its slot with the
 * fingerprint XOR the other two (already filled) slots. A query computes the
 * same three slots and compares the XOR with the key's fingerprint.
 *
 * Binary fuse filters improve on XOR filters by choosing segment sizes that
 * suit the hash distribution, which lowers the space overhead to about 1.125
 * bytes per key while keeping construction fast.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected construction, O(1) per query
 *   Space: O(n) slots of one byte each
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are fingerprint slots; an empty slot is labeled "·".
 *   - The slot being peeled is PINK (active).
 *   - Slots filled during assignment are GREEN (sorted).
 *   - The three slots of a query are YELLOW (comparing); a match is BLUE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No false negatives: every inserted key always matches.
 *   - False positives are possible and are bounded by the 8-bit fingerprint.
 *   - Immutable once built; lookups need only the fingerprint array.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Sixteen keys that fit comfortably in a small filter. */
const DEFAULT_INPUT = [15, 23, 37, 41, 58, 66, 79, 84, 97, 103, 111, 126, 134, 148, 152, 167];

/** Keys that were never inserted, used to demonstrate false positives. */
const PROBES = [1, 2, 3, 4, 5, 6];

/**
 * A small, fully deterministic 32-bit mix function (SplitMix32 finalizer).
 *
 * @param value The value to mix.
 * @returns A well-distributed unsigned 32-bit hash.
 */
function splitmix32(value: number): number {
    let z = (value + 0x9e3779b9) >>> 0;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
    return (z ^ (z >>> 15)) >>> 0;
}

/**
 * Build the array of fingerprint slots for a frame.
 *
 * @param slots The current fingerprint of every slot (0 means empty).
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with zeroed positions for the layout engine.
 */
function makeSlots(slots: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return slots.map((value, index) => ({
        id: `slot-${index}`,
        type: "bar" as const,
        label: value === 0 ? "·" : value.toString(16).padStart(2, "0"),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Binary Fuse Filter generator.
 *
 * @param input The keys to insert (an array of numbers).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = Array.isArray(input) ? (input as number[]) : [...DEFAULT_INPUT];
    // Duplicate keys would make a slot's degree ambiguous, so deduplicate them.
    const keys = [...new Set(raw.map(Number))];
    if (keys.length === 0) {
        keys.push(0);
    }

    let step = 0;
    let attempts = 0;
    let falsePositives = 0;

    const build = (
        slots: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeSlots(slots, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { keys: keys.length, attempts, falsePositives, ...meta },
        };
        step += 1;
        return frame;
    };

    // ------------------------------------------------------------------
    // Try sizes (and hash salts) until the peeling process succeeds.
    // ------------------------------------------------------------------
    let size = 0;
    let segment = 0;
    let positions: number[][] = [];
    let fingerprints: number[] = [];
    let peelStack: Array<[number, number]> = [];

    for (let attempt = 0; attempt < 8; attempt += 1) {
        attempts = attempt + 1;
        const base = Math.max(9, Math.ceil(keys.length * (1.125 + attempt * 0.125)));
        size = base + ((3 - (base % 3)) % 3);
        segment = size / 3;

        positions = keys.map((key) => {
            const hash = splitmix32(key ^ Math.imul(attempt + 1, 0x85ebca6b));
            return [
                hash % segment,
                segment + ((hash >>> 8) % segment),
                2 * segment + ((hash >>> 16) % segment),
            ];
        });
        fingerprints = keys.map((key) => {
            const hash = splitmix32(key ^ Math.imul(attempt + 1, 0x85ebca6b));
            return (hash >>> 24) & 0xff || 1;
        });

        const degree = new Array<number>(size).fill(0);
        const adjacency: number[][] = Array.from({ length: size }, () => []);
        positions.forEach((triple, keyIndex) => {
            for (const slot of triple) {
                degree[slot] = (degree[slot] ?? 0) + 1;
                adjacency[slot]?.push(keyIndex);
            }
        });

        const queue: number[] = [];
        for (let slot = 0; slot < size; slot += 1) {
            if (degree[slot] === 1) {
                queue.push(slot);
            }
        }
        const peeled = new Array<boolean>(keys.length).fill(false);
        peelStack = [];
        let head = 0;
        while (head < queue.length) {
            const slot = queue[head] ?? 0;
            head += 1;
            if (degree[slot] !== 1) {
                continue;
            }
            const keyIndex = (adjacency[slot] ?? []).find((index) => !peeled[index]);
            if (keyIndex === undefined) {
                continue;
            }
            peeled[keyIndex] = true;
            peelStack.push([keyIndex, slot]);
            for (const other of positions[keyIndex] ?? []) {
                degree[other] = (degree[other] ?? 0) - 1;
                if (degree[other] === 1) {
                    queue.push(other);
                }
            }
        }

        if (peelStack.length === keys.length) {
            break;
        }
    }

    if (peelStack.length !== keys.length) {
        yield build(
            new Array<number>(size).fill(0),
            new Map(),
            "Construction failed: the peel stalled, so membership is undecided.",
            6,
            { failed: true },
        );
        return;
    }

    // Frame 0: the empty structure.
    yield build(
        new Array<number>(size).fill(0),
        new Map(),
        "Initial filter – three empty segments.",
        0,
        {
            slots: size,
            segment,
            fingerprints: [],
        },
    );

    // Frame: all keys hashed to their triples.
    yield build(
        new Array<number>(size).fill(0),
        new Map(),
        `${keys.length} keys hashed to one slot per segment; fingerprints ${fingerprints.map((f) => f.toString(16)).join(" ")}.`,
        1,
        { slots: size, segment, fingerprints: [...fingerprints], positions: positions.flat() },
    );

    // ------------------------------------------------------------------
    // Peeling: record a key for every slot that becomes degree one.
    // ------------------------------------------------------------------
    const peeledDisplay = new Array<number>(size).fill(0);
    for (let index = 0; index < peelStack.length; index += 1) {
        const [keyIndex, slot] = peelStack[index] ?? [0, 0];
        peeledDisplay[slot] = fingerprints[keyIndex] ?? 1;
        yield build(
            peeledDisplay,
            new Map<number, EntityState>([[slot, "active"]]),
            `Peeled key ${keys[keyIndex]} through slot ${slot} (${index + 1}/${keys.length}).`,
            2,
            { slot, key: keys[keyIndex] ?? 0, stackSize: index + 1 },
        );
    }

    // ------------------------------------------------------------------
    // Assignment in reverse peel order.
    // ------------------------------------------------------------------
    const slots = new Array<number>(size).fill(0);
    for (let index = peelStack.length - 1; index >= 0; index -= 1) {
        const [keyIndex, slot] = peelStack[index] ?? [0, 0];
        const triple = positions[keyIndex] ?? [];
        const others = triple.filter((position) => position !== slot);
        const value =
            (fingerprints[keyIndex] ?? 1) ^
            (slots[others[0] ?? 0] ?? 0) ^
            (slots[others[1] ?? 0] ?? 0);
        slots[slot] = value;
        yield build(
            slots,
            new Map<number, EntityState>([[slot, "sorted"]]),
            `Assigned slot ${slot} = fingerprint(${keys[keyIndex]}) XOR the other two slots = ${value.toString(16)}.`,
            3,
            { slot, key: keys[keyIndex] ?? 0 },
        );
    }

    // ------------------------------------------------------------------
    // Queries: every key must match, and non-keys usually must not.
    // ------------------------------------------------------------------
    const queries = [
        ...keys.map((key) => ({ key, present: true })),
        ...PROBES.map((key) => ({ key, present: false })),
    ];
    for (const query of queries) {
        const hash = splitmix32(query.key ^ Math.imul(attempts, 0x85ebca6b));
        const triple = [
            hash % segment,
            segment + ((hash >>> 8) % segment),
            2 * segment + ((hash >>> 16) % segment),
        ];
        const fingerprint = (hash >>> 24) & 0xff || 1;
        const combined =
            (slots[triple[0] ?? 0] ?? 0) ^
            (slots[triple[1] ?? 0] ?? 0) ^
            (slots[triple[2] ?? 0] ?? 0);
        const match = combined === fingerprint;
        if (match && !query.present) {
            falsePositives += 1;
        }

        yield build(
            slots,
            new Map<number, EntityState>(
                triple.map((slot) => [slot, "comparing"] as [number, EntityState]),
            ),
            `Query ${query.key}: XOR of slots ${triple.join(", ")} is ${combined.toString(16)}, fingerprint ${fingerprint.toString(16)}.`,
            4,
            { query: query.key, expected: query.present, match, combined, fingerprint },
        );

        yield build(
            slots,
            new Map<number, EntityState>(
                triple.map((slot) => [slot, match ? "visited" : "idle"] as [number, EntityState]),
            ),
            match
                ? `${query.key} matches – probably present${query.present ? " (it is)" : " (false positive)"}.`
                : `${query.key} does not match – definitely absent.`,
            5,
            { query: query.key, expected: query.present, match },
        );
    }

    yield build(
        slots,
        new Map(),
        `Done – ${keys.length} keys, ${size} slots, ${falsePositives} false positive${falsePositives === 1 ? "" : "s"} in ${queries.length} queries.`,
        6,
        { slots: size, segment, falsePositives },
    );
}

/** The Binary Fuse Filter module, registered with the engine. */
const module: AlgorithmModule = {
    id: "binary-fuse-filter",
    name: "Binary Fuse Filter",
    category: "searching",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: pick an array size and split it into three segments",
        "hash each key to one slot per segment and keep its 8-bit fingerprint",
        "peel: remove a slot used by exactly one key, push that key on a stack; if stuck, grow and rebuild",
        "pop the stack in reverse: set the slot so the key's three slots xor to its fingerprint",
        "query x: xor the three slots for x and compare the result with x's fingerprint",
        "on a match report 'probably present'; otherwise report 'definitely absent'",
        "done: membership answers have no false negatives",
    ],
    education: {
        intuition:
            "Store a short fingerprint of each key instead of the key itself, spread across three regions of one array. If the three slots of a key always xor to its fingerprint, then a lookup is just an xor and a comparison. The clever part is building it: keys that own a slot nobody else wants can be set aside, removed, and handled last, which leaves a small core that is easy to resolve. Reversing that order fills the slots deterministically.",
        invariants: [
            "For every stored key, the xor of its three slots equals its fingerprint.",
            "Each slot is written at most once during assignment.",
            "A query that fails the fingerprint comparison is definitely absent.",
        ],
        correctness:
            "Peeling removes a key only when one of its slots is uniquely owned, so that slot can be assigned later without disturbing any other key: the other two slots are either already fixed or will be fixed before it in reverse order. Assigning slot = fingerprint XOR other two therefore establishes the key's invariant, and no later assignment touches its slots. At query time a stored key recomputes the same triple and the same fingerprint, so the xor matches: there are no false negatives. A non-key can only collide accidentally, which is the false-positive case.",
        complexityRationale:
            "Hashing n keys is O(n). Peeling visits each slot a constant number of times, so construction is O(n) expected, with a constant expected number of retries at 1.125 bytes per key. A query is three hash computations and three array reads, O(1). Space is the fingerprint array, one byte per slot.",
        uses: [
            "Compact set membership in databases and storage engines",
            "Blocking cheap negative lookups before an expensive disk read",
            "Anywhere a Bloom filter's space would be wasted and no deletions are needed",
        ],
        references: [
            "Graf, T. M. and Lemire, D. (2022). Binary fuse filters: fast and smaller than xor filters.",
            "Fan, B., Andersen, D. G., Kaminsky, M., and Mitzenmacher, M. D. (2014). Cuckoo filter.",
            "Bloom, B. H. (1970). Space/time trade-offs in hash coding with allowable errors.",
        ],
        workedExample:
            "Insert the single key 42 with slots 1, 4, 7 and fingerprint f. Peeling removes 42 through slot 4, then assignment sets slot 4 = f XOR slot 1 XOR slot 7 = f when the others are empty. Querying 42 xors the three slots and gets f back, so it reports 'probably present'. Querying 43, whose slots are different, almost surely xors to something other than its fingerprint and reports 'definitely absent'.",
    },
};

export default module;

/**
 * vacuum-filter.ts – Vacuum filter
 *
 * Approximate membership filter built from small sorted buckets plus a victim
 * cache. Each key is hashed once: the low bits pick the bucket, the remaining
 * bits form the fingerprint stored in a sorted slot. Inserts fill a bucket in
 * sorted order, a full bucket parks the fingerprint in the victim cache, and a
 * delete pulls a victim back into the slot it frees. Fingerprints carry a
 * count, so two keys that collide never hide each other.
 *
 * Time:  O(1) expected per operation
 * Space: O(buckets·slots + victim capacity)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    fp: number;
    count: number;
    home: number;
}

interface Operation {
    op: "insert" | "lookup" | "delete";
    key: string;
}

interface Task {
    buckets?: number;
    slots?: number;
    victimCapacity?: number;
    operations?: Operation[];
}

const FP_SPACE = 16;

function hashKey(key: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < key.length; i += 1) {
        hash ^= key.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const bucketCount = Math.max(1, Math.floor(task.buckets ?? 2));
    const slotCount = Math.max(1, Math.floor(task.slots ?? 2));
    const victimCapacity = Math.max(0, Math.floor(task.victimCapacity ?? 1));
    const operations: Operation[] =
        task.operations && task.operations.length > 0
            ? task.operations.map((operation) => ({
                  op: operation.op,
                  key: String(operation.key),
              }))
            : [
                  { op: "insert", key: "alpha" },
                  { op: "insert", key: "beta" },
                  { op: "insert", key: "gamma" },
                  { op: "insert", key: "delta" },
                  { op: "insert", key: "epsilon" },
                  { op: "insert", key: "zeta" },
                  { op: "insert", key: "eta" },
                  { op: "insert", key: "theta" },
                  { op: "lookup", key: "beta" },
                  { op: "delete", key: "beta" },
                  { op: "lookup", key: "beta" },
                  { op: "insert", key: "iota" },
                  { op: "lookup", key: "alpha" },
              ];

    const buckets: Entry[][] = Array.from({ length: bucketCount }, () => []);
    const victim: Entry[] = [];
    let step = 0;
    let lookups = 0;
    let misses = 0;

    const findEntry = (list: Entry[], fp: number): Entry | undefined =>
        list.find((entry) => entry.fp === fp);

    const place = (list: Entry[], entry: Entry): void => {
        list.push(entry);
        list.sort((a, b) => a.fp - b.fp);
    };

    const entitiesOf = (hotBucket: number, hotFp: number, hotVictim: boolean): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        buckets.forEach((bucket, bucketIndex) => {
            for (let slot = 0; slot < slotCount; slot += 1) {
                const entry = bucket[slot];
                let state: EntityState = "idle";
                if (entry) {
                    state =
                        bucketIndex === hotBucket && entry.fp === hotFp ? "comparing" : "unvisited";
                }
                entities.push({
                    id: `b-${bucketIndex}-${slot}`,
                    type: "cell" as const,
                    label: entry ? (entry.count > 1 ? `${entry.fp}×${entry.count}` : String(entry.fp)) : "-",
                    value: entry?.fp ?? -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: bucketIndex, col: slot },
                });
            }
        });
        for (let slot = 0; slot < victimCapacity; slot += 1) {
            const entry = victim[slot];
            entities.push({
                id: `v-${slot}`,
                type: "cell" as const,
                label: entry
                    ? `${entry.fp}${entry.count > 1 ? `×${entry.count}` : ""}→${entry.home}`
                    : "-",
                value: entry?.fp ?? -1,
                state: entry && hotVictim ? "active" : entry ? "highlight" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: bucketCount, col: slot },
            });
        }
        return entities;
    };

    const snap = (
        description: string,
        line: number,
        hotBucket: number,
        hotFp: number,
        hotVictim: boolean,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entitiesOf(hotBucket, hotFp, hotVictim),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid" as const,
            meta: {
                buckets: bucketCount,
                slots: slotCount,
                victim: victim.length,
                entries: buckets.reduce((sum, bucket) => sum + bucket.length, 0) + victim.length,
                lookups,
                misses,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Vacuum filter: ${bucketCount} bucket(s) of ${slotCount} slot(s) plus ${victimCapacity} victim slot(s).`,
        0,
        -1,
        -1,
        false,
    );

    for (const operation of operations) {
        const hash = hashKey(operation.key);
        const home = hash % bucketCount;
        const fp = hash % FP_SPACE;
        yield snap(
            `${operation.op} "${operation.key}": hash ${hash}, bucket ${home}, fingerprint ${fp}.`,
            1,
            home,
            fp,
            false,
            { op: operation.op, key: operation.key },
        );

        if (operation.op === "lookup") {
            lookups += 1;
            const result =
                findEntry(buckets[home] ?? [], fp) !== undefined || findEntry(victim, fp) !== undefined;
            if (!result) misses += 1;
            yield snap(
                `Lookup "${operation.key}": ${result ? "fingerprint found" : "fingerprint absent"} in bucket ${home} and the victim cache.`,
                4,
                home,
                fp,
                result,
                { op: "lookup", key: operation.key, result },
            );
            continue;
        }

        if (operation.op === "delete") {
            const bucket = buckets[home] ?? [];
            const inBucket = findEntry(bucket, fp);
            let touched = inBucket !== undefined;
            let removed = false;
            if (inBucket) {
                inBucket.count -= 1;
                removed = inBucket.count <= 0;
                if (removed) bucket.splice(bucket.indexOf(inBucket), 1);
            } else {
                const inVictim = findEntry(victim, fp);
                if (inVictim) {
                    touched = true;
                    inVictim.count -= 1;
                    if (inVictim.count <= 0) victim.splice(victim.indexOf(inVictim), 1);
                }
            }
            if (removed) {
                const waiting = victim.findIndex((entry) => entry.home === home);
                if (waiting >= 0) {
                    const [moved] = victim.splice(waiting, 1);
                    if (moved) place(bucket, moved);
                }
            }
            yield snap(
                `Delete "${operation.key}": ${touched ? "removed a fingerprint" : "no slot held it"}; a freed slot is refilled from the victim cache when possible.`,
                5,
                home,
                fp,
                false,
                { op: "delete", key: operation.key },
            );
            continue;
        }

        const bucket = buckets[home] ?? [];
        const existing = findEntry(bucket, fp);
        if (existing) {
            existing.count += 1;
            yield snap(
                `Insert "${operation.key}": fingerprint ${fp} is already in bucket ${home}, so its count rises to ${existing.count}.`,
                2,
                home,
                fp,
                false,
                { op: "insert", key: operation.key },
            );
            continue;
        }
        if (bucket.length < slotCount) {
            place(bucket, { fp, count: 1, home });
            yield snap(
                `Insert "${operation.key}": store fingerprint ${fp} in sorted order in bucket ${home}.`,
                2,
                home,
                fp,
                false,
                { op: "insert", key: operation.key },
            );
            continue;
        }

        const parked = findEntry(victim, fp);
        if (parked) {
            parked.count += 1;
        } else {
            if (victim.length >= victimCapacity) {
                const dropped = victim.shift();
                yield snap(
                    `Victim cache is full: discard the oldest parked fingerprint ${dropped?.fp ?? 0}.`,
                    6,
                    home,
                    fp,
                    false,
                    { op: "insert", key: operation.key },
                );
            }
            victim.push({ fp, count: 1, home });
        }
        yield snap(
            `Bucket ${home} is full: park fingerprint ${fp} in the victim cache instead.`,
            3,
            home,
            fp,
            true,
            { op: "insert", key: operation.key },
        );
    }

    const finalFrame = snap(
        `Done: ${lookups} lookup(s), ${misses} reported absent; a stored key is never reported absent while its fingerprint remains.`,
        7,
        -1,
        -1,
        false,
    );
    yield finalFrame;
}

const module: AlgorithmModule = {
    id: "vacuum-filter",
    name: "Vacuum Filter",
    category: "data-structures",
    complexity: { time: "O(1) expected", space: "O(buckets·slots)" },
    defaultInput: {
        buckets: 2,
        slots: 2,
        victimCapacity: 1,
        operations: [
            { op: "insert", key: "alpha" },
            { op: "insert", key: "beta" },
            { op: "insert", key: "gamma" },
            { op: "insert", key: "delta" },
            { op: "insert", key: "epsilon" },
            { op: "insert", key: "zeta" },
            { op: "insert", key: "eta" },
            { op: "insert", key: "theta" },
            { op: "lookup", key: "beta" },
            { op: "delete", key: "beta" },
            { op: "lookup", key: "beta" },
            { op: "insert", key: "iota" },
            { op: "lookup", key: "alpha" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize m buckets of b slots and an empty victim cache",
        "hash the key to a fingerprint and a bucket index",
        "insert: place the fingerprint in sorted order inside its bucket",
        "if the bucket is full, park the fingerprint in the victim cache",
        "lookup: scan the bucket slots and the victim cache for the fingerprint",
        "delete: remove the fingerprint, then refill the bucket from the victim cache",
        "if the victim cache overflows, discard its oldest entry",
        "done: every stored key reports membership without a false negative",
    ],
    education: {
        intuition:
            "A vacuum filter trades exact keys for short fingerprints grouped into cache-friendly buckets. Because each bucket is small and sorted, a lookup touches one cache line. The victim cache is the vacuum: when a delete frees a slot, a parked entry is pulled back in, and when an insert finds no room, the entry is parked instead of lost. Counts on each fingerprint keep colliding keys independent.",
        invariants: [
            "Every bucket holds at most b fingerprints, sorted by fingerprint.",
            "A lookup for a stored fingerprint succeeds in its home bucket or in the victim cache.",
            "A fingerprint's count equals the number of live keys that map to it.",
        ],
        correctness:
            "Insert either increments a matching fingerprint, stores it in its home bucket, or parks it in the victim cache, so every live key is represented. Lookup scans both places, so it can only miss a key if its fingerprint was dropped, which happens only when the filter is over capacity. Delete decrements the count and never removes a fingerprint still shared by another key; a freed home-bucket slot is refilled from a victim with the same home, so moved entries remain findable. Hence there are no false negatives while the filter is within capacity, and the only errors are fingerprint collisions, which cause false positives.",
        complexityRationale:
            "Hashing is O(key length). A bucket holds a constant number of slots, so insert, lookup, and delete touch a constant number of entries plus the victim cache of constant size, giving O(1) expected time. Storage is the bucket array plus the victim cache, O(buckets·slots) entries.",
        uses: [
            "Network routers and firewalls tracking flows in compact tables",
            "Storage systems that must support deletes, unlike plain Bloom filters",
            "Databases and caches answering membership queries before a disk read",
        ],
        references: [
            "Bender, Johnson, Kuszmaul, Medjedovic, Montes, Shetty, Spillance, and Tagatac, Don't Thrash: How to Cache Your Hash on Flash (VLDB 2012)",
            "Bloom, Space/Time Trade-offs in Hash Coding with Allowable Errors (1970)",
            "Fan, Andersen, Kaminsky, and Mitzenmacher, Cuckoo Filter: Practically Better Than Bloom (CoNEXT 2014)",
        ],
        workedExample:
            "With two buckets of two slots and one victim slot, inserting alpha, beta, gamma, delta fills both buckets. Inserting epsilon parks its fingerprint in the victim slot. Deleting a fingerprint from a bucket pulls epsilon back into that bucket, and a later insert that overflows the victim cache discards the oldest parked fingerprint.",
    },
};

export default module;

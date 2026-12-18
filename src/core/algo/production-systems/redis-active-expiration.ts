/**
 * redis-active-expiration.ts - Redis Key Expiration (Lazy plus Active)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Redis stores an absolute expiration time per key that has a TTL. Two
 * mechanisms remove expired keys. Lazily, a lookup first checks the expiration
 * and deletes the key if it is already dead. Actively, a periodic cycle samples
 * a batch of keys carrying a TTL, deletes the expired ones, and repeats while
 * more than a quarter of the sample was expired. That adaptive loop keeps memory
 * bounded without scanning the whole keyspace. This demo samples in a
 * deterministic rotation so the trace is reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per access, O(samples) per active cycle
 *   Space: O(k) for k keys carrying a TTL
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per key shows its remaining TTL, or that it is gone.
 *   - Expired keys are red, live keys idle, and the accessed key is yellow.
 *   - Metadata carries the clock, expiry table, deletions, and cycle counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface KeySpec {
    key: string;
    ttl: number;
}

interface ExpireEvent {
    time: number;
    type: "access" | "tick";
    key?: string;
}

interface ExpireInput {
    keys?: KeySpec[];
    events?: ExpireEvent[];
    sampleSize?: number;
}

const DEFAULT_KEYS: KeySpec[] = [
    { key: "k0", ttl: 50 },
    { key: "k1", ttl: 120 },
    { key: "k2", ttl: 80 },
    { key: "k3", ttl: 200 },
    { key: "k4", ttl: 30 },
    { key: "k5", ttl: 160 },
    { key: "k6", ttl: 90 },
    { key: "k7", ttl: 140 },
];

const DEFAULT_EVENTS: ExpireEvent[] = [
    { time: 40, type: "tick" },
    { time: 45, type: "access", key: "k4" },
    { time: 60, type: "access", key: "k0" },
    { time: 100, type: "tick" },
    { time: 130, type: "access", key: "k1" },
    { time: 180, type: "tick" },
    { time: 210, type: "access", key: "k3" },
];

function makeCells(
    names: string[],
    expires: Map<string, number>,
    now: number,
    focus: string | null,
    deleted: Set<string>,
): VisualEntity[] {
    return names.map((key, index) => {
        const expireAt = expires.get(key);
        const gone = deleted.has(key);
        let state: EntityState = "idle";
        let label = `${key}:gone`;
        if (!gone && expireAt !== undefined) {
            const remaining = Math.max(0, expireAt - now);
            label = `${key}:${remaining}`;
            state = expireAt <= now ? "error" : "sorted";
        }
        if (key === focus) state = "comparing";
        return {
            id: `key-${index}`,
            type: "cell" as const,
            label,
            value: expireAt ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, name: key, gone: gone ? 1 : 0 },
        };
    });
}

/** The Redis expiration generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExpireInput | null) ?? {};
    const specs =
        Array.isArray(task.keys) && task.keys.length > 0
            ? task.keys.map((spec) => ({
                  key: String(spec.key),
                  ttl: Math.max(0, Math.floor(Number(spec.ttl) || 0)),
              }))
            : DEFAULT_KEYS;
    const events = (
        Array.isArray(task.events) && task.events.length > 0 ? task.events : DEFAULT_EVENTS
    )
        .map((event) => ({ ...event, time: Math.max(0, Math.floor(Number(event.time) || 0)) }))
        .sort((a, b) => a.time - b.time);
    const sampleSize = Math.max(1, Math.floor(Number(task.sampleSize ?? 20)) || 20);

    const names = specs.map((spec) => spec.key);
    const expires = new Map<string, number>(specs.map((spec) => [spec.key, spec.ttl]));
    const deleted = new Set<string>();
    let cursor = 0;
    let step = 0;

    const meta = (extra: Record<string, unknown>) => ({
        expires: [...expires.entries()],
        deleted: [...deleted],
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(names, expires, 0, null, deleted),
        edges: [],
        description: `Loaded ${specs.length} key(s) with TTLs; expiration times are absolute from time zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "init", clock: 0, cycles: 0 }),
    };
    step += 1;

    let clock = 0;
    let cyclesTotal = 0;
    for (const event of events) {
        clock = event.time;
        if (event.type === "access") {
            const key = String(event.key ?? "");
            const expireAt = expires.get(key);
            const expired = expireAt !== undefined && clock >= expireAt;
            if (expired) {
                expires.delete(key);
                deleted.add(key);
            }
            const hit = expireAt !== undefined && !expired;
            yield {
                stepNumber: step,
                entities: makeCells(names, expires, clock, key, deleted),
                edges: [],
                description: expired
                    ? `Access ${key} at ${clock}: TTL passed, so the key is deleted lazily and the lookup misses.`
                    : `Access ${key} at ${clock}: ${hit ? "live key, lookup hits" : "key is absent, lookup misses"}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: meta({ phase: "access", clock, key, hit, expired, cycles: cyclesTotal }),
            };
            step += 1;
            continue;
        }

        yield {
            stepNumber: step,
            entities: makeCells(names, expires, clock, null, deleted),
            edges: [],
            description: `Tick at ${clock}: start an active expiration cycle over ${expires.size} key(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ phase: "cycle-start", clock, cycles: cyclesTotal }),
        };
        step += 1;

        let cycles = 0;
        while (expires.size > 0 && cycles < 8) {
            const keys = [...expires.keys()];
            const take = Math.min(sampleSize, keys.length);
            const sample: string[] = [];
            for (let i = 0; i < take; i += 1) {
                sample.push(keys[(cursor + i) % keys.length]!);
            }
            cursor = (cursor + take) % keys.length;
            let expiredInSample = 0;
            for (const key of sample) {
                const expireAt = expires.get(key);
                if (expireAt !== undefined && expireAt <= clock) {
                    expires.delete(key);
                    deleted.add(key);
                    expiredInSample += 1;
                }
            }
            cycles += 1;
            cyclesTotal += 1;
            yield {
                stepNumber: step,
                entities: makeCells(names, expires, clock, null, deleted),
                edges: [],
                description: `Sampled ${sample.length} key(s): ${expiredInSample} expired and removed, ${expires.size} remain.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta({ phase: "cycle", clock, cycles, sample, expiredInSample }),
            };
            step += 1;
            if (expiredInSample * 4 <= sample.length) {
                yield {
                    stepNumber: step,
                    entities: makeCells(names, expires, clock, null, deleted),
                    edges: [],
                    description: `Only ${expiredInSample} of ${sample.length} sampled keys were expired, so the cycle stops.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: meta({ phase: "cycle-stop", clock, cycles, sample, expiredInSample }),
                };
                step += 1;
                break;
            }
            yield {
                stepNumber: step,
                entities: makeCells(names, expires, clock, null, deleted),
                edges: [],
                description: `More than a quarter of the sample was expired, so sample again.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta({ phase: "cycle-repeat", clock, cycles, sample, expiredInSample }),
            };
            step += 1;
        }
        if (expires.size === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(names, expires, clock, null, deleted),
                edges: [],
                description: "Every key carrying a TTL has been removed; the cycle ends early.",
                codeLineNumber: 5,
                layout: "grid",
                meta: meta({ phase: "cycle-stop", clock, cycles, sample: [], expiredInSample: 0 }),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(names, expires, clock, null, deleted),
        edges: [],
        description: `Done: ${expires.size} key(s) still carry a TTL, ${deleted.size} were deleted, and ${cyclesTotal} sample cycle(s) ran.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta({ phase: "done", clock, cycles: cyclesTotal }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A key with a TTL should disappear at a deadline, but checking every key continuously would be wasteful. Redis blends two cheap strategies: check on the way in, and occasionally sample. A lookup notices a dead key immediately, while a background cycle samples a few keys and repeats only when the sample looks mostly dead.",
        invariants: [
            "A key is deleted only when the clock has reached its absolute expiration time.",
            "A lazy access always deletes before deciding whether it hit.",
            "The active cycle repeats only when more than a quarter of its sample was expired.",
            "Deleting a key never changes the expiration time of another key.",
        ],
        correctness:
            "Lazy expiration is exact for keys that are touched: the access sees the expiration, removes the key, and reports a miss. Active expiration is a heuristic for untouched keys, but it never removes a live key because deletion requires clock greater than or equal to the expiration. The adaptive repeat condition makes it spend more work when many keys are dead, and the bounded cycle count prevents a tick from running forever.",
        complexityRationale:
            "An access does one map lookup and at most one delete, so it is constant time. A cycle costs one pass over a sample of fixed size, and the number of cycles is capped, so each tick is bounded by a constant independent of the keyspace.",
        uses: [
            "Reclaiming memory for session keys and rate-limit counters",
            "Expiring cache entries without a full keyspace scan",
            "Teaching the trade-off between lazy and periodic cleanup",
        ],
        references: [
            "Redis documentation, EXPIRE and the active expiration cycle",
            "Whemm, Redis Internals: how expiration works in the keyspace",
        ],
        workedExample:
            "With keys expiring at 30, 50, 80, and 90, a tick at 40 samples all of them and removes only the first, because one of four is not more than a quarter. At 100 all three remaining keys are expired, so each is removed and the cycle ends with an empty expiry table.",
    },
    id: "redis-active-expiration",
    name: "Redis Key Expiration",
    category: "production-systems",
    complexity: { time: "O(1) per access, O(samples) per cycle", space: "O(k)" },
    defaultInput: {
        keys: DEFAULT_KEYS,
        events: DEFAULT_EVENTS,
        sampleSize: 20,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "store each key with an absolute expiration time",
        "on access, check the key lazily and delete it if it has expired",
        "on a periodic tick, sample up to a batch of keys that carry a TTL",
        "delete every sampled key whose expiration has passed",
        "if more than a quarter of the sample was expired, sample again",
        "otherwise stop the cycle and wait for the next tick",
        "done: report live keys and deletions",
    ],
};

export default module;

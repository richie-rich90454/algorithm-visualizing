/**
 * inline-caching.ts - Inline Caching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dynamic language must decide, at every call such as obj.area(), which
 * method implementation to run. A full lookup by name is slow, so the runtime
 * remembers the answer at that call site in a small inline cache keyed by the
 * receiver's shape. The first time a shape is seen the cache misses and the
 * method is looked up. Later calls with the same shape hit the cache and jump
 * straight to the method. A site that sees one shape is monomorphic, a few
 * shapes is polymorphic, and too many shapes becomes megamorphic, at which
 * point the cache is abandoned and every call takes the slow path again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(calls) for C calls, with O(1) expected cache probes
 *   Space: O(polyLimit) for the cached shape entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one cell per call in the program; the current call is YELLOW.
 *   - Row 1 holds the inline cache entries, `Shape->method`, in insertion order.
 *   - meta carries the call index, the receiver shape, the mode, and the hits
 *     and misses counted so far.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the cache state is a pure function of the calls so far.
 *   - Terminates: each call is processed exactly once.
 *   - A hit returns exactly the method a full lookup would find.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Call {
    shape: string;
    method: string;
}

interface InlineCachingInput {
    calls?: Array<{ shape?: unknown; method?: unknown }>;
    polyLimit?: number;
}

const DEFAULT_CALLS: Call[] = [
    { shape: "Circle", method: "area" },
    { shape: "Circle", method: "area" },
    { shape: "Square", method: "area" },
    { shape: "Circle", method: "area" },
    { shape: "Triangle", method: "area" },
    { shape: "Triangle", method: "area" },
    { shape: "Square", method: "area" },
];

const DEFAULT_POLY_LIMIT = 2;

type Mode = "monomorphic" | "polymorphic" | "megamorphic";

function normalize(input: unknown): { calls: Call[]; polyLimit: number } {
    const task = (input as InlineCachingInput | null) ?? {};
    const raw = Array.isArray(task.calls) ? task.calls : [];
    const calls: Call[] = [];
    for (const entry of raw) {
        if (entry && typeof entry.shape === "string" && typeof entry.method === "string") {
            calls.push({ shape: entry.shape, method: entry.method });
        }
    }
    const limit =
        typeof task.polyLimit === "number" && Number.isFinite(task.polyLimit)
            ? Math.max(1, Math.min(8, Math.trunc(task.polyLimit)))
            : DEFAULT_POLY_LIMIT;
    return { calls: calls.length > 0 ? calls : DEFAULT_CALLS, polyLimit: limit };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { calls, polyLimit } = normalize(input);
    const entries: Call[] = [];
    let mode: Mode = "monomorphic";
    let hits = 0;
    let misses = 0;
    let current = -1;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = calls.map((call, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "visited";
            return {
                id: `call-${index}`,
                type: "cell",
                label: `${call.shape}.${call.method}`,
                value: `${call.shape}.${call.method}`,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, shape: call.shape, method: call.method },
            };
        });
        if (mode === "megamorphic") {
            entities.push({
                id: "cache-mega",
                type: "cell",
                label: "megamorphic: slow path",
                value: "megamorphic",
                state: "error",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: 0, mode },
            });
        } else {
            entries.forEach((entry, index) => {
                entities.push({
                    id: `cache-${index}`,
                    type: "cell",
                    label: `${entry.shape}->${entry.method}`,
                    value: `${entry.shape}->${entry.method}`,
                    state: index === entries.length - 1 ? "active" : "sorted",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: 1, col: index, shape: entry.shape, method: entry.method },
                });
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                callIndex: current,
                mode,
                hits,
                misses,
                entries: entries.map((entry) => `${entry.shape}->${entry.method}`),
                polyLimit,
                ...extra,
            },
        };
    };

    yield frame(0, `Inline cache at obj.area() starts empty; polymorphic limit is ${polyLimit}.`);

    for (let index = 0; index < calls.length; index += 1) {
        const call = calls[index] as Call;
        current = index;
        yield frame(1, `Call ${index}: receiver shape ${call.shape} wants ${call.method}().`, {
            shape: call.shape,
            method: call.method,
        });

        if (mode === "megamorphic") {
            misses += 1;
            yield frame(2, `Megamorphic site: skip the cache and look up ${call.method} slowly.`);
            continue;
        }

        const found = entries.find(
            (entry) => entry.shape === call.shape && entry.method === call.method,
        );
        if (found) {
            hits += 1;
            yield frame(3, `Cache hit: ${call.shape} is cached, so jump to ${found.method}().`);
        } else if (entries.length < polyLimit) {
            entries.push({ shape: call.shape, method: call.method });
            misses += 1;
            mode = entries.length > 1 ? "polymorphic" : "monomorphic";
            yield frame(
                4,
                `Cache miss: insert ${call.shape}->${call.method}; the site is now ${mode}.`,
            );
        } else {
            misses += 1;
            mode = "megamorphic";
            yield frame(
                5,
                `Cache full: ${call.shape} is not cached and there is no room, so the site becomes megamorphic and drops the cache.`,
            );
        }
    }

    current = -1;
    yield frame(6, `All ${calls.length} call(s) processed; the site is ${mode}.`);
    yield frame(7, `Done: ${hits} hit(s), ${misses} miss(es), final mode ${mode}.`);
}

const module: AlgorithmModule = {
    id: "inline-caching",
    name: "Inline Caching",
    category: "compilers",
    complexity: { time: "O(calls)", space: "O(polyLimit)" },
    defaultInput: { calls: DEFAULT_CALLS, polyLimit: DEFAULT_POLY_LIMIT },
    visualType: "grid",
    run,
    pseudocode: [
        "start: the call site has an empty inline cache",
        "read the receiver shape of the next call",
        "if the site is megamorphic, take the slow lookup path",
        "if the shape is cached, call the cached method (a hit)",
        "if the cache has room, insert shape -> method (a miss)",
        "otherwise mark the site megamorphic and disable the cache",
        "repeat for every call in the program",
        "done: report the hits, the misses, and the final mode",
    ],
    education: {
        intuition:
            "Method lookup by name is expensive, but real programs call the same method on the same kind of object over and over. An inline cache turns that repetition into a fast comparison: remember the receiver shape and the method it resolved to, then check the shape before reusing the answer. One cached shape is monomorphic, several are polymorphic, and a site that keeps seeing new shapes is better off giving up and using the general lookup, which is the megamorphic state.",
        invariants: [
            "Every cache entry maps a shape to the method that a full lookup would return for that shape.",
            "hits + misses equals the number of calls processed so far.",
            "The mode is monomorphic with one entry, polymorphic with more than one, and megamorphic only after the cache overflows.",
            "Once the site is megamorphic it stays megamorphic and never consults the cache again.",
        ],
        correctness:
            "On a hit, the shape key is compared exactly, and the stored method is the one recorded from an earlier full lookup of the same shape, so it equals what a fresh lookup would find. On a miss the method is looked up and stored, so later calls with that shape are correct. Abandoning the cache cannot produce a wrong answer because the megamorphic path always performs the full lookup. By induction over the calls, every dispatched method is the correct implementation for the receiver shape.",
        complexityRationale:
            "Each call does one cache probe, and the cache never holds more than polyLimit entries, so a probe is O(polyLimit) in the worst case and O(1) for a fixed limit. Processing all calls is therefore linear in their number, and the cache occupies at most polyLimit entries.",
        uses: [
            "Dynamic language runtimes such as JavaScript engines, Smalltalk, and Self",
            "Speeding up virtual method dispatch in object-oriented VMs",
            "Teaching the monomorphic-to-megamorphic transition in JIT compilers",
            "Adaptive specialization of hot call sites",
        ],
        references: [
            "P. Deutsch and A. Schiffman, Efficient Implementation of the Smalltalk-80 System, POPL 1984",
            "U. Hölzle, C. Chambers, and D. Ungar, Optimizing Dynamically-Typed Object-Oriented Languages With Polymorphic Inline Caches, ECOOP 1991",
            "D. Ungar, R. Blau, P. Foley, D. Samples, and D. Patterson, Architecture of SOAR: Smalltalk on a RISC, ISCA 1984",
        ],
        workedExample:
            "With a limit of two, the first Circle call misses and caches Circle->area. The next Circle call hits. A Square call misses and caches Square->area, making the site polymorphic. Another Circle call hits. A Triangle call finds the cache full, so the site becomes megamorphic, and every later call takes the slow path.",
    },
};

export default module;

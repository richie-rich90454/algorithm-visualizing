/**
 * singleflight.ts - Singleflight Request Coalescing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When many callers ask for the same key at the same moment, running every
 * lookup is wasted work. Singleflight keeps a table of calls in flight: the
 * first request for a key becomes the leader and hits the backend once, while
 * later requests for the same key join as followers and share the leader's
 * result. When the call finishes the entry is cleared, so the next request
 * starts a fresh call. This module replays a fixed request stream and counts
 * how many backend calls the pattern saves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n requests with a hash table
 *   Space: O(k) for k keys in flight plus the request records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per request shows its effective completion time.
 *   - The current request is CYAN, leaders are green, followers are blue.
 *   - Metadata carries the in-flight keys, leaders, and backend call count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Request {
    key: string;
    start: number;
    duration: number;
}

interface SingleflightInput {
    requests?: Request[];
}

const DEFAULT_REQUESTS: Request[] = [
    { key: "user:1", start: 0, duration: 30 },
    { key: "user:2", start: 5, duration: 20 },
    { key: "user:1", start: 10, duration: 25 },
    { key: "user:3", start: 12, duration: 10 },
    { key: "user:2", start: 28, duration: 15 },
    { key: "user:1", start: 31, duration: 12 },
    { key: "user:4", start: 33, duration: 8 },
    { key: "user:3", start: 40, duration: 5 },
    { key: "user:1", start: 42, duration: 20 },
    { key: "user:5", start: 50, duration: 9 },
];

function makeBars(effective: number[], current: number, followers: boolean[]): VisualEntity[] {
    return effective.map((value, index) => {
        const state: EntityState =
            index === current
                ? "comparing"
                : index < current
                  ? followers[index]
                      ? "visited"
                      : "sorted"
                  : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: index <= current ? String(value) : "",
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, follower: followers[index] ?? false },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SingleflightInput | null) ?? {};
    const requests: Request[] =
        Array.isArray(task.requests) && task.requests.length > 0
            ? task.requests.map((r) => ({
                  key: String(r.key ?? "k"),
                  start: Math.max(0, Math.floor(Number(r.start ?? 0)) || 0),
                  duration: Math.max(1, Math.floor(Number(r.duration ?? 1)) || 1),
              }))
            : DEFAULT_REQUESTS.map((r) => ({ ...r }));
    requests.sort((a, b) => a.start - b.start);

    const effective: number[] = new Array<number>(requests.length).fill(0);
    const followers: boolean[] = new Array<boolean>(requests.length).fill(false);
    const inFlight = new Map<string, number>();
    let backendCalls = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        current: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(effective, current, followers),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            total: requests.length,
            backendCalls,
            inFlight: [...inFlight.keys()].join(" "),
            ...extra,
        },
    });

    yield emit("Start with the request stream and an empty in-flight table.", 0, -1);

    for (let i = 0; i < requests.length; i += 1) {
        const request = requests[i] as Request;
        yield emit(
            `Request ${i} for ${request.key} arrives at ${request.start} ms and needs ${request.duration} ms.`,
            1,
            i,
            { index: i, key: request.key },
        );

        for (const [key, end] of [...inFlight.entries()]) {
            if (end <= request.start) {
                inFlight.delete(key);
                yield emit(
                    `The call for ${key} finished at ${end} ms; clear it from the table.`,
                    2,
                    i,
                    {
                        index: i,
                        expired: key,
                    },
                );
            }
        }

        const leaderEnd = inFlight.get(request.key);
        yield emit(
            leaderEnd === undefined
                ? `No call for ${request.key} is in flight.`
                : `A call for ${request.key} is already in flight until ${leaderEnd} ms.`,
            3,
            i,
            { index: i, key: request.key },
        );

        if (leaderEnd !== undefined) {
            followers[i] = true;
            effective[i] = leaderEnd;
            yield emit(
                `Join the leader as a follower; reuse its result at ${leaderEnd} ms.`,
                3,
                i,
                { index: i, key: request.key, effective: leaderEnd },
            );
        } else {
            const end = request.start + request.duration;
            backendCalls += 1;
            inFlight.set(request.key, end);
            effective[i] = end;
            yield emit(
                `Become the leader for ${request.key} and call the backend once; it ends at ${end} ms.`,
                3,
                i,
                { index: i, key: request.key, effective: end },
            );
        }
    }

    yield emit(
        `Done: ${backendCalls} backend call(s) for ${requests.length} request(s); followers shared a leader's result.`,
        4,
        -1,
        { effective: effective.slice(), followers: followers.map((f) => (f ? 1 : 0)).join("") },
    );
}

const module: AlgorithmModule = {
    id: "singleflight",
    name: "Singleflight Request Coalescing",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n + k)" },
    defaultInput: { requests: DEFAULT_REQUESTS },
    visualType: "array",
    run,
    education: {
        intuition:
            "Duplicate work is common under load: a thousand clients open the same popular page and every one triggers the same expensive lookup. Instead of caching only the result, singleflight deduplicates the work while it is happening. The first caller does the lookup once, everyone who arrives before it finishes waits on the same promise, and the table entry is removed when the call completes so later requests can refresh.",
        invariants: [
            "At most one backend call per key is in flight at any time.",
            "Every follower's completion time equals its leader's completion time.",
            "An in-flight entry is removed no later than the next request that arrives after it ends.",
        ],
        correctness:
            "When a request arrives the table either has an entry for its key or it does not. If it does, that entry belongs to a live leader whose call started earlier and ends after the arrival time, so the follower can attach to it and receives exactly the leader's result. If it does not, the request installs itself as the leader and performs the only call for that key. Expiring finished entries before each arrival keeps the table honest, so a stale entry never captures a fresh request.",
        complexityRationale:
            "Each request performs one table lookup and at most one insertion or join, and each entry is expired once, so the total work is linear in the number of requests. The table holds at most k live keys and the records keep one entry per request.",
        uses: [
            "Coalescing cache misses on a hot key",
            "Deduplicating expensive RPCs and database lookups",
            "Thundering-herd protection after a cache invalidation",
        ],
        references: [
            "Go project, golang.org/x/sync/singleflight package documentation",
            "Kleppmann, Designing Data-Intensive Applications, chapter on request handling",
        ],
        workedExample:
            "Requests for user:1 arrive at 0 ms and 10 ms with durations 30 and 25. The first is a leader ending at 30 ms and the second joins as a follower with the same 30 ms completion. A third request for user:1 at 31 ms finds the table empty and becomes a new leader.",
    },
    pseudocode: [
        "start with the request stream and an empty in-flight table",
        "for each request in arrival order",
        "expire finished calls and clear their keys",
        "if the same key is already in flight, join it as a follower and reuse the leader's result; otherwise become the leader and call the backend once",
        "done: report backend calls versus total requests",
    ],
};

export default module;

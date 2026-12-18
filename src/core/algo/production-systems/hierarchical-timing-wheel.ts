/**
 * hierarchical-timing-wheel.ts - Hierarchical Timing Wheel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A timing wheel stores timers in circular buckets instead of a sorted heap.
 * The finest wheel has W slots covering the next W ticks; each coarser wheel
 * covers W times as long. A timer goes into the finest level whose span can
 * hold its delay. Every tick the current fine bucket is fired, and whenever
 * the fine wheel wraps, one coarse bucket cascades down and its timers are
 * reinserted closer to their expiry. Insertion and expiry are O(1) amortized.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) amortized per timer, O(ticks) for the simulation
 *   Space: O(W * levels + timers)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the coarse wheel and row 1 the fine wheel, four slots each.
 *   - A slot lists the timer ids it currently holds.
 *   - The slot being processed is yellow; occupied slots are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Placed {
    id: string;
    expire: number;
}

const W = 4;
const LEVELS = 2;

/** Build one cell per wheel slot, two rows of four. */
function makeCells(wheels: Placed[][][], activeLevel: number, activeSlot: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let level = 0; level < LEVELS; level += 1) {
        for (let slot = 0; slot < W; slot += 1) {
            const bucket = wheels[level]?.[slot] ?? [];
            const active = level === activeLevel && slot === activeSlot;
            const state: EntityState = active ? "comparing" : bucket.length > 0 ? "sorted" : "idle";
            cells.push({
                id: `cell-${level}-${slot}`,
                type: "cell" as const,
                label: `L${level}:${slot} ${bucket.map((t) => t.id).join(",") || "-"}`,
                value: bucket.length,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: LEVELS - 1 - level, col: slot, level, count: bucket.length },
            });
        }
    }
    return cells;
}

/** The hierarchical timing wheel generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { timers?: Array<{ id?: string; expire?: number }>; ticks?: number } | null) ??
        {};
    const timers: Placed[] =
        Array.isArray(task.timers) && task.timers.length > 0
            ? task.timers.map((timer, index) => ({
                  id: typeof timer?.id === "string" ? timer.id : `t${index}`,
                  expire: Math.max(0, Math.floor(Number(timer?.expire ?? index))),
              }))
            : [
                  { id: "a", expire: 2 },
                  { id: "b", expire: 5 },
                  { id: "c", expire: 9 },
                  { id: "d", expire: 14 },
              ];
    const ticks = Math.max(1, Math.min(64, Math.floor(Number(task.ticks ?? 16)) || 16));

    const wheels: Placed[][][] = [
        Array.from({ length: W }, () => [] as Placed[]),
        Array.from({ length: W }, () => [] as Placed[]),
    ];
    const fired: Array<{ id: string; time: number }> = [];
    let cascades = 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(wheels, -1, -1),
        edges: [],
        description: `Two wheels of ${W} slots; the coarse wheel spans ${W * W} ticks and the fine wheel spans ${W}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { now: 0, fired: [], placed: 0, cascades, horizon: W * W },
    };
    step += 1;

    const place = (timer: Placed, now: number): { level: number; slot: number } => {
        const remaining = Math.max(0, timer.expire - now);
        if (remaining < W) {
            const slot = (now + remaining) % W;
            wheels[0]![slot]!.push(timer);
            return { level: 0, slot };
        }
        const slot = Math.floor((now + remaining) / W) % W;
        wheels[1]![slot]!.push(timer);
        return { level: 1, slot };
    };

    for (let i = 0; i < timers.length; i += 1) {
        const timer = timers[i]!;
        const remaining = Math.max(0, timer.expire - 0);
        const where = place(timer, 0);
        yield {
            stepNumber: step,
            entities: makeCells(wheels, where.level, where.slot),
            edges: [],
            description: `Timer ${timer.id} expires at ${timer.expire}; remaining ${remaining} places it in level ${where.level} slot ${where.slot}.`,
            codeLineNumber: i === 0 ? 1 : 2,
            layout: "grid",
            meta: { now: 0, fired: [], placed: i + 1, cascades, horizon: W * W },
        };
        step += 1;
    }

    for (let now = 0; now < ticks; now += 1) {
        if (now > 0 && now % W === 0) {
            const slot = Math.floor(now / W) % W;
            const bucket = wheels[1]![slot]!;
            wheels[1]![slot] = [];
            cascades += 1;
            for (const timer of bucket) {
                place(timer, now);
            }
            yield {
                stepNumber: step,
                entities: makeCells(wheels, 1, slot),
                edges: [],
                description: `Fine wheel wrapped at tick ${now}; cascade level 1 slot ${slot} with ${bucket.length} timer(s) down.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    now,
                    fired: fired.map((f) => f.id),
                    placed: timers.length,
                    cascades,
                    horizon: W * W,
                },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeCells(wheels, 0, now % W),
                edges: [],
                description: "Reinsert the cascaded timers into their exact fine slots.",
                codeLineNumber: 6,
                layout: "grid",
                meta: {
                    now,
                    fired: fired.map((f) => f.id),
                    placed: timers.length,
                    cascades,
                    horizon: W * W,
                },
            };
            step += 1;
        }

        const slot = now % W;
        const bucket = wheels[0]![slot]!;
        wheels[0]![slot] = [];
        const due = bucket.filter((timer) => timer.expire <= now);
        for (const timer of due) {
            fired.push({ id: timer.id, time: now });
        }
        for (const timer of bucket) {
            if (timer.expire > now) {
                place(timer, now);
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(wheels, 0, slot),
            edges: [],
            description:
                due.length > 0
                    ? `Tick ${now}: fired ${due.map((t) => t.id).join(", ")} from fine slot ${slot}.`
                    : `Tick ${now}: fine slot ${slot} is empty; the clock advances.`,
            codeLineNumber: due.length > 0 ? 4 : 3,
            layout: "grid",
            meta: {
                now,
                fired: fired.map((f) => f.id),
                placed: timers.length,
                cascades,
                horizon: W * W,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(wheels, -1, -1),
        edges: [],
        description: `Done: ${fired.length} of ${timers.length} timer(s) fired at or after expiry with ${cascades} cascade(s).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            now: ticks,
            fired: fired.map((f) => f.id),
            placed: timers.length,
            cascades,
            horizon: W * W,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A heap of timers is logarithmic but pointer-chasing and cache-unfriendly. A timing wheel instead looks like an odometer: the fast dial clicks every tick, and when it rolls over it pushes one bucket of the slow dial down. Each timer is parked in a bucket that covers its delay, so most ticks touch a single bucket and most timers move only a few times before they fire.",
        invariants: [
            "Every pending timer sits in exactly one bucket.",
            "A timer is never placed in a level whose span is shorter than its remaining delay.",
            "Cascading preserves each timer's absolute expiry tick.",
        ],
        correctness:
            "Placement chooses the finest level whose span covers the remaining delay, so the timer cannot be skipped before its expiry. When the fine wheel wraps at a multiple of W, the coarse bucket for the coming W ticks is the only one that can contain timers for that window, and each is reinserted with its exact remaining offset. By induction over ticks every timer reaches a fine slot at its expiry tick and is fired there. Timers are never fired early because the firing test compares the stored expiry with the current tick.",
        complexityRationale:
            "Placement and firing touch one bucket, and a timer cascades at most once per level, so the amortized cost per timer is O(1) over a fixed number of levels. The wheels hold W times levels slots plus the timers themselves.",
        uses: [
            "Network stack retransmission and connection timeouts",
            "Event loops and actor runtimes with millions of timers",
            "Storage engines tracking flush deadlines and leases",
        ],
        references: [
            "Varghese and Lauck, Hashed and Hierarchical Timing Wheels, USENIX Winter 1987",
            "Apache Kafka, Purgatory and the hierarchical timing wheel design notes",
        ],
        workedExample:
            "With four slots per wheel, a timer expiring at tick 5 is five ticks away, which exceeds the fine span of four, so it goes to coarse slot 1. At tick 4 the fine wheel wraps, slot 1 cascades, and the timer is reinserted one tick ahead in fine slot 1, where it fires at tick 5.",
    },
    id: "hierarchical-timing-wheel",
    name: "Hierarchical Timing Wheel",
    category: "production-systems",
    complexity: { time: "O(1) amortized per timer", space: "O(W * levels + timers)" },
    defaultInput: {
        timers: [
            { id: "a", expire: 2 },
            { id: "b", expire: 5 },
            { id: "c", expire: 9 },
            { id: "d", expire: 14 },
        ],
        ticks: 16,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "configure L levels each with W slots, so the horizon is W to the L",
        "compute each timer's remaining delay from the current tick",
        "place it in the finest level whose span covers the delay",
        "advance the clock one tick and inspect the current fine slot",
        "fire every timer in the slot whose expiry has been reached",
        "when a level wraps, cascade its next bucket down one level",
        "reinsert cascaded timers into the finer wheel",
        "done: every timer fires at or after its expiry with the naive order",
    ],
};

export default module;

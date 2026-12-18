/**
 * minimum-platforms.ts – Minimum Platforms
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given the arrival and departure times of n trains, find how many platforms
 * a station needs so that no train ever waits for a free one. The answer is
 * the largest number of trains present at any single moment.
 *
 * Each time becomes an event: an arrival adds one occupied platform and a
 * departure frees one. Sorting the events by time turns the problem into a
 * maximum prefix sum. Departures are processed before arrivals on a tie, so a
 * platform freed at time t can immediately serve a train arriving at t.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting 2n events dominates the linear sweep
 *   Space: O(n) for the event list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The event being processed is YELLOW (comparing).
 *   - Arrivals already processed are PURPLE (visited).
 *   - Every event is GREEN (sorted) once the sweep is complete.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Intervals are treated as half-open: [arrival, departure).
 *   - Mismatched arrival and departure lists are truncated to the shorter one.
 *   - With no trains the answer is zero platforms.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Schedule {
    arrivals: number[];
    departures: number[];
}

interface ScheduleEvent {
    time: number;
    delta: number;
    pair: number;
}

const DEFAULT_INPUT: Schedule = {
    arrivals: [900, 940, 950, 1100, 1500, 1800],
    departures: [910, 1200, 1120, 1130, 1900, 2000],
};

function readSchedule(input: unknown): Schedule {
    if (input && typeof input === "object") {
        const candidate = input as Partial<Schedule>;
        if (Array.isArray(candidate.arrivals) && Array.isArray(candidate.departures)) {
            const arrivals = candidate.arrivals.filter(
                (value): value is number => typeof value === "number" && Number.isFinite(value),
            );
            const departures = candidate.departures.filter(
                (value): value is number => typeof value === "number" && Number.isFinite(value),
            );
            const n = Math.min(arrivals.length, departures.length);
            return { arrivals: arrivals.slice(0, n), departures: departures.slice(0, n) };
        }
    }
    return { arrivals: [...DEFAULT_INPUT.arrivals], departures: [...DEFAULT_INPUT.departures] };
}

function makeBars(
    events: ScheduleEvent[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return events.map((event, index) => ({
        id: `event-${index}`,
        type: "bar" as const,
        label: String(event.time),
        value: event.time,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { delta: event.delta, pair: event.pair },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const schedule = readSchedule(input);
    const n = schedule.arrivals.length;

    let step = 0;
    let rooms = 0;
    let maxRooms = 0;

    const frame = (
        description: string,
        line: number,
        events: ScheduleEvent[],
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(events, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { rooms, maxRooms, answer: maxRooms },
    });

    const raw: ScheduleEvent[] = [];
    for (let i = 0; i < n; i += 1) {
        const arrival = schedule.arrivals[i] as number;
        const departure = schedule.departures[i] as number;
        // A train that leaves at or before it arrives occupies no platform.
        if (departure <= arrival) continue;
        raw.push({ time: arrival, delta: 1, pair: i });
        raw.push({ time: departure, delta: -1, pair: i });
    }

    yield frame("Start with the arrival and departure times.", 0, raw);
    step += 1;

    yield frame(
        "Each time becomes an event: arrivals add a platform, departures free one.",
        1,
        raw,
        new Map<number, EntityState>([[0, "comparing"]]),
    );
    step += 1;

    const events = [...raw].sort((x, y) => x.time - y.time || x.delta - y.delta || x.pair - y.pair);
    yield frame("Sorted by time, with departures handled before arrivals on ties.", 2, events);
    step += 1;

    for (let i = 0; i < events.length; i += 1) {
        const event = events[i] as ScheduleEvent;
        rooms = Math.max(0, rooms + event.delta);

        const states = new Map<number, EntityState>();
        for (let k = 0; k < i; k += 1) {
            states.set(k, (events[k] as ScheduleEvent).delta > 0 ? "visited" : "idle");
        }
        states.set(i, "comparing");

        yield frame(
            `${event.delta > 0 ? "Arrival" : "Departure"} at ${event.time}: ${rooms} platform(s) in use.`,
            3,
            events,
            states,
        );
        step += 1;

        if (rooms > maxRooms) {
            maxRooms = rooms;
            yield frame(`New peak: ${maxRooms} platform(s) in use at once.`, 4, events, states);
            step += 1;
        }
    }

    yield frame(
        `Done: ${maxRooms} platform(s) are needed.`,
        5,
        events,
        new Map<number, EntityState>(
            events.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "minimum-platforms",
    name: "Minimum Platforms",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the arrival and departure times",
        "turn each time into an event: arrival adds a platform, departure frees one",
        "sort events by time, handling departures before arrivals on ties",
        "sweep the events, adding each event's delta to the platforms in use",
        "remember the largest number of platforms in use",
        "done: that maximum is the minimum number of platforms",
    ],
    education: {
        intuition:
            "A station needs a platform for every train that is present at the same time. Watching the count rise at arrivals and fall at departures, the highest count ever reached is exactly the number of platforms required. Sorting the events lets one linear sweep reproduce that count exactly.",
        invariants: [
            "After processing k events, platforms equals the number of trains whose interval covers the current time.",
            "maxPlatforms is the largest value platforms has taken so far.",
            "Departures are processed first on a tie, so an interval ending at t does not overlap one starting at t.",
        ],
        correctness:
            "The half-open interval [arrival, departure) contains exactly the instants when the train occupies a platform. The sweep evaluates the overlap count at every event boundary, and the count can only increase at an arrival, so the maximum over all boundaries is the maximum over all times. That maximum is the minimum number of platforms.",
        complexityRationale:
            "There are 2n events. Sorting them costs O(n log n) and the sweep touches each event once, so time is O(n log n). The event list holds 2n records, so space is O(n).",
        uses: [
            "Sizing railway platforms and airport gates",
            "Counting concurrent sessions in a server pool",
            "Allocating meeting rooms from a calendar",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (sorting applications)",
            "LeetCode 253, Meeting Rooms II",
            "Sedgewick and Wayne, Algorithms, Section 2.5 (event-driven simulation)",
        ],
        workedExample:
            "For arrivals [900, 940] and departures [910, 1200], the sorted events are 900 add, 910 free, 940 add, 1200 free. The running counts are 1, 0, 1, 0, so the peak is 1 platform. Adding a third train arriving at 950 and leaving at 1120 gives counts 1, 0, 1, 2, 1, 0 and a peak of 2.",
    },
};

export default module;

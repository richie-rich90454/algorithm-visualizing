/**
 * car-pooling.ts - Car Pooling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A vehicle of fixed capacity makes trips that each pick up passengers at a
 * start location and drop them at an end location. The question is whether
 * every trip can be served without ever exceeding the capacity. Turning each
 * trip into a positive change at its start and a negative change at its end
 * reduces the problem to sweeping the locations in order and checking the
 * running load against the capacity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - sorting 2n location changes
 *   Space: O(n) for the change map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Trips currently on board are ORANGE (active).
 *   - The trip boarding or leaving at the current location is PINK (highlight).
 *   - Finished trips turn GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Trip {
    passengers: number;
    start: number;
    end: number;
}

const FALLBACK: { trips: Trip[]; capacity: number } = {
    trips: [
        { passengers: 2, start: 1, end: 5 },
        { passengers: 3, start: 3, end: 7 },
    ],
    capacity: 5,
};

function normalize(input: unknown): { trips: Trip[]; capacity: number } {
    if (typeof input !== "object" || input === null) {
        return { trips: FALLBACK.trips.map((t) => ({ ...t })), capacity: FALLBACK.capacity };
    }
    const record = input as { trips?: unknown; capacity?: unknown };
    const capacity =
        typeof record.capacity === "number" && Number.isFinite(record.capacity)
            ? Math.trunc(record.capacity)
            : FALLBACK.capacity;
    if (!Array.isArray(record.trips)) {
        return { trips: FALLBACK.trips.map((t) => ({ ...t })), capacity };
    }
    const trips: Trip[] = [];
    for (const item of record.trips) {
        if (!Array.isArray(item)) continue;
        const [passengers, start, end] = item;
        if (typeof passengers !== "number" || typeof start !== "number" || typeof end !== "number")
            continue;
        if (!Number.isFinite(passengers) || !Number.isFinite(start) || !Number.isFinite(end))
            continue;
        const p = Math.trunc(passengers);
        const s = Math.trunc(start);
        const e = Math.trunc(end);
        if (p <= 0 || e <= s) continue;
        trips.push({ passengers: p, start: s, end: e });
    }
    return { trips, capacity };
}

function makeBars(trips: Trip[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return trips.map((trip, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${trip.passengers}@${trip.start}-${trip.end}`,
        value: trip.passengers,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, start: trip.start, end: trip.end },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { trips, capacity } = normalize(input);

    let step = 0;
    let load = 0;
    let possible = true;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(trips, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { load, capacity, possible, ...extra },
    });

    yield frame(new Map(), `Start with ${trips.length} trips and a capacity of ${capacity}.`, 0);
    step += 1;

    const delta = new Map<number, number>();
    for (let i = 0; i < trips.length; i += 1) {
        const trip = trips[i] as Trip;
        delta.set(trip.start, (delta.get(trip.start) ?? 0) + trip.passengers);
        delta.set(trip.end, (delta.get(trip.end) ?? 0) - trip.passengers);
        yield frame(
            new Map<number, EntityState>([[i, "highlight"]]),
            `Trip ${i}: ${trip.passengers} passenger(s) from ${trip.start} to ${trip.end}.`,
            1,
            { trip: i },
        );
        step += 1;
    }

    const locations = [...delta.keys()].sort((a, b) => a - b);
    yield frame(new Map(), `Sorted locations to sweep: ${locations.join(", ") || "none"}.`, 2);
    step += 1;

    const statesAt = (location: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        trips.forEach((trip, index) => {
            if (location >= trip.end) states.set(index, "sorted");
            else if (location >= trip.start) states.set(index, "active");
            else states.set(index, "idle");
            if (location === trip.start || location === trip.end) states.set(index, "highlight");
        });
        return states;
    };

    for (const location of locations) {
        yield frame(statesAt(location), `Reach location ${location}.`, 3, { location });
        step += 1;

        const change = delta.get(location) ?? 0;
        load += change;
        yield frame(
            statesAt(location),
            `Apply change ${change >= 0 ? "+" : ""}${change}: the load is now ${load}.`,
            4,
            { location, change },
        );
        step += 1;

        const fits = load <= capacity;
        if (!fits) possible = false;
        yield frame(
            statesAt(location),
            fits
                ? `Load ${load} fits within capacity ${capacity}.`
                : `Load ${load} exceeds capacity ${capacity}.`,
            5,
            { location },
        );
        step += 1;

        if (!fits) break;
    }

    yield frame(
        new Map<number, EntityState>(
            trips.map(
                (_, index) => [index, possible ? "sorted" : "error"] as [number, EntityState],
            ),
        ),
        possible
            ? `Done: all trips fit with peak load at most ${capacity}.`
            : `Done: the trips cannot all be served with capacity ${capacity}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "car-pooling",
    name: "Car Pooling",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        trips: [
            [2, 1, 5],
            [3, 3, 7],
        ],
        capacity: 5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "start with the trips and the vehicle capacity",
        "for each trip, add passengers at the start and subtract them at the end",
        "collect the locations and sort them",
        "for each location in increasing order",
        "update the running load by this location's change",
        "if the load exceeds capacity, stop and report that it is impossible",
        "done: every trip fits, so the schedule is possible",
    ],
    education: {
        intuition:
            "Passengers only matter at the moments they board or leave. Recording each trip as a positive change at its start and a negative change at its end turns the schedule into a running sum over locations. The plan works exactly when that sum never rises above the capacity.",
        invariants: [
            "After processing a location, load equals the number of passengers currently on board.",
            "The sum of all changes is zero, so the load returns to zero after the last location.",
            "possible stays true until a location where the load exceeds capacity.",
        ],
        correctness:
            "Between two consecutive locations no trip starts or ends, so the load is constant. At a location the load changes by exactly the sum of boarding passengers minus leaving passengers. Therefore checking the load after every location tests every interval of constant load. If all checks pass, a valid schedule exists; if one fails, more passengers are on board than the vehicle can hold, so no schedule exists.",
        complexityRationale:
            "Building the change map is O(n). Sorting its at most 2n keys costs O(n log n), and the sweep is O(n). The map stores O(n) entries, so the space is O(n).",
        uses: [
            "Checking feasibility of shared-ride and shuttle schedules",
            "Capacity planning for elevators, servers, or meeting rooms",
            "Teaching the difference-array sweep technique",
        ],
        references: [
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
            "Skiena, The Algorithm Design Manual, Section 4.10 (sorting applications)",
        ],
        workedExample:
            "Trips [2 passengers, 1 to 5] and [3 passengers, 3 to 7] with capacity 5 give changes +2 at 1, +3 at 3, -2 at 5, and -3 at 7. The running load is 2, then 5, then 3, then 0, so the peak equals the capacity and the schedule is possible.",
    },
};

export default module;

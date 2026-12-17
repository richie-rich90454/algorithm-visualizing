/**
 * minimum-number-of-refueling-stops.ts - Minimum Number of Refueling Stops
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A car starts at position 0 with some fuel and must reach a target. Stations
 * along the way hold more fuel. What is the fewest refueling stops needed?
 *
 * The greedy drives as far as the current fuel allows, collecting every
 * station it passes into a max-heap keyed by fuel. Only when the target is
 * still out of reach does it refuel, always from the station with the most
 * fuel. Deferring the choice keeps every option open, and taking the largest
 * fuel minimizes the number of stops.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - one sort plus one heap operation per station
 *   Space: O(n) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Stations within reach are PINK (highlight).
 *   - The station being scanned is YELLOW (comparing).
 *   - A station used for fuel turns GREEN (sorted).
 *   - Unreachable stations stay IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every station is pushed at most once, in position order.
 *   - If the heap empties before the target is reachable, the trip is
 *     impossible and the answer is -1.
 *   - A target of 0 needs no fuel and no stops.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = {
    target: 100,
    startFuel: 10,
    stations: [
        [10, 60],
        [20, 30],
        [30, 30],
        [60, 40],
    ],
};

interface RefuelInput {
    target: number;
    startFuel: number;
    stations: number[][];
}

function normalize(input: unknown): RefuelInput {
    if (input && typeof input === "object" && !Array.isArray(input)) {
        const raw = input as Partial<RefuelInput>;
        if (Array.isArray(raw.stations)) {
            const stations: number[][] = [];
            for (const item of raw.stations) {
                if (Array.isArray(item) && item.length >= 2) {
                    const position = Number(item[0]);
                    const fuel = Number(item[1]);
                    if (Number.isFinite(position) && Number.isFinite(fuel)) {
                        stations.push([Math.trunc(position), Math.trunc(fuel)]);
                    }
                }
            }
            return {
                target: Math.max(0, Math.trunc(Number(raw.target ?? 0))),
                startFuel: Math.max(0, Math.trunc(Number(raw.startFuel ?? 0))),
                stations,
            };
        }
    }
    return {
        target: DEFAULT_INPUT.target,
        startFuel: DEFAULT_INPUT.startFuel,
        stations: DEFAULT_INPUT.stations.map((station) => [...station]),
    };
}

function makeBars(
    stations: number[][],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return stations.map(([position, fuel], index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${position ?? 0}:${fuel ?? 0}`,
        value: fuel ?? 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, position: position ?? 0, fuel: fuel ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const data = normalize(input);
    const stations = data.stations
        .map((station, original) => ({
            position: station[0] as number,
            fuel: station[1] as number,
            original,
        }))
        .sort((a, b) => a.position - b.position || a.original - b.original);

    let step = 0;
    let reach = data.startFuel;
    let stops = 0;
    let result = -1;
    const heap: number[] = [];

    const fuelOf = (index: number): number => stations[index]?.fuel ?? 0;

    const push = (index: number): void => {
        heap.push(index);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (fuelOf(heap[parent] as number) >= fuelOf(heap[child] as number)) break;
            const swap = heap[parent] as number;
            heap[parent] = heap[child] as number;
            heap[child] = swap;
            child = parent;
        }
    };

    const pop = (): number => {
        const top = heap[0] as number;
        const last = heap.pop() as number;
        if (heap.length > 0) {
            heap[0] = last;
            let parent = 0;
            for (;;) {
                const left = 2 * parent + 1;
                const right = 2 * parent + 2;
                let largest = parent;
                if (
                    left < heap.length &&
                    fuelOf(heap[left] as number) > fuelOf(heap[largest] as number)
                )
                    largest = left;
                if (
                    right < heap.length &&
                    fuelOf(heap[right] as number) > fuelOf(heap[largest] as number)
                )
                    largest = right;
                if (largest === parent) break;
                const swap = heap[parent] as number;
                heap[parent] = heap[largest] as number;
                heap[largest] = swap;
                parent = largest;
            }
        }
        return top;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(
            stations.map((station) => [station.position, station.fuel]),
            states,
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { reach, stops, target: data.target, heapSize: heap.length, ...extra },
    });

    const heapStates = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of heap) states.set(index, "highlight");
        for (const [index, state] of extra) states.set(index, state);
        return states;
    };

    yield frame(
        new Map(),
        `Refueling stops: reach ${reach} of ${data.target} with ${stops} stop(s).`,
        0,
    );
    step += 1;

    const used = new Set<number>();
    let index = 0;
    while (reach < data.target) {
        yield frame(
            heapStates(),
            `Reach ${reach} is short of ${data.target}; scanning stations.`,
            1,
        );
        step += 1;

        while (index < stations.length && (stations[index]?.position ?? Infinity) <= reach) {
            push(index);
            const states = heapStates(new Map([[index, "comparing"]]));
            yield frame(
                states,
                `Station ${index} at ${stations[index]?.position} is within reach; its ${fuelOf(index)} fuel joins the heap.`,
                2,
                {
                    index,
                },
            );
            step += 1;
            index += 1;
        }

        if (heap.length === 0) {
            yield frame(
                heapStates(),
                "No reachable station holds fuel; the target cannot be reached.",
                3,
            );
            step += 1;
            break;
        }

        yield frame(
            heapStates(),
            `Heap holds ${heap.length} reachable station(s); the largest fuel is ${fuelOf(heap[0] as number)}.`,
            3,
        );
        step += 1;

        const best = pop();
        used.add(best);
        reach += fuelOf(best);
        stops += 1;
        yield frame(
            heapStates(new Map([[best, "sorted"]])),
            `Refuel with ${fuelOf(best)}; reach grows to ${reach} after ${stops} stop(s).`,
            4,
            {
                best,
            },
        );
        step += 1;
    }

    if (reach >= data.target) result = stops;

    const finalStates = new Map<number, EntityState>(
        stations.map((_, stationIndex): [number, EntityState] => [
            stationIndex,
            used.has(stationIndex) ? "sorted" : "idle",
        ]),
    );
    yield frame(
        finalStates,
        result >= 0
            ? `Done: ${result} refueling stop(s) reach the target.`
            : "Done: the target is unreachable.",
        5,
        {
            result,
        },
    );
}

const module: AlgorithmModule = {
    id: "minimum-number-of-refueling-stops",
    name: "Minimum Number of Refueling Stops",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the target, the fuel, and stations sorted by position",
        "while the reachable distance is less than the target",
        "unlock every station within reach and push its fuel into a max-heap",
        "if no station is available, the trip is impossible",
        "otherwise refuel with the largest available amount and count the stop",
        "done: report the number of stops",
    ],
    education: {
        intuition:
            "Think of the fuel as a reach that only grows. Every station passed is an option that can be spent later, so postponing the decision is free. When the target is out of reach, the best single move is the largest available fuel, because it maximizes the new reach and can only reduce the stops needed.",
        invariants: [
            "Every station within reach has been added to the heap or already used.",
            "Reach equals the starting fuel plus the fuel of all used stations.",
            "The heap holds exactly the unused reachable stations.",
        ],
        correctness:
            "Exchange argument: take an optimal solution that refuels next at station s. Since the greedy picks the station with the largest fuel among all reachable ones, replacing s with the greedy choice reaches at least as far with the same number of stops. Repeating the exchange turns any optimal solution into the greedy one, so the greedy count is minimal.",
        complexityRationale:
            "Sorting the stations costs O(n log n). Each station is pushed once and popped at most once, with O(log n) per heap operation, so the total is O(n log n). The heap stores at most n indices, giving O(n) space.",
        uses: [
            "Route planning with sparse fuel stations",
            "Budget allocation where options are discovered over time",
            "Teaching greedy exchange arguments",
        ],
        references: [
            "LeetCode 871, Minimum Number of Refueling Stops",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
        ],
        workedExample:
            "With target 100 and 10 fuel, the station at 10 (60 fuel) is reachable. Refueling there gives reach 70, which unlocks stations at 20, 30, and 60. The largest of those fuels is 40, so a second stop gives reach 110 and the target is reached in 2 stops.",
    },
};

export default module;

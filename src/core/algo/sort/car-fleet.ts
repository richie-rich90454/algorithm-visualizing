/**
 * car-fleet.ts – Car Fleet
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cars drive along one lane toward a target, each with its own position and
 * speed, and a faster car can never pass a slower one. When a car catches the
 * car ahead they merge into one fleet that travels at the slower speed. The
 * task is to count how many fleets arrive at the target.
 *
 * The key observation is that only the order nearest-to-target matters. Sort
 * the cars by position, walk from the front, and start a new fleet whenever a
 * car needs strictly longer to arrive than the fleet in front of it. Otherwise
 * the car is blocked and joins that fleet.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – dominated by the sort
 *   Space: O(n) for the sorted car list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The car currently being examined is YELLOW (comparing).
 *   - A car that starts a new fleet is PINK (highlight).
 *   - A car that joins the fleet ahead is BLUE (visited).
 *   - Every processed car is GREEN (sorted) once its fleet is settled.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Arrival times are compared as exact fractions, so no floating error
 *     can flip a tie.
 *   - A car behind a fleet can only join it, never split it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Car {
    position: number;
    speed: number;
}

const DEFAULT_INPUT = { target: 12, positions: [10, 8, 0, 5, 3], speeds: [2, 4, 1, 1, 3] };

function makeBars(cars: Car[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return cars.map((car, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(car.position),
        value: car.position,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, speed: car.speed },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { target?: number; positions?: number[]; speeds?: number[] } | null) ?? {};
    const target =
        typeof task.target === "number" && Number.isFinite(task.target)
            ? task.target
            : DEFAULT_INPUT.target;
    const positions =
        Array.isArray(task.positions) &&
        task.positions.every((v) => typeof v === "number" && Number.isFinite(v))
            ? [...task.positions]
            : [...DEFAULT_INPUT.positions];
    const speeds =
        Array.isArray(task.speeds) &&
        task.speeds.length === positions.length &&
        task.speeds.every((v) => typeof v === "number" && Number.isFinite(v) && v > 0)
            ? [...task.speeds]
            : positions.map(() => 1);

    let cars: Car[] = positions.map((position, index) => ({ position, speed: speeds[index] ?? 1 }));
    let step = 0;
    let fleets = 0;
    // Arrival time of the fleet in front, kept as an exact fraction.
    let fleetNum = -1;
    let fleetDen = 1;

    yield {
        stepNumber: step,
        entities: makeBars(cars),
        edges: [],
        description: `Cars approaching target ${target}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { fleets },
    };
    step += 1;

    if (cars.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(cars),
            edges: [],
            description: "No cars: zero fleets reach the target.",
            codeLineNumber: 6,
            layout: "array",
            meta: { fleets: 0 },
        };
        return;
    }

    cars = cars
        .map((car, index) => ({ car, index }))
        .sort((a, b) => b.car.position - a.car.position || a.index - b.index)
        .map((entry) => entry.car);

    yield {
        stepNumber: step,
        entities: makeBars(cars, new Map<number, EntityState>([[0, "highlight"]])),
        edges: [],
        description: "Sorted by position: the car nearest the target leads.",
        codeLineNumber: 1,
        layout: "array",
        meta: { fleets },
    };
    step += 1;

    const settled = new Map<number, EntityState>();
    for (let index = 0; index < cars.length; index += 1) {
        const car = cars[index] as Car;
        const num = Math.max(0, target - car.position);
        const den = car.speed;
        const arrival = num / den;

        yield {
            stepNumber: step,
            entities: makeBars(cars, new Map<number, EntityState>([[index, "comparing"]])),
            edges: [],
            description: `Car at ${car.position} needs ${arrival.toFixed(3)} time units to arrive.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { fleets, arrival, carIndex: index },
        };
        step += 1;

        if (fleets === 0 || num * fleetDen > fleetNum * den) {
            fleets += 1;
            fleetNum = num;
            fleetDen = den;
            yield {
                stepNumber: step,
                entities: makeBars(cars, new Map<number, EntityState>([[index, "highlight"]])),
                edges: [],
                description: `Slower than the fleet ahead, so it starts fleet ${fleets}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { fleets, arrival, carIndex: index },
            };
            step += 1;
        } else {
            yield {
                stepNumber: step,
                entities: makeBars(cars, new Map<number, EntityState>([[index, "visited"]])),
                edges: [],
                description: `Arrives no later than the fleet ahead, so it joins fleet ${fleets}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { fleets, arrival, carIndex: index },
            };
            step += 1;
        }

        settled.set(index, "sorted");
        yield {
            stepNumber: step,
            entities: makeBars(cars, new Map(settled)),
            edges: [],
            description: `Fleet ${fleets} arrival stays at ${(fleetNum / fleetDen).toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { fleets, fleetArrival: fleetNum / fleetDen, carIndex: index },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            cars,
            new Map<number, EntityState>(
                cars.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
        ),
        edges: [],
        description: `Done: ${fleets} fleet${fleets === 1 ? "" : "s"} reach the target.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { fleets },
    };
}

const module: AlgorithmModule = {
    id: "car-fleet",
    name: "Car Fleet",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the cars and the target position",
        "sort the cars by position, nearest the target first",
        "for each car: compute the time it needs to reach the target",
        "if no fleet exists yet, or this car arrives later than the fleet ahead, start a new fleet",
        "otherwise the car catches the fleet ahead and joins it",
        "record the fleet arrival time as the slower of the two",
        "done: report the number of fleets",
    ],
    education: {
        intuition:
            "A car can never pass the car ahead, so the only thing that matters is the order from the target backward. A car that would arrive earlier than the fleet in front is stuck behind it and merges. A car that would arrive later cannot catch up, so it becomes the leader of a new fleet.",
        invariants: [
            "Cars are processed from nearest the target to farthest.",
            "The fleet count equals the number of strict suffix maxima of arrival time in that order.",
            "The recorded fleet arrival time is the slowest arrival among its members.",
        ],
        correctness:
            "Sorting by position makes the fleet structure a suffix property: each car meets exactly the fleet immediately ahead. If its arrival time is at most that fleet's time it is blocked and joins; if it is strictly greater it never reaches the fleet and must form its own. Induction over the sorted order shows every car is assigned to exactly one fleet and that the leaders are precisely the strict suffix maxima, so the count is correct.",
        complexityRationale:
            "Sorting n cars costs O(n log n); the single scan afterward is O(n). The sorted car list needs O(n) space, while the fraction arithmetic uses constant extra space.",
        uses: [
            "Traffic simulation and platoon formation on a single lane",
            "Counting monotone groups in a sequence of deadlines",
            "Interview practice for sorting plus a monotone scan",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2 (sorting foundations)",
            "Sedgewick and Wayne, Algorithms, Section 2.1 (sorting applications)",
        ],
        workedExample:
            "With target 12 and cars (10, speed 2), (8, 4), (5, 1), (3, 3), (0, 1), sorted positions give arrival times 1, 1, 7, 3, 12. The first car starts fleet 1, the second ties and joins, the third is slower and starts fleet 2, the fourth joins it, and the fifth starts fleet 3: three fleets.",
    },
};

export default module;

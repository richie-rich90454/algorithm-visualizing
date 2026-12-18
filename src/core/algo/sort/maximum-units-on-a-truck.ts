/**
 * maximum-units-on-a-truck.ts – Maximum Units on a Truck
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A truck has a fixed number of box slots and there are several box types,
 * each holding a different number of units. To maximize the units loaded,
 * sort the box types by units per box and fill the truck with the richest
 * boxes first, taking as many as fit from each type.
 *
 * This is the classic fractional-greedy exchange argument: if a loaded box
 * has fewer units than an unloaded one, swapping them never hurts, so the
 * optimal load uses the highest-value boxes available.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k log k) where k is the number of box types
 *   Space: O(k) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The box type being considered is YELLOW (comparing).
 *   - Boxes taken from it are PINK (highlight).
 *   - Fully processed types are GREEN (sorted).
 *   - Types skipped because the truck is full stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Counts and capacity are clamped to nonnegative integers.
 *   - The greedy load is optimal for any capacity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BoxType {
    count: number;
    units: number;
}

const DEFAULT_INPUT: { boxTypes: Array<[number, number]>; truckSize: number } = {
    boxTypes: [
        [1, 3],
        [2, 2],
        [3, 1],
    ],
    truckSize: 4,
};

function makeBars(
    boxTypes: BoxType[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return boxTypes.map((box, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(box.units),
        value: box.units,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, count: box.count },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { boxTypes?: Array<[number, number]>; truckSize?: number } | null) ?? {};
    const rawTypes = Array.isArray(task.boxTypes) ? task.boxTypes : DEFAULT_INPUT.boxTypes;
    const boxTypes: BoxType[] = rawTypes
        .filter(
            (pair): pair is [number, number] =>
                Array.isArray(pair) &&
                pair.length === 2 &&
                Number.isFinite(pair[0]) &&
                Number.isFinite(pair[1]) &&
                pair[0] >= 0 &&
                pair[1] >= 0,
        )
        .map(([count, units]) => ({ count: Math.floor(count), units: Math.floor(units) }));
    const truckSize =
        typeof task.truckSize === "number" && Number.isFinite(task.truckSize) && task.truckSize >= 0
            ? Math.floor(task.truckSize)
            : DEFAULT_INPUT.truckSize;

    let capacity = truckSize;
    let loaded = 0;
    let step = 0;
    const settled = new Map<number, EntityState>();

    yield {
        stepNumber: step,
        entities: makeBars(boxTypes),
        edges: [],
        description: `Truck with ${truckSize} slots and ${boxTypes.length} box types.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { loaded, capacity, truckSize },
    };
    step += 1;

    if (boxTypes.length === 0 || truckSize === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(boxTypes),
            edges: [],
            description: "Nothing to load: the truck starts full or there are no boxes.",
            codeLineNumber: 5,
            layout: "array",
            meta: { loaded: 0, capacity },
        };
        return;
    }

    boxTypes.sort((x, y) => y.units - x.units || x.count - y.count);
    yield {
        stepNumber: step,
        entities: makeBars(boxTypes, new Map<number, EntityState>([[0, "highlight"]])),
        edges: [],
        description: `Sorted by units per box: ${boxTypes.map((box) => `${box.count}x${box.units}`).join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { loaded, capacity },
    };
    step += 1;

    for (let index = 0; index < boxTypes.length && capacity > 0; index += 1) {
        const box = boxTypes[index] as BoxType;
        yield {
            stepNumber: step,
            entities: makeBars(boxTypes, new Map<number, EntityState>([[index, "comparing"]])),
            edges: [],
            description: `Type ${index}: ${box.count} boxes worth ${box.units} units each.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { loaded, capacity, boxIndex: index },
        };
        step += 1;

        const take = Math.min(box.count, capacity);
        yield {
            stepNumber: step,
            entities: makeBars(boxTypes, new Map<number, EntityState>([[index, "highlight"]])),
            edges: [],
            description: `Take ${take} of them; ${capacity - take} slots remain.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { loaded, capacity, taken: take },
        };
        step += 1;

        loaded += take * box.units;
        capacity -= take;
        settled.set(index, "sorted");
        yield {
            stepNumber: step,
            entities: makeBars(boxTypes, new Map(settled)),
            edges: [],
            description: `Loaded ${take * box.units} units; total ${loaded}, capacity ${capacity}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { loaded, capacity, taken: take },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            boxTypes,
            new Map<number, EntityState>(
                boxTypes.map(
                    (_, index) =>
                        [index, settled.has(index) ? "sorted" : "idle"] as [number, EntityState],
                ),
            ),
        ),
        edges: [],
        description: `Done: the truck carries ${loaded} units.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { loaded, capacity },
    };
}

const module: AlgorithmModule = {
    id: "maximum-units-on-a-truck",
    name: "Maximum Units on a Truck",
    category: "sorting",
    complexity: { time: "O(k log k)", space: "O(k)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the box types and the truck capacity",
        "sort the box types by units per box, largest first",
        "for each box type while capacity remains:",
        "take as many boxes as fit: min(count, capacity)",
        "add taken times units to the total and reduce capacity",
        "done: report the maximum units loaded",
    ],
    education: {
        intuition:
            "Every slot in the truck is interchangeable, so the only question is which box to put in it. A box with more units is never worse than one with fewer units, so filling slots with the richest boxes first cannot be improved by any swap.",
        invariants: [
            "Box types are processed in nonincreasing units per box.",
            "The loaded total equals the sum over processed types of taken times units.",
            "Capacity plus taken boxes equals the original truck size at every step.",
        ],
        correctness:
            "Suppose an optimal load uses a box of lower value while a higher-value box is left behind. Swapping them keeps the same number of boxes and does not decrease the units, so an optimal load using the highest-value boxes exists. Repeating the exchange for every slot shows the greedy load is optimal.",
        complexityRationale:
            "Sorting k box types costs O(k log k); the fill loop visits each type once, O(k). The sorted copy needs O(k) space.",
        uses: [
            "Cargo loading with homogeneous slots",
            "Budget allocation across items with different returns",
            "Teaching the fractional-greedy exchange argument",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            "With types 1 box of 3 units, 2 boxes of 2 units, and 3 boxes of 1 unit and a truck of 4 slots, take the 3-unit box, then two 2-unit boxes, giving 3 + 4 = 7 units with one slot left, then one 1-unit box for 8 units total.",
    },
};

export default module;

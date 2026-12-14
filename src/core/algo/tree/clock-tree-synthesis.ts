/**
 * clock-tree-synthesis.ts - Build a balanced clock distribution tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Clock tree synthesis routes a global clock to many sequential elements with
 * small skew. This module uses recursive geometric bisection: split the sinks
 * along their wider axis at the median, place a buffer at the centroid of the
 * group, and recurse on both halves. Median splits keep every sink within one
 * level of the others, and the centroid placement keeps the total Manhattan
 * wirelength short. Each edge contributes wire delay and each buffer adds its
 * own delay, so the skew of a subtree is the spread of root-to-sink delays.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log^2 n) - sorting at each of the O(log n) recursion levels
 *   Space: O(n) for the tree, positions, and delays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The buffer being placed is YELLOW (comparing).
 *   - Finished buffers and attached sinks are GREEN (sorted).
 *   - Sinks still waiting for a parent are GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every sink is a leaf and every buffer has exactly two children.
 *   - A median split balances the leaf depths within one.
 *   - The skew is the maximum root-to-sink delay minus the minimum.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Sink {
    id: string;
    x: number;
    y: number;
}

interface ClockInput {
    sinks?: Sink[];
    bufferDelay?: number;
    wireDelayPerUnit?: number;
}

const DEFAULT_SINKS: Sink[] = [
    { id: "FF-A", x: 0, y: 0 },
    { id: "FF-B", x: 40, y: 10 },
    { id: "FF-C", x: 10, y: 50 },
    { id: "FF-D", x: 60, y: 60 },
    { id: "FF-E", x: 100, y: 5 },
    { id: "FF-F", x: 140, y: 40 },
    { id: "FF-G", x: 110, y: 90 },
    { id: "FF-H", x: 170, y: 70 },
];

interface Result {
    root: string;
    min: number;
    max: number;
    wire: number;
    depth: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ClockInput | null) ?? {};
    const rawSinks = Array.isArray(task.sinks) && task.sinks.length > 0 ? task.sinks : DEFAULT_SINKS;
    const bufferDelay =
        typeof task.bufferDelay === "number" && Number.isFinite(task.bufferDelay) && task.bufferDelay >= 0
            ? task.bufferDelay
            : 1;
    const wireDelayPerUnit =
        typeof task.wireDelayPerUnit === "number" &&
        Number.isFinite(task.wireDelayPerUnit) &&
        task.wireDelayPerUnit >= 0
            ? task.wireDelayPerUnit
            : 1;

    const seen = new Set<string>();
    const sinks: Sink[] = [];
    for (const raw of rawSinks) {
        if (
            typeof raw?.id !== "string" ||
            raw.id.length === 0 ||
            seen.has(raw.id) ||
            typeof raw.x !== "number" ||
            typeof raw.y !== "number" ||
            !Number.isFinite(raw.x) ||
            !Number.isFinite(raw.y)
        ) {
            continue;
        }
        seen.add(raw.id);
        sinks.push({ id: raw.id, x: raw.x, y: raw.y });
    }
    if (sinks.length === 0) {
        return;
    }

    const order: string[] = [];
    const parentOf = new Map<string, string | null>();
    const position = new Map<string, { x: number; y: number }>();
    const kind = new Map<string, "sink" | "buffer">();
    const stateOf = new Map<string, EntityState>();

    for (const sink of sinks) {
        order.push(sink.id);
        parentOf.set(sink.id, null);
        position.set(sink.id, { x: sink.x, y: sink.y });
        kind.set(sink.id, "sink");
        stateOf.set(sink.id, "unvisited");
    }

    let bufferCounter = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const parentMap = new Map<string, string | null>();
        for (const id of order) {
            parentMap.set(id, parentOf.get(id) ?? null);
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, order).map((entity) => {
                const point = position.get(entity.label) ?? { x: 0, y: 0 };
                return {
                    ...entity,
                    state: stateOf.get(entity.label) ?? "unvisited",
                    metadata: {
                        ...entity.metadata,
                        x: point.x,
                        y: point.y,
                        kind: kind.get(entity.label) ?? "sink",
                    },
                };
            }),
            edges: makeTreeEdges(parentMap, order),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(`Read ${sinks.length} clock sinks and the delay constants.`, 0, {
        sinks: sinks.length,
        bufferDelay,
        wireDelayPerUnit,
    });

    const distance = (a: string, b: string): number => {
        const p = position.get(a);
        const q = position.get(b);
        if (p === undefined || q === undefined) {
            return 0;
        }
        return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
    };

    function* build(group: Sink[], parent: string | null): Generator<VisualFrame, Result, unknown> {
        if (group.length === 1) {
            const sink = group[0] as Sink;
            parentOf.set(sink.id, parent);
            stateOf.set(sink.id, "sorted");
            yield emit(`Sink ${sink.id} is a leaf at (${sink.x}, ${sink.y}).`, 1, {
                sink: sink.id,
                leaves: 1,
            });
            return { root: sink.id, min: 0, max: 0, wire: 0, depth: 0 };
        }

        const xs = group.map((sink) => sink.x);
        const ys = group.map((sink) => sink.y);
        const spanX = Math.max(...xs) - Math.min(...xs);
        const spanY = Math.max(...ys) - Math.min(...ys);
        const axis = spanX >= spanY ? "x" : "y";
        yield emit(
            `Group of ${group.length} sinks spans ${spanX} in x and ${spanY} in y, so split on ${axis}.`,
            2,
            { group: group.map((sink) => sink.id), axis, spanX, spanY },
        );

        const sorted = [...group].sort((a, b) => a[axis] - b[axis] || a.id.localeCompare(b.id));
        const mid = Math.floor(sorted.length / 2);
        const leftGroup = sorted.slice(0, mid);
        const rightGroup = sorted.slice(mid);
        yield emit(
            `Sort by ${axis} and split after ${mid}: [${leftGroup.map((s) => s.id).join(", ")}] | [${rightGroup.map((s) => s.id).join(", ")}].`,
            3,
            { left: leftGroup.map((s) => s.id), right: rightGroup.map((s) => s.id) },
        );

        const bufferId = `B${bufferCounter}`;
        bufferCounter += 1;
        const centroid = {
            x: group.reduce((sum, sink) => sum + sink.x, 0) / group.length,
            y: group.reduce((sum, sink) => sum + sink.y, 0) / group.length,
        };
        order.push(bufferId);
        parentOf.set(bufferId, parent);
        position.set(bufferId, centroid);
        kind.set(bufferId, "buffer");
        stateOf.set(bufferId, "comparing");
        yield emit(
            `Place buffer ${bufferId} at the centroid (${centroid.x.toFixed(1)}, ${centroid.y.toFixed(1)}).`,
            4,
            { buffer: bufferId, x: centroid.x, y: centroid.y },
        );

        const left = yield* build(leftGroup, bufferId);
        const right = yield* build(rightGroup, bufferId);

        const leftWire = distance(bufferId, left.root);
        const rightWire = distance(bufferId, right.root);
        const leftDelay = bufferDelay + leftWire * wireDelayPerUnit;
        const rightDelay = bufferDelay + rightWire * wireDelayPerUnit;
        const min = Math.min(left.min + leftDelay, right.min + rightDelay);
        const max = Math.max(left.max + leftDelay, right.max + rightDelay);
        stateOf.set(bufferId, "sorted");
        yield emit(
            `Connect ${bufferId} to ${left.root} and ${right.root}; subtree skew is ${(max - min).toFixed(2)}.`,
            5,
            { buffer: bufferId, left: left.root, right: right.root, skew: max - min },
        );
        return {
            root: bufferId,
            min,
            max,
            wire: leftWire + rightWire + left.wire + right.wire,
            depth: 1 + Math.max(left.depth, right.depth),
        };
    }

    const result = yield* build(sinks, null);
    const skew = result.max - result.min;
    yield emit(
        `Clock tree complete: wirelength ${result.wire}, depth ${result.depth}, skew ${skew.toFixed(2)}.`,
        6,
        { wirelength: result.wire, depth: result.depth, skew, maxDelay: result.max, minDelay: result.min },
    );
}

const module: AlgorithmModule = {
    id: "clock-tree-synthesis",
    name: "Clock Tree Synthesis (Recursive Bisection)",
    category: "tree",
    complexity: { time: "O(n log^2 n)", space: "O(n)" },
    defaultInput: {
        sinks: DEFAULT_SINKS,
        bufferDelay: 1,
        wireDelayPerUnit: 1,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the clock sinks and the delay constants",
        "if the group has one sink, return it as a leaf",
        "choose the axis with the larger coordinate spread",
        "sort the sinks along that axis and split at the median",
        "place a buffer at the centroid of the group",
        "recurse on both halves and connect them to the buffer",
        "report wirelength, depth, and skew as the delay spread",
    ],
    education: {
        intuition:
            "A clock has to reach every flip-flop at almost the same moment. Recursive bisection builds a binary distribution tree: cut the sinks along their wider direction at the median so both halves have similar load, put a buffer at the center of each group, and repeat. The result is balanced in depth, short in wire, and easy to evaluate for skew.",
        invariants: [
            "Every sink is a leaf and every buffer has exactly two children.",
            "The two halves of a split differ in size by at most one.",
            "A subtree's skew is its latest root-to-sink delay minus its earliest.",
        ],
        correctness:
            "The recursion partitions the sink set into disjoint halves and connects them through one buffer, so the constructed edges form a tree on all sinks. Because each split uses the median, the number of sinks below any buffer differs by at most one between its children, which bounds the leaf depths. Delay accumulates additively along each root-to-leaf path, so the minimum and maximum returned by a subtree are exactly the extremes over its sinks, and their difference is the skew.",
        complexityRationale:
            "At each recursion level the groups partition the sinks, and each group is sorted once, costing O(k log k) for a group of size k. Over all groups at one level this is O(n log n), and there are O(log n) levels, giving O(n log^2 n). Storing the tree, positions, and delays is linear.",
        uses: [
            "Physical design of synchronous digital circuits",
            "Balancing clock distribution in FPGAs and ASICs",
            "Teaching buffer insertion and skew optimization",
        ],
        references: [
            "Chao, Hsu, Ho, and Boese, Zero Skew Clock Routing with Minimum Wirelength, IEEE Transactions on Circuits and Systems, 1992",
            "Sherwani, Algorithms for VLSI Physical Design Automation, Kluwer, 1998",
        ],
        workedExample:
            "Four sinks at (0,0), (10,0), (0,10), and (10,10) span 10 in both axes. The x split gives [(0,0), (0,10)] and [(10,0), (10,10)], the buffer sits at (5,5), and each half repeats the split on y. Every sink ends four levels deep with equal wire delay, so the skew is zero.",
    },
};

export default module;

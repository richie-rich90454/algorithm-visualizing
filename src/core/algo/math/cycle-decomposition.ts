/**
 * cycle-decomposition.ts – Cycle Decomposition of a Permutation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A permutation rearranges the indices 0..n-1. Following i -> p[i] from any
 * index must eventually return to i, so the permutation splits into disjoint
 * cycles. Walking each unvisited index and marking every element it reaches
 * exposes those cycles, and combining their lengths gives the order (the
 * smallest power that is the identity) while the parity gives the sign.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every index is visited once
 *   Space: O(n) for the visited flags and the recorded cycles
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are indices and directed edges are i -> p[i].
 *   - The index being followed is YELLOW (comparing).
 *   - Members of the current cycle are BLUE (active).
 *   - Indices in earlier cycles are GREEN (visited).
 *   - The completed decomposition turns every element GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The cycles partition the indices; each index belongs to exactly one.
 *   - The order is the least common multiple of the cycle lengths.
 *   - The sign is (-1)^(n - number of cycles).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const CENTER_X = 220;
const CENTER_Y = 150;
const RADIUS = 110;

/**
 * Position node i around a circle.
 *
 * @param index Node index.
 * @param n Total number of nodes.
 * @returns Logical x and y coordinates.
 */
function position(index: number, n: number): { x: number; y: number } {
    const angle = (2 * Math.PI * index) / Math.max(1, n) - Math.PI / 2;
    return { x: CENTER_X + RADIUS * Math.cos(angle), y: CENTER_Y + RADIUS * Math.sin(angle) };
}

/**
 * Build the node entities.
 *
 * @param permutation The mapping.
 * @param states Per-index states.
 * @returns Node entities.
 */
function makeNodes(permutation: number[], states: Map<number, EntityState>): VisualEntity[] {
    return permutation.map((target, index) => {
        const { x, y } = position(index, permutation.length);
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: String(index),
            value: index,
            state: states.get(index) ?? "idle",
            x,
            y,
            width: 44,
            height: 44,
            metadata: { index, pointsTo: target },
        };
    });
}

/**
 * Build the directed edges i -> p[i].
 *
 * @param permutation The mapping.
 * @param states Per-source states.
 * @returns Edge entities.
 */
function makeEdges(permutation: number[], states: Map<number, EntityState>): VisualEdge[] {
    return permutation.map((target, index) => ({
        id: `edge-${index}-${target}`,
        sourceId: `node-${index}`,
        targetId: `node-${target}`,
        label: "",
        state: states.get(index) ?? "idle",
        directed: true,
    }));
}

/** Greatest common divisor. */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

/** Least common multiple. */
function lcm(a: number, b: number): number {
    return (a / gcd(a, b)) * b;
}

/**
 * The cycle-decomposition generator.
 *
 * @param input `{ permutation }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { permutation?: number[] } | null) ?? {};
    const fallback = [3, 0, 4, 1, 2];
    const raw = Array.isArray(task.permutation)
        ? task.permutation.map((v) => Math.trunc(Number(v)))
        : fallback;
    const n = raw.length;
    const valid =
        n >= 1 &&
        n <= 12 &&
        raw.every((v) => Number.isInteger(v) && v >= 0 && v < n) &&
        new Set(raw).size === n;
    const permutation = valid ? raw : fallback;
    const size = permutation.length;

    const visited = new Array<boolean>(size).fill(false);
    const cycles: number[][] = [];
    let order = 1;
    let step = 0;

    const nodeStates = (
        current: number,
        cycle: Set<number>,
        finished = false,
    ): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < size; i += 1) {
            if (finished) {
                states.set(i, "sorted");
            } else if (i === current) {
                states.set(i, "comparing");
            } else if (cycle.has(i)) {
                states.set(i, "active");
            } else if (visited[i]) {
                states.set(i, "visited");
            }
        }
        return states;
    };

    const edgeStates = (current: number, cycle: Set<number>): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < size; i += 1) {
            if (i === current) {
                states.set(i, "path");
            } else if (cycle.has(i)) {
                states.set(i, "active");
            }
        }
        return states;
    };

    const frame = (
        current: number,
        cycle: Set<number>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(permutation, nodeStates(current, cycle, extra["done"] === true)),
        edges: makeEdges(permutation, edgeStates(current, cycle)),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            size,
            cycles: cycles.map((c) => `(${c.join(" ")})`).join(" "),
            cycleCount: cycles.length,
            lengths: cycles
                .map((c) => c.length)
                .sort((a, b) => a - b)
                .join(","),
            order,
            sign: (size - cycles.length) % 2 === 0 ? 1 : -1,
            ...extra,
        },
    });

    yield frame(
        -1,
        new Set(),
        `Decompose the permutation of ${size} elements into disjoint cycles.`,
        0,
    );
    step += 1;

    for (let i = 0; i < size; i += 1) {
        yield frame(-1, new Set(), `Consider index ${i}.`, 1, { index: i });
        step += 1;

        if (visited[i]) {
            yield frame(-1, new Set(), `${i} already belongs to an earlier cycle; skip it.`, 2, {
                index: i,
            });
            step += 1;
            continue;
        }

        const cycle = new Set<number>();
        let j = i;
        yield frame(j, cycle, `Start a new cycle at ${i}.`, 3, { index: i });
        step += 1;

        while (!visited[j]) {
            visited[j] = true;
            cycle.add(j);
            const next = permutation[j] as number;
            yield frame(j, cycle, `Visit ${j} and follow ${j} -> ${next}.`, 4, {
                current: j,
                next,
            });
            step += 1;
            j = next;
        }

        const members = [...cycle];
        cycles.push(members);
        order = lcm(order, members.length);
        yield frame(
            -1,
            cycle,
            `The cycle (${members.join(" ")}) closes with length ${members.length}.`,
            5,
            { length: members.length },
        );
        step += 1;
    }

    yield frame(
        -1,
        new Set(),
        `The order is the least common multiple of the lengths: ${order}.`,
        6,
    );
    step += 1;

    const sign = (size - cycles.length) % 2 === 0 ? 1 : -1;
    yield frame(
        -1,
        new Set(),
        `The sign is (-1)^(${size} - ${cycles.length}) = ${sign === 1 ? "+" : "-"}.`,
        7,
    );
    step += 1;

    yield frame(
        -1,
        new Set(),
        `Done: ${cycles.length} cycle(s), order ${order}, sign ${sign === 1 ? "even" : "odd"}.`,
        8,
        { done: true },
    );
}

/** The Cycle Decomposition module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Every permutation is a shuffle of separate loops. Pick any element, follow where it points, and you must come back to where you started; that loop is one cycle. Remove it and repeat on what is left.",
        invariants: [
            "Every marked index belongs to exactly one recorded cycle.",
            "Following the edges from an unmarked index never enters a marked cycle.",
            "The order is always a multiple of each cycle length found so far.",
        ],
        correctness:
            "The walk from i stays inside the permutation and cannot repeat an index before returning to i, because each index has exactly one preimage. So the walk closes a simple cycle containing i, and marking it removes exactly those indices. Repeating over all unvisited indices partitions the permutation into cycles. A power p acts as the identity exactly when p is a multiple of every cycle length, so the least such p is their least common multiple. A cycle of length L contributes L - 1 transpositions, so the sign is (-1)^(n - cycles).",
        complexityRationale:
            "Each index is marked once and each edge is followed once, so the walk is O(n). The visited array and the stored cycles hold O(n) entries.",
        uses: [
            "Computing the order and parity of a permutation",
            "Analyzing shuffles, ciphers, and card tricks",
            "Finding connected components of a functional graph",
        ],
        references: [
            "Dummit and Foote, Abstract Algebra, permutation groups",
            "Sedgewick and Wayne, Algorithms, section on permutation cycles",
        ],
        workedExample:
            "For p = [3, 0, 4, 1, 2]: 0 -> 3 -> 1 -> 0 is a 3-cycle and 2 -> 4 -> 2 is a 2-cycle. The order is lcm(3, 2) = 6 and the sign is (-1)^(5 - 2) = -1, so p is odd.",
    },
    id: "cycle-decomposition",
    name: "Cycle Decomposition",
    category: "math",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { permutation: [3, 0, 4, 1, 2] },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the permutation p and mark every index unvisited",
        "for each index i from 0 to n-1",
        "if i is already visited, skip it",
        "start a new cycle at i",
        "while j is not visited, mark j and move to p[j]",
        "record the cycle and update the order with its length",
        "the order is the least common multiple of the cycle lengths",
        "the sign is (-1)^(n - number of cycles)",
        "done: the cycles, order, and sign are known",
    ],
};

export default module;

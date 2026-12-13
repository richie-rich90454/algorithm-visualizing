/**
 * xor-mst.ts - Minimum Spanning Tree under XOR weights
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The vertices are integers and the weight of an edge is the bitwise XOR of
 * its endpoints. On the complete graph that weight has structure: split the
 * values by the highest bit. Every edge inside one half is cheaper than any
 * edge crossing the split, because a crossing edge pays that bit and an
 * inside edge does not. So the MST is the union of the MSTs of the two halves
 * plus the cheapest crossing edge. Recursing on the bit gives a trie-shaped
 * divide and conquer, and the crossing edge is found by descending the two
 * halves together while their bits agree.
 *
 * Time:  O(n log V) for n values with V-bit keys
 * Space: O(n log V) for the recursion
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    values?: number[];
}

interface Event {
    line: number;
    message: string;
    bit: number;
    group: number[];
    cross?: [number, number];
    total: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const values =
        task.values && task.values.length > 0
            ? task.values.map((v) => Math.max(0, Math.floor(Number(v) || 0)))
            : [3, 10, 5, 25, 2, 8];
    const maxValue = values.reduce((m, v) => Math.max(m, v), 0);
    let topBit = 0;
    while (1 << (topBit + 1) <= maxValue) {
        topBit += 1;
    }
    const width = topBit + 1;

    const bitOf = (index: number, bit: number): number => ((values[index] as number) >> bit) & 1;
    const xorOf = (pair: [number, number]): number =>
        (values[pair[0]] as number) ^ (values[pair[1]] as number);

    /** Cheapest pair between index sets a and b by XOR, from `bit` down. */
    const closest = (a: number[], b: number[], bit: number): [number, number] | null => {
        if (a.length === 0 || b.length === 0) {
            return null;
        }
        if (bit < 0) {
            return [a[0] as number, b[0] as number];
        }
        let best: [number, number] | null = null;
        for (const side of [0, 1]) {
            const aSide = a.filter((index) => bitOf(index, bit) === side);
            const bSide = b.filter((index) => bitOf(index, bit) === side);
            if (aSide.length > 0 && bSide.length > 0) {
                const pair = closest(aSide, bSide, bit - 1);
                if (pair !== null && (best === null || xorOf(pair) < xorOf(best))) {
                    best = pair;
                }
            }
        }
        if (best !== null) {
            return best;
        }
        // No shared side: both sets are homogeneous at this bit and opposite.
        return closest(a, b, bit - 1);
    };

    const events: Event[] = [];
    const solve = (group: number[], bit: number): number => {
        if (bit < 0 || group.length <= 1) {
            events.push({
                line: 1,
                message: `Group [${group.map((i) => values[i]).join(", ")}] is a single value or past bit 0: cost 0.`,
                bit,
                group,
                total: 0,
            });
            return 0;
        }
        events.push({
            line: 1,
            message: `Solve group [${group.map((i) => values[i]).join(", ")}] at bit ${bit}.`,
            bit,
            group,
            total: 0,
        });
        const zero = group.filter((index) => bitOf(index, bit) === 0);
        const one = group.filter((index) => bitOf(index, bit) === 1);
        events.push({
            line: 2,
            message: `Split by bit ${bit}: ${zero.length} value(s) in the 0 half, ${one.length} in the 1 half.`,
            bit,
            group,
            total: 0,
        });
        const costZero = solve(zero, bit - 1);
        const costOne = solve(one, bit - 1);
        let cost = costZero + costOne;
        events.push({
            line: 3,
            message: `Both halves solved: ${costZero} + ${costOne} = ${cost} so far.`,
            bit,
            group,
            total: cost,
        });
        if (zero.length > 0 && one.length > 0) {
            events.push({
                line: 4,
                message: `Both halves are nonempty, so one crossing edge is required at bit ${bit}.`,
                bit,
                group,
                total: cost,
            });
            const pair = closest(zero, one, bit - 1);
            if (pair !== null) {
                events.push({
                    line: 5,
                    message: `Cheapest crossing pair ${values[pair[0]]} xor ${values[pair[1]]} = ${xorOf(pair)}.`,
                    bit,
                    group,
                    cross: pair,
                    total: cost,
                });
                cost += xorOf(pair);
                events.push({
                    line: 6,
                    message: `Add the crossing edge: total ${cost}.`,
                    bit,
                    group,
                    cross: pair,
                    total: cost,
                });
            }
        }
        return cost;
    };

    const mst = solve(values.map((_, index) => index), topBit);

    const makeCells = (state: Map<string, EntityState>): VisualEntity[] =>
        values.map((value, index) => ({
            id: `value-${index}`,
            type: "cell",
            label: `${value} (${value.toString(2).padStart(width, "0")})`,
            value,
            state: state.get(`value-${index}`) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, value },
        }));

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeCells(new Map()),
        edges: [],
        description: `Build a binary trie of ${values.length} values using bits ${topBit} down to 0.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { bit: topBit, subtotal: 0, cross: -1, mst },
    };

    for (const event of events) {
        const states = new Map<string, EntityState>();
        for (const index of event.group) {
            states.set(`value-${index}`, "active");
        }
        if (event.cross) {
            states.set(`value-${event.cross[0]}`, "comparing");
            states.set(`value-${event.cross[1]}`, "comparing");
        }
        const entities = makeCells(states);
        entities.push({
            id: "cost",
            type: "cell",
            label: `cost ${event.total}`,
            value: event.total,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 0, total: event.total },
        });
        yield {
            stepNumber: step++,
            entities,
            edges: [],
            description: event.message,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                bit: event.bit,
                subtotal: event.total,
                cross: event.cross ? xorOf(event.cross) : -1,
                mst,
            },
        };
    }

    const finalStates = new Map<string, EntityState>();
    values.forEach((_, index) => finalStates.set(`value-${index}`, "sorted"));
    const finalEntities = makeCells(finalStates);
    finalEntities.push({
        id: "cost",
        type: "cell",
        label: `MST ${mst}`,
        value: mst,
        state: "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0, total: mst },
    });
    yield {
        stepNumber: step,
        entities: finalEntities,
        edges: [],
        description: `Done: the XOR minimum spanning tree weighs ${mst}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { bit: -1, subtotal: mst, cross: -1, mst },
    };
}

const module: AlgorithmModule = {
    id: "xor-mst",
    name: "XOR Minimum Spanning Tree",
    category: "mst",
    complexity: { time: "O(n log V)", space: "O(n log V)" },
    defaultInput: { values: [3, 10, 5, 25, 2, 8] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: insert every value into a binary trie, high bit first",
        "solve(group, bit): if the group has one value or bit < 0, return 0",
        "split the group into the 0 half and the 1 half by bit",
        "cost ← solve(0 half) + solve(1 half)",
        "if both halves are nonempty, one crossing edge is required",
        "find the crossing pair (a, b) that minimizes a xor b",
        "cost ← cost + (a xor b)",
        "done: the total cost is the weight of the minimum spanning tree",
    ],
    education: {
        intuition:
            "On a complete graph with XOR weights, the highest bit decides everything: every edge that stays inside one half has that bit clear, and every crossing edge pays it. One crossing edge is unavoidable to connect the halves, so the problem splits into two independent subproblems plus the cheapest crossing edge, one bit at a time.",
        invariants: [
            "At bit b, all edges inside a half weigh less than 2^(b+1), and all crossing edges weigh at least 2^b.",
            "The cheapest crossing edge is found by descending both halves together while their bits agree.",
            "The recursion returns the exact MST weight of the values in the group.",
        ],
        correctness:
            "Consider the cut between the 0 half and the 1 half at the highest bit. Every crossing edge has that bit set, every inside edge does not, so any crossing edge is heavier than every inside edge. By the cut property some cheapest crossing edge belongs to every MST, and after contracting it the two halves are independent. The recursion therefore adds exactly the cheapest crossing edge at each trie node, and the sum is the MST weight.",
        complexityRationale:
            "Each value appears in one group per bit level, so the recursion touches O(n log V) group entries. The crossing search descends at most log V bits and filters each group, so it stays within the same bound. Memory is the O(log V) recursion depth, each holding a partition of one group.",
        uses: [
            "Metric-free clustering of binary keys",
            "Building compact routing structures over hashed identifiers",
            "Teaching the cut property on a structured complete graph",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 23 (minimum spanning trees)",
            "Tarjan, 'Data Structures and Network Algorithms', 1983",
        ],
        workedExample:
            "For values 3 (011), 10 (1010), 5 (101), 25 (11001), 2 (010), 8 (1000) the top bit is 4. The 0 half holds 3, 5, 2 and the 1 half holds 10, 25, 8. Solving each half and adding the cheapest cross pair gives the same tree that Kruskal builds on the complete XOR graph.",
    },
};

export default module;

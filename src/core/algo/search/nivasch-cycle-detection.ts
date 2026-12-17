/**
 * nivasch-cycle-detection.ts – Nivasch Stack Cycle Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a functional graph (each vertex points to exactly one successor),
 * Nivasch's algorithm finds the cycle reachable from a start vertex with a
 * single stack instead of two moving pointers. The stack holds pairs
 * (value, position) whose values strictly increase from bottom to top. At each
 * step the current value pops every larger entry, and if the value now equals
 * the top entry the sequence has repeated itself. Because the smallest value
 * of a cycle is never popped once it appears, the algorithm always halts on the
 * second occurrence of that minimum, within two loops of the cycle.
 *
 * The stack uses O(log n) memory with high probability on a random function,
 * and the position of the repeat directly gives the cycle length. A short
 * second phase locates the cycle entry.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(mu + lambda) successor steps
 *   Space: O(log n) expected stack size (O(n) worst case)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each vertex is a node; its pointer is a directed edge.
 *   - The current value is GREEN (active).
 *   - Values currently held on the stack are PINK (highlight).
 *   - The repeated value is BLUE (path), and the cycle entry turns GREEN when
 *     the second phase finds it.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    next?: number[];
    start?: number;
}

interface StackEntry {
    value: number;
    index: number;
}

function snapshot(
    next: number[],
    current: number | null,
    stack: StackEntry[],
    repeated: number | null,
    entry: number | null,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const onStack = new Set(stack.map((item) => item.value));
    const entities: VisualEntity[] = next.map((to, index) => {
        let state: EntityState = "unvisited";
        if (index === current) state = "active";
        else if (index === repeated) state = "path";
        else if (index === entry) state = "sorted";
        else if (onStack.has(index)) state = "highlight";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: String(index),
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, next: to },
        };
    });
    const edges: VisualEdge[] = next.map((to, index) => ({
        id: `edge-${index}-${to}`,
        sourceId: `node-${index}`,
        targetId: `node-${to}`,
        label: "",
        state: index === current ? ("active" as EntityState) : ("idle" as EntityState),
        directed: true,
    }));
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.next) && task.next.length > 0 ? task.next : [1, 2, 3, 4, 5, 2];
    const next = raw.map((value, index) =>
        Number.isInteger(value) && value >= 0 && value < raw.length ? value : index,
    );
    const n = next.length;
    const startRaw = task.start;
    const start =
        Number.isInteger(startRaw) && (startRaw as number) >= 0 && (startRaw as number) < n
            ? (startRaw as number)
            : 0;

    let step = 0;
    let comparisons = 0;
    const stack: StackEntry[] = [];
    let x = start;
    let position = 0;
    let lambda: number | null = null;

    const emit = (
        description: string,
        line: number,
        current: number | null,
        repeated: number | null = null,
        entry: number | null = null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const { entities, edges } = snapshot(next, current, stack, repeated, entry);
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { position, stackSize: stack.length, comparisons, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Nivasch stack search from vertex ${start}; the stack keeps values that never saw a smaller successor.`,
        0,
        start,
    );

    // A repeat is guaranteed by mu + 2*lambda steps; 4n covers every finite graph.
    const limit = 4 * n + 10;
    while (position < limit) {
        yield emit(`Position ${position}: current value ${x}.`, 1, x);

        // Pop every stacked value larger than the current one.
        while (stack.length > 0 && (stack[stack.length - 1] as StackEntry).value > x) {
            const popped = stack.pop() as StackEntry;
            comparisons += 1;
            yield emit(
                `Pop (${popped.value}, ${popped.index}) – the smaller value ${x} can never repeat while it is hidden behind a bigger one.`,
                2,
                x,
                null,
                null,
                { comparisons },
            );
        }

        const top = stack[stack.length - 1];
        if (top !== undefined && top.value === x) {
            lambda = position - top.index;
            yield emit(
                `Value ${x} repeats: it was last stacked at position ${top.index}, so the cycle length is ${lambda}.`,
                3,
                x,
                x,
                null,
                { lambda },
            );
            break;
        }

        stack.push({ value: x, index: position });
        yield emit(
            `Push (${x}, ${position}); advance to next(${x}) = ${next[x]}.`,
            4,
            x,
            null,
            null,
            {
                comparisons,
            },
        );
        x = next[x] as number;
        position += 1;
    }

    if (lambda !== null && lambda > 0) {
        yield emit(
            `Cycle length lambda = ${lambda}; now locate the first vertex of the cycle.`,
            5,
            x,
            x,
            null,
            {
                lambda,
            },
        );

        let fast = start;
        for (let k = 0; k < lambda; k += 1) fast = next[fast] as number;
        yield emit(
            `Advance a fast pointer ${lambda} steps from the start to vertex ${fast}.`,
            6,
            fast,
            x,
            null,
            {
                lambda,
            },
        );

        let slow = start;
        let mu = 0;
        while (fast !== slow) {
            slow = next[slow] as number;
            fast = next[fast] as number;
            mu += 1;
            yield emit(`Move both pointers: slow ${slow}, fast ${fast}.`, 7, fast, x, slow, {
                lambda,
                mu,
            });
        }

        yield emit(
            `The cycle starts at mu = ${mu} and repeats every lambda = ${lambda} steps.`,
            8,
            slow,
            x,
            slow,
            {
                lambda,
                mu,
            },
        );
    } else {
        yield emit("No repetition was found within the step limit.", 8, x);
    }
}

/** The Nivasch Stack Cycle Detection module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep a stack of values that are still candidates for a future repeat, with smaller values below larger ones. A value can only repeat while it stays on the stack, so when a new value matches the top, the distance between the two positions is the cycle length.",
        invariants: [
            "Stack values strictly increase from bottom to top.",
            "Every stacked value has no later value smaller than it that was not popped.",
            "The minimum value of the reachable cycle is never popped once it appears.",
        ],
        correctness:
            "Suppose the cycle minimum is m and it appears first at position i. No later value is smaller than m, so m is never popped after position i. Every other cycle value is greater than m, so it is popped when m appears again. Therefore the second occurrence of m meets its own stack entry, and the difference of positions is exactly the cycle length. The second phase advances a fast pointer by lambda and walks both pointers together, so they first meet at the cycle entry.",
        complexityRationale:
            "Each position pushes at most once and pops at most once, so the total work is linear in the number of visited positions, and it halts within mu + 2*lambda steps. On a random function the stack behaves like a record sequence whose expected length is O(log n), though a strictly increasing input keeps every entry and uses O(n) space.",
        uses: [
            "Analyzing pseudo-random number generators and hash functions",
            "Detecting periodic states in simulations and cellular automata",
            "The collision step inside Pollard rho methods when a repeat must be found cheaply",
        ],
        references: [
            "G. Nivasch, Cycle detection using a stack, Information Processing Letters 90(3), 2004",
            "Knuth, The Art of Computer Programming, Vol. 2, Section 3.1",
        ],
        workedExample:
            "Take next = [1,2,3,4,5,2] and start 0. The values are 0,1,2,3,4,5,2. Each value is larger than the last, so all of them stack. When 2 appears again the stack top is (2,2): pop 5 and 4 and 3, then match 2. The cycle length is 6 - 2 = 4. Advancing a fast pointer four steps reaches vertex 4, and walking both pointers meets them at vertex 2, so mu = 2.",
    },
    id: "nivasch-cycle-detection",
    name: "Nivasch Stack Cycle Detection",
    category: "searching",
    complexity: { time: "O(mu + lambda)", space: "O(log n) expected" },
    // 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 2, so the cycle is 2-3-4-5 of length four.
    defaultInput: { next: [1, 2, 3, 4, 5, 2], start: 0 },
    visualType: "graph",
    run,
    pseudocode: [
        "start at x0 with an empty stack",
        "for j ← 0, 1, 2, ...: let x be the value at position j",
        "pop (xi, i) from the stack while xi > x",
        "if the stack top has xi = x: the sequence repeats at i",
        "otherwise push (x, j) and continue with f(x)",
        "set lambda ← j - i, the cycle length",
        "advance a fast pointer lambda steps from x0",
        "advance fast and slow together until they meet; mu ← that index",
        "done: report mu and lambda",
    ],
};

export default module;

/**
 * elimination-backoff-stack.ts - Elimination Stack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A concurrent stack must serialize every push and pop on one shared top
 * pointer, which becomes a bottleneck. An elimination stack adds a small
 * array of slots beside the lock-free stack. A push and a pop that meet in the
 * same slot cancel each other: the pop returns the pushed value directly and
 * neither touches the central stack. Only requests that fail to pair fall back
 * to the stack. This turns many contended pairs into local handoffs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k requests, O(s) work per request over s slots
 *   Space: O(k) for the stack and the slot array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the central stack; row 1 holds the elimination slots.
 *   - The active request is highlighted where it lands.
 *   - meta records pop results, pairings, and the final stack.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type OpType = "push" | "pop";

interface Op {
    type: OpType;
    value: number;
    arrival: number;
}

interface EliminationInput {
    ops?: Array<{ type: OpType; value?: number }>;
    slots?: number;
}

function makeCells(stack: number[], slots: Array<Op | null>, focusSlot: number): VisualEntity[] {
    const cols = Math.max(4, stack.length, slots.length);
    const entities: VisualEntity[] = [];
    for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            let label = "-";
            let filled = false;
            let state: EntityState = "unvisited";
            if (r === 0) {
                const value = stack[c];
                if (value !== undefined) {
                    label = String(value);
                    filled = true;
                    state = c === stack.length - 1 ? "active" : "sorted";
                }
            } else {
                const op = slots[c];
                if (op) {
                    label = op.type === "push" ? `+${op.value}` : "-";
                    filled = true;
                    state = c === focusSlot ? "active" : "sorted";
                }
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label,
                value: filled ? 1 : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, filled },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EliminationInput | null) ?? {};
    const rawOps =
        Array.isArray(task.ops) && task.ops.length > 0
            ? task.ops
            : [
                  { type: "push" as OpType, value: 1 },
                  { type: "pop" as OpType },
                  { type: "pop" as OpType },
                  { type: "push" as OpType, value: 2 },
                  { type: "push" as OpType, value: 3 },
                  { type: "pop" as OpType },
                  { type: "push" as OpType, value: 4 },
                  { type: "pop" as OpType },
              ];
    const slotsCount = Math.max(1, Math.min(8, Math.floor(Number(task.slots ?? 2)) || 2));
    const ops: Op[] = rawOps.map((op, arrival) => ({
        type: op.type === "pop" ? "pop" : "push",
        value: op.type === "pop" ? 0 : Math.floor(Number(op.value ?? arrival + 1)),
        arrival,
    }));

    const stack: number[] = [];
    const slots: Array<Op | null> = new Array(slotsCount).fill(null);
    const popResults: number[] = [];
    const pairings: string[] = [];
    let step = 0;

    const commit = (op: Op): number => {
        if (op.type === "push") {
            stack.push(op.value);
            return -1;
        }
        return stack.length > 0 ? (stack.pop() as number) : -1;
    };

    const frame = (
        focusSlot: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(stack, slots, focusSlot),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: Math.max(4, stack.length, slots.length),
            stack: [...stack],
            slots: slots.map((op) => (op ? (op.type === "push" ? op.value : -1) : -2)),
            popResults: [...popResults],
            pairings: [...pairings],
            eliminated: pairings.length,
            operations: ops.length,
            ...extra,
        },
    });

    yield frame(-1, "Keep a central stack plus a small elimination array of slots.", 0);

    for (let i = 0; i < ops.length; i += 1) {
        const op = ops[i]!;
        const slot = i % slotsCount;
        if (i === 0) yield frame(-1, `Process ${ops.length} concurrent requests one at a time.`, 1);
        yield frame(
            slot,
            `Request ${i} is ${op.type}${op.type === "push" ? ` ${op.value}` : ""}; it tries slot ${slot}.`,
            2,
        );

        const pending = slots[slot] ?? null;
        if (pending && pending.type !== op.type) {
            const pushed = pending.type === "push" ? pending.value : op.value;
            popResults.push(pushed);
            pairings.push(`+${pushed}/-`);
            slots[slot] = null;
            yield frame(
                slot,
                `A ${pending.type} and a ${op.type} meet in slot ${slot}, so they cancel.`,
                3,
            );
            yield frame(
                slot,
                `The pop returns ${pushed} directly, bypassing the central stack.`,
                4,
            );
            continue;
        }

        if (pending) {
            const result = commit(pending);
            if (pending.type === "pop") popResults.push(result);
            yield frame(
                slot,
                `Slot ${slot} already holds a ${pending.type}, so evict it to the central stack.`,
                5,
            );
        }
        slots[slot] = op;
        yield frame(
            slot,
            `Place the ${op.type} in slot ${slot} and wait for a matching request.`,
            2,
        );
    }

    const remaining = slots
        .filter((op): op is Op => op !== null)
        .sort((a, b) => a.arrival - b.arrival);
    for (const op of remaining) {
        const result = commit(op);
        if (op.type === "pop") popResults.push(result);
    }
    yield frame(
        -1,
        `Drain ${remaining.length} unmatched request(s) into the central stack in arrival order.`,
        5,
    );

    yield frame(
        -1,
        `Done: the stack holds [${stack.join(", ")}] and pops returned [${popResults.join(", ")}].`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "elimination-backoff-stack",
    name: "Elimination Stack",
    category: "parallel-distributed",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: {
        slots: 2,
        ops: [
            { type: "push", value: 1 },
            { type: "pop" },
            { type: "pop" },
            { type: "push", value: 2 },
            { type: "push", value: 3 },
            { type: "pop" },
            { type: "push", value: 4 },
            { type: "pop" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "keep a central stack plus a small elimination array",
        "for each push or pop request",
        "try the array slot chosen for this request; place the request in the slot and wait for a match",
        "if a push meets a pop in the same slot, they cancel",
        "a pop that cancels returns the pushed value directly",
        "otherwise evict any same-kind request to the stack; drain the remaining slots into the stack at the end",
        "done: report the values returned by every pop",
    ],
    education: {
        intuition:
            "A push followed closely by a pop can simply hand the value over, like two people meeting in a hallway, without either visiting the shared stack. The slot array is that hallway. Only requests that cannot find a partner pay the cost of the central stack, so contention drops when pushes and pops balance out.",
        invariants: [
            "Every eliminated pair contains one push and one pop.",
            "Each push value is returned by at most one pop.",
            "A request is either in a slot, on the central stack, or already completed.",
        ],
        correctness:
            "A push and a pop that cancel can be linearized next to each other, because the pop returns exactly the value the push inserted and no other operation observes the stack in between. Requests that do not cancel are committed to the central stack in arrival order, which respects a valid sequential stack order. Draining the remaining slots at the end completes every request, so each operation has a single linearization point and the results are consistent with some sequential stack execution.",
        complexityRationale:
            "Each request probes one slot and does constant extra work, so k requests cost O(k) time, with O(s) per-request overhead for s slots. The stack, slot array, and recorded results use O(k) space.",
        uses: [
            "High-contention concurrent stacks in thread pools",
            "Work-stealing deques that pair pushes with steals",
            "Teaching contention reduction in lock-free structures",
        ],
        references: [
            "Hendler, Shavit, and Yerushalmi, A Scalable Lock-Free Stack Algorithm, 2004",
            "Herlihy and Shavit, The Art of Multiprocessor Programming",
        ],
        workedExample:
            "With two slots, push 1 sits in slot 0 and the next pop takes slot 1. A second pop finds push 1 in slot 0, so they cancel and the pop returns 1 without touching the stack. Later a push 3 and a push 4 collide in slot 0; the older push 3 is evicted to the stack while push 4 waits.",
    },
};

export default module;

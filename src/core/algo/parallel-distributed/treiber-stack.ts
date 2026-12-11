/**
 * treiber-stack.ts - Treiber Lock-Free Stack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Treiber stack is the classic lock-free stack. A push reads the current
 * top pointer, builds a node whose next pointer is that top, and installs the
 * node with a single compare-and-swap. A pop reads the top and tries to swing
 * the pointer to the next node. When another thread updates the top between
 * the read and the swap, the CAS fails and the operation re-reads and retries.
 * No lock is ever taken, so progress never depends on one thread being
 * scheduled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(operations * retries) expected
 *   Space: O(nodes) for the stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per stack slot, bottom to top.
 *   - The top slot is highlighted while a CAS is in flight.
 *   - The final frame reports the stack contents and the retry count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Op {
    kind: "push" | "pop";
    value: number;
}

const DEFAULT_OPS: Op[] = [
    { kind: "push", value: 3 },
    { kind: "push", value: 7 },
    { kind: "pop", value: 0 },
    { kind: "push", value: 1 },
    { kind: "pop", value: 0 },
    { kind: "pop", value: 0 },
    { kind: "push", value: 9 },
];

function parseOps(raw: unknown): Op[] {
    if (!Array.isArray(raw)) return DEFAULT_OPS;
    const ops: Op[] = [];
    for (const entry of raw) {
        if (typeof entry !== "string") continue;
        const parts = entry.trim().toLowerCase().split(/\s+/);
        if (parts[0] === "push" && parts[1] !== undefined) {
            const value = Number(parts[1]);
            if (Number.isFinite(value)) ops.push({ kind: "push", value });
        } else if (parts[0] === "pop") {
            ops.push({ kind: "pop", value: 0 });
        }
    }
    return ops.length > 0 ? ops : DEFAULT_OPS;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ops?: unknown; contention?: number[] } | null) ?? {};
    const ops = parseOps(task.ops);
    const contention = ops.map((_, i) => {
        const supplied = task.contention?.[i];
        if (typeof supplied === "number" && supplied >= 0) return Math.floor(supplied);
        return i % 3 === 1 ? 1 : 0;
    });

    const stack: number[] = [];
    const results: string[] = [];
    let retries = 0;
    let step = 0;

    const entities = (active: number): VisualEntity[] => {
        const length = Math.max(1, stack.length);
        return Array.from({ length }, (_, index) => {
            const value = stack[index] ?? 0;
            const isTop = index === stack.length - 1;
            const state: EntityState = index === active ? "comparing" : isTop ? "active" : "sorted";
            return {
                id: `slot-${index}`,
                type: "bar" as const,
                label: stack.length === 0 ? "empty" : String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, top: isTop, depth: stack.length },
            };
        });
    };

    const meta = (op: number, extra: Record<string, number | string | boolean> = {}) => ({
        op,
        label: op >= 0 && op < ops.length ? `${ops[op]!.kind}${ops[op]!.kind === "push" ? ` ${ops[op]!.value}` : ""}` : "init",
        stack: [...stack],
        retries,
        results: [...results],
        top: stack.length > 0 ? (stack[stack.length - 1] as number) : null,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: entities(-1),
        edges: [],
        description: `Starting an empty lock-free stack with ${ops.length} operation(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(-1),
    };
    step += 1;

    for (let i = 0; i < ops.length; i += 1) {
        const op = ops[i] as Op;
        const fails = contention[i] ?? 0;
        let attempt = 0;
        for (;;) {
            const top = stack.length > 0 ? (stack[stack.length - 1] as number) : null;

            yield {
                stepNumber: step,
                entities: entities(stack.length - 1),
                edges: [],
                description: `Operation ${i + 1} (${op.kind}) reads the top pointer${top === null ? " as null" : ` as ${top}`}.`,
                codeLineNumber: 0,
                layout: "array",
                meta: meta(i, { attempt }),
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: entities(stack.length - 1),
                edges: [],
                description:
                    op.kind === "push"
                        ? `Preparing a node holding ${op.value} whose next pointer is ${top === null ? "null" : top}.`
                        : `Preparing to swing the top pointer to ${top === null ? "null" : "the next node"}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta(i, { attempt }),
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: entities(stack.length - 1),
                edges: [],
                description: `Compare-and-swap attempt ${attempt + 1} on the top pointer.`,
                codeLineNumber: 2,
                layout: "array",
                meta: meta(i, { attempt }),
            };
            step += 1;

            if (attempt < fails) {
                const competitor = 100 + i * 10 + attempt;
                stack.push(competitor);
                retries += 1;
                yield {
                    stepNumber: step,
                    entities: entities(stack.length - 1),
                    edges: [],
                    description: `CAS failed: another thread pushed ${competitor}. Re-reading the top and retrying.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: meta(i, { attempt, competitor }),
                };
                step += 1;
                attempt += 1;
                continue;
            }

            if (op.kind === "push") {
                stack.push(op.value);
            } else {
                const popped = stack.pop();
                results.push(popped === undefined ? "empty" : String(popped));
            }
            yield {
                stepNumber: step,
                entities: entities(stack.length - 1),
                edges: [],
                description: `CAS succeeded: the ${op.kind} is linearized at this swap.`,
                codeLineNumber: 4,
                layout: "array",
                meta: meta(i, { attempt }),
            };
            step += 1;

            if (op.kind === "pop") {
                yield {
                    stepNumber: step,
                    entities: entities(stack.length - 1),
                    edges: [],
                    description: `The popped node is retired only after the successful swap.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: meta(i, { attempt }),
                };
                step += 1;
            }
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: entities(-1),
        edges: [],
        description: `Done: stack is [${stack.join(", ")}] after ${retries} retry(ies).`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta(-1),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A stack is just a top pointer. Instead of locking around it, a thread reads the pointer, prepares its change, and asks the hardware to swap the pointer only if it still holds the value it read. If another thread got there first the swap is refused, and the thread simply reads again. Optimistic retry replaces mutual exclusion.",
        invariants: [
            "The top pointer always names a node whose next chain is a valid stack.",
            "A CAS succeeds only if the top pointer is unchanged since it was read.",
            "After a successful swap the operation is linearized.",
            "A popped node is retired only after the swap that removed it.",
        ],
        correctness:
            "Each operation computes its intended new top from a snapshot of the old top. The compare-and-swap atomically checks that the snapshot is still current and, if so, installs the new top. If another operation intervened, the snapshot is stale and the CAS fails, so the operation re-reads and recomputes. Thus every successful swap is a valid atomic transition of the stack, and the sequence of successful swaps is a linearization of the concurrent operations.",
        complexityRationale:
            "Each attempt does constant work, and the number of attempts is the retry count, which is small under low contention. The stack stores one node per element, so space is linear in the number of live nodes.",
        uses: [
            "Lock-free memory pools and free lists",
            "Concurrent data structures in runtimes and allocators",
            "Teaching compare-and-swap and the ABA caveat",
        ],
        references: [
            "Treiber, Systems Programming: Coping with Parallelism, 1986",
            "Herlihy and Shavit, The Art of Multiprocessor Programming, Chapter 11",
        ],
        workedExample:
            "Two threads push 3 and 7 starting from an empty stack. Thread A reads top null and prepares next null. Thread B installs 3 first. A's CAS fails because top is now 3, so A re-reads, links its node to 3, and succeeds, leaving 7 on top of 3.",
    },
    id: "treiber-stack",
    name: "Treiber Lock-Free Stack",
    category: "parallel-distributed",
    complexity: { time: "O(ops * retries) expected", space: "O(nodes)" },
    defaultInput: {
        ops: ["push 3", "push 7", "pop", "push 1", "pop", "pop", "push 9"],
        contention: [0, 1, 0, 2, 0, 0, 1],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the current top pointer into a local copy",
        "build the new node or choose the next pointer",
        "attempt compare-and-swap on the top pointer",
        "if the top changed, re-read it and retry",
        "otherwise the operation is linearized at the swap",
        "retire a popped node only after the swap succeeds",
        "done: report the final stack and total retries",
    ],
};

export default module;

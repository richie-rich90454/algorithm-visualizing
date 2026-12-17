/**
 * abstract-interpretation.ts – Worklist Abstract Interpretation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Runs a monotone dataflow analysis over a small control-flow graph. The
 * abstract domain tracks, for each variable, either "undefined", a known
 * constant, or "top" (any value). A worklist starts at the entry block and
 * propagates each block's outgoing state into its successors, joining with
 * what is already there. A successor is requeued only when its incoming state
 * grows, so the iteration stops at the least fixpoint.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(edges × height × cost of one transfer)
 *   Space: O(blocks × variables) for the incoming states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Blocks on the worklist are PINK (highlight).
 *   - The block being processed is YELLOW (comparing).
 *   - Processed blocks are GREEN (sorted); unreachable blocks stay gray.
 *   - A changed successor flashes PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Terminates because the domain has finite height.
 *   - The result over-approximates every concrete execution.
 *   - The fixpoint is independent of the worklist order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const VARIABLES = ["a", "b", "c", "d", "e"];
const BOTTOM = "⊥";
const TOP = "⊤";

type AbstractState = Record<string, string>;

interface Block {
    id: number;
    label: string;
    successors: number[];
}

const BLOCKS: Block[] = [
    { id: 0, label: "B0: a = A; b = 3", successors: [1] },
    { id: 1, label: "B1: c = a + b", successors: [2] },
    { id: 2, label: "B2: branch (both ways)", successors: [3, 4] },
    { id: 3, label: "B3: d = c * 2", successors: [5] },
    { id: 4, label: "B4: d = 1", successors: [5] },
    { id: 5, label: "B5: e = d + 1", successors: [6] },
    { id: 6, label: "B6: halt", successors: [] },
];

/** Least upper bound of two abstract values. */
function joinValue(left: string, right: string): string {
    if (left === BOTTOM) {
        return right;
    }
    if (right === BOTTOM) {
        return left;
    }
    if (left === right) {
        return left;
    }
    return TOP;
}

/** Least upper bound of two states, variable by variable. */
function joinState(left: AbstractState, right: AbstractState): AbstractState {
    const result: AbstractState = {};
    for (const variable of VARIABLES) {
        result[variable] = joinValue(left[variable] ?? BOTTOM, right[variable] ?? BOTTOM);
    }
    return result;
}

function equalState(left: AbstractState, right: AbstractState): boolean {
    return VARIABLES.every(
        (variable) => (left[variable] ?? BOTTOM) === (right[variable] ?? BOTTOM),
    );
}

/** Transfer function for one block. */
function transfer(block: number, state: AbstractState, initial: number): AbstractState {
    const out: AbstractState = { ...state };
    const value = (name: string): string => out[name] ?? BOTTOM;
    const sum = (left: string, right: string): string =>
        Number.isFinite(Number(left)) && Number.isFinite(Number(right))
            ? String(Number(left) + Number(right))
            : TOP;

    if (block === 0) {
        out.a = String(initial);
        out.b = "3";
    } else if (block === 1) {
        out.c = sum(value("a"), value("b"));
    } else if (block === 3) {
        out.d = Number.isFinite(Number(value("c"))) ? String(Number(value("c")) * 2) : TOP;
    } else if (block === 4) {
        out.d = "1";
    } else if (block === 5) {
        out.e = Number.isFinite(Number(value("d"))) ? String(Number(value("d")) + 1) : TOP;
    }
    return out;
}

/** Render a state in a stable variable order. */
function formatState(state: AbstractState): string {
    return VARIABLES.map((variable) => `${variable}=${state[variable] ?? BOTTOM}`).join(" ");
}

/**
 * The Worklist Abstract Interpretation generator.
 *
 * @param input `{ initial: number }` – the value assigned to `a` at entry.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { initial?: number } | null) ?? {};
    const initial =
        typeof task.initial === "number" && Number.isFinite(task.initial) ? task.initial : 2;

    const incoming: AbstractState[] = BLOCKS.map(() => ({}));
    incoming[0] = {};
    const worklist: number[] = [0];
    const queued = new Set<number>([0]);
    const processed = new Set<number>();

    let step = 0;
    let updates = 0;
    let iterations = 0;

    const snapshot = (): Array<Record<string, string>> =>
        incoming.map((state) =>
            Object.fromEntries(VARIABLES.map((variable) => [variable, state[variable] ?? BOTTOM])),
        );

    const frame = (
        current: number,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | Array<Record<string, string>>> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = BLOCKS.map((block) => ({
            id: `block-${block.id}`,
            type: "cell" as const,
            label: `B${block.id}`,
            value: block.label,
            state:
                states.get(block.id) ??
                (processed.has(block.id) ? "sorted" : queued.has(block.id) ? "highlight" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                block: block.id,
                code: block.label,
                inState: formatState(incoming[block.id] ?? {}),
                reachable: VARIABLES.some(
                    (variable) => (incoming[block.id]?.[variable] ?? BOTTOM) !== BOTTOM,
                ),
            },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                initial,
                updates,
                iterations,
                worklist: [...worklist],
                states: snapshot(),
                ...extra,
            },
        };
    };

    yield frame(
        -1,
        new Map(),
        `Start with a = ${initial}: only the entry block is reachable, so the worklist holds B0.`,
        0,
    );

    while (worklist.length > 0 && iterations < 200) {
        iterations += 1;
        const block = worklist.shift() as number;
        queued.delete(block);

        yield frame(
            block,
            new Map([[block, "comparing" as EntityState]]),
            `Take B${block} from the worklist; its incoming state is ${formatState(incoming[block] ?? {})}.`,
            1,
        );

        const out = transfer(block, incoming[block] ?? {}, initial);
        processed.add(block);

        yield frame(
            block,
            new Map([[block, "active" as EntityState]]),
            `Apply B${block}'s transfer function: out is ${formatState(out)}.`,
            2,
        );

        for (const successor of BLOCKS[block]?.successors ?? []) {
            const before = incoming[successor] ?? {};
            const after = joinState(before, out);
            const changed = !equalState(before, after);

            yield frame(
                successor,
                new Map([
                    [block, "sorted" as EntityState],
                    [successor, "comparing" as EntityState],
                ]),
                changed
                    ? `Join into B${successor}: ${formatState(before)} ⊔ out = ${formatState(after)}.`
                    : `Join into B${successor} changes nothing: ${formatState(after)}.`,
                3,
                { successor, changed },
            );

            if (changed) {
                incoming[successor] = after;
                updates += 1;
                if (!queued.has(successor)) {
                    worklist.push(successor);
                    queued.add(successor);
                }
                yield frame(
                    successor,
                    new Map([[successor, "pivot" as EntityState]]),
                    `B${successor} grew, so push it back onto the worklist.`,
                    4,
                    { successor, changed: true },
                );
            }
        }
    }

    yield frame(
        -1,
        new Map(),
        `Fixpoint reached after ${updates} update(s): ${BLOCKS.map((block) => `B${block.id} { ${formatState(incoming[block.id] ?? {})} }`).join("  ")}`,
        5,
        { updates },
    );
}

/** The Worklist Abstract Interpretation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Follow the data instead of scanning every block forever. Keep a queue of blocks whose incoming state may have changed, process one, and push its successors only when their state actually grows. The state only moves up a finite lattice, so the queue must drain.",
        invariants: [
            "Every incoming state over-approximates all concrete values reaching that block.",
            "A block is on the worklist whenever its incoming state changed since it was last processed.",
            "Once the worklist drains, applying any transfer function changes nothing.",
        ],
        correctness:
            "Initially only the entry is reachable, which is sound. Each processed block applies its transfer function exactly and joins the result into every successor, so soundness is preserved. Since a successor is requeued on every strict growth and the lattice has finite height, the process terminates at a post-fixpoint. Any concrete execution can be replayed through the same joins, proving the fixpoint bounds it.",
        complexityRationale:
            "Each update raises at least one variable by one lattice level, and there are at most blocks × variables × height such raises. Each raise costs one edge traversal and one transfer, giving O(edges × height × transfer cost) time. Storing one state per block takes O(blocks × variables) space.",
        uses: [
            "Constant propagation and dead-branch elimination in compilers",
            "Definite-assignment and nullness checks",
            "Sign, interval, and taint analyses in static analyzers",
        ],
        references: [
            "Kildall, A unified approach to global program optimization, POPL, 1973",
            "Cousot and Cousot, Abstract interpretation: a unified lattice model, POPL, 1977",
            "Nielson, Nielson, and Hankin, Principles of Program Analysis, 1999",
        ],
        workedExample:
            "With a = 2 the entry gives b = 3 and c = 5. Both branches of `if flag` are reachable, so B5 joins d = 10 from B3 with d = 1 from B4 and obtains d = ⊤. Then e = d + 1 is also ⊤, even though every concrete run computes a specific e.",
    },
    id: "abstract-interpretation",
    name: "Worklist Abstract Interpretation",
    category: "searching",
    complexity: { time: "O(edges × height × transfer cost)", space: "O(blocks × variables)" },
    defaultInput: { initial: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: entry state is known; every other block is unreachable; worklist ← [entry]",
        "while the worklist is not empty: take a block B",
        "out(B) ← transfer(B, in(B))",
        "for each successor S: in(S) ← in(S) ⊔ out(B)",
        "if in(S) changed: push S onto the worklist",
        "done: every block's in-state is the least fixpoint",
    ],
};

export default module;

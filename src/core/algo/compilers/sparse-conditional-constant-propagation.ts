/**
 * sparse-conditional-constant-propagation.ts - SCCP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sparse conditional constant propagation (SCCP) combines constant propagation
 * with dead-branch elimination. Every value is on a three-level lattice:
 * undefined (no information yet), a concrete constant, or overdefined. Only
 * control-flow edges that can actually execute are followed, so assignments in
 * unreachable code never pollute a variable's value with overdefined and a
 * branch whose condition is constant keeps only its taken edge alive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E * V) in the worst case, linear in practice with a worklist
 *   Space: O(V + E) for the lattice, executable edges, and worklist
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per basic block, highlighted while it is processed.
 *   - meta carries the lattice value of every variable and the live edges.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Lattice = number | null | undefined;

interface Instr {
    op: "const" | "param" | "add" | "copy" | "phi" | "br" | "jump" | "exit";
    def?: string;
    value?: number;
    left?: string;
    right?: number;
    src?: string;
    args?: string[];
    cond?: string;
    cmp?: "<" | ">" | "==";
    other?: number;
}

interface Block {
    succ: number[];
    instrs: Instr[];
}

const DEFAULT_BLOCKS: Block[] = [
    {
        succ: [1, 2],
        instrs: [
            { op: "param", def: "n" },
            { op: "const", def: "x", value: 1 },
            { op: "br", cond: "x", cmp: "<", other: 2 },
        ],
    },
    { succ: [3], instrs: [{ op: "add", def: "y", left: "n", right: 1 }, { op: "jump" }] },
    { succ: [3], instrs: [{ op: "const", def: "z", value: 3 }, { op: "jump" }] },
    {
        succ: [4, 5],
        instrs: [
            { op: "phi", def: "w", args: ["y", "z"] },
            { op: "br", cond: "w", cmp: "<", other: 0 },
        ],
    },
    {
        succ: [],
        instrs: [
            { op: "add", def: "p", left: "w", right: 1 },
            { op: "add", def: "u", left: "z", right: 1 },
            { op: "exit" },
        ],
    },
    { succ: [], instrs: [{ op: "const", def: "q", value: 2 }, { op: "exit" }] },
];

function normalize(input: unknown): Block[] {
    const task = (input as { blocks?: unknown } | null) ?? {};
    if (!Array.isArray(task.blocks) || task.blocks.length === 0) {
        return DEFAULT_BLOCKS.map((b) => ({
            succ: [...b.succ],
            instrs: b.instrs.map((i) => ({ ...i })),
        }));
    }
    const raw = task.blocks as Array<{ succ?: unknown; instrs?: unknown }>;
    const n = raw.length;
    return raw.map((block) => {
        const succ = Array.isArray(block.succ)
            ? (block.succ as unknown[])
                  .map(Number)
                  .filter((s) => Number.isInteger(s) && s >= 0 && s < n)
            : [];
        const instrs = Array.isArray(block.instrs) ? (block.instrs as Instr[]) : [];
        return {
            succ: [...new Set(succ)],
            instrs: instrs.filter((i) => typeof i === "object" && i !== null),
        };
    });
}

function meet(a: Lattice, b: Lattice): Lattice {
    if (a === undefined) {
        return b;
    }
    if (b === undefined) {
        return a;
    }
    if (a === null || b === null) {
        return null;
    }
    return a === b ? a : null;
}

function format(value: Lattice): string {
    return value === undefined ? "undef" : value === null ? "over" : String(value);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const blocks = normalize(input);
    const n = blocks.length;
    const preds: number[][] = blocks.map(() => []);
    blocks.forEach((block, b) => block.succ.forEach((s) => preds[s]?.push(b)));

    const readVars = (ins: Instr): string[] => {
        if (ins.op === "add") {
            return ins.left ? [ins.left] : [];
        }
        if (ins.op === "copy") {
            return ins.src ? [ins.src] : [];
        }
        if (ins.op === "phi") {
            return ins.args ?? [];
        }
        if (ins.op === "br") {
            return ins.cond ? [ins.cond] : [];
        }
        return [];
    };
    const users = new Map<string, number[]>();
    blocks.forEach((block, b) =>
        block.instrs.forEach((ins) =>
            readVars(ins).forEach((v) => {
                const list = users.get(v) ?? [];
                if (!list.includes(b)) {
                    list.push(b);
                }
                users.set(v, list);
            }),
        ),
    );

    const values = new Map<string, Lattice>();
    const active = new Set<number>();
    const edges = new Set<string>();
    const work: number[] = [0];
    const queued = new Set<number>([0]);
    let step = 0;

    const snapshot = (): string[] =>
        [...values.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([v, val]) => `${v}=${format(val)}`);

    const frame = (
        description: string,
        line: number,
        current: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = blocks.map((_, b) => {
            const state: EntityState =
                b === current ? "comparing" : active.has(b) ? "visited" : "unvisited";
            return {
                id: `block-${b}`,
                type: "cell" as const,
                label: `B${b}`,
                value: active.has(b) ? "reachable" : "unreachable",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b, col: 0, reachable: active.has(b) },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: n,
                cols: 1,
                values: snapshot(),
                reachable: [...active].sort((a, b) => a - b),
                liveEdges: [...edges].sort(),
                ...extra,
            },
        };
    };

    const update = (def: string | undefined, next: Lattice): boolean => {
        if (def === undefined || next === undefined) {
            return false;
        }
        const old = values.get(def);
        if (old === next) {
            return false;
        }
        values.set(def, next);
        for (const user of users.get(def) ?? []) {
            if (!queued.has(user)) {
                queued.add(user);
                work.push(user);
            }
        }
        return true;
    };

    const markEdge = (from: number, to: number | undefined): boolean => {
        if (to === undefined) {
            return false;
        }
        const key = `${from}->${to}`;
        if (edges.has(key)) {
            return false;
        }
        edges.add(key);
        if (!queued.has(to)) {
            queued.add(to);
            work.push(to);
        }
        return true;
    };

    yield frame("Only the entry edge is live and every value starts undefined.", 0, -1);

    function* evalInstr(b: number, ins: Instr): Generator<VisualFrame, void, unknown> {
        if (ins.op === "const") {
            const value = ins.value ?? 0;
            if (update(ins.def, value)) {
                yield frame(`B${b}: ${ins.def} becomes the constant ${value}.`, 8, b);
            }
        } else if (ins.op === "param") {
            if (update(ins.def, null)) {
                yield frame(`B${b}: parameter ${ins.def} starts overdefined.`, 7, b);
            }
        } else if (ins.op === "copy") {
            const source = values.get(ins.src ?? "");
            if (update(ins.def, source)) {
                yield frame(
                    `B${b}: ${ins.def} copies ${ins.src} as ${format(source)}.`,
                    source === null ? 7 : 8,
                    b,
                );
            } else if (source === undefined) {
                yield frame(
                    `B${b}: ${ins.src} is still undefined, so ${ins.def} stays undefined.`,
                    9,
                    b,
                );
            }
        } else if (ins.op === "add") {
            const left = values.get(ins.left ?? "");
            const next: Lattice =
                left === undefined ? undefined : left === null ? null : left + (ins.right ?? 0);
            if (update(ins.def, next)) {
                yield frame(
                    `B${b}: ${ins.def} = ${ins.left} + ${ins.right ?? 0} evaluates to ${format(next)}.`,
                    next === null ? 7 : 8,
                    b,
                );
            } else if (next === undefined) {
                yield frame(
                    `B${b}: ${ins.left} is undefined, so ${ins.def} stays undefined.`,
                    9,
                    b,
                );
            }
        } else if (ins.op === "phi") {
            let acc: Lattice = undefined;
            const ps = preds[b] ?? [];
            for (let i = 0; i < ps.length; i += 1) {
                if (edges.has(`${ps[i]}->${b}`)) {
                    acc = meet(acc, values.get((ins.args ?? [])[i] ?? ""));
                }
            }
            if (update(ins.def, acc) || acc === undefined) {
                yield frame(
                    `B${b}: phi ${ins.def} meets its live operands to ${format(acc)}.`,
                    1,
                    b,
                );
            }
        } else if (ins.op === "br") {
            const cond = values.get(ins.cond ?? "");
            if (cond === undefined) {
                return;
            }
            const [trueTarget, falseTarget] = blocks[b]?.succ ?? [];
            if (cond === null) {
                markEdge(b, trueTarget);
                markEdge(b, falseTarget);
                yield frame(
                    `B${b}: the branch condition is overdefined, so both edges become live.`,
                    2,
                    b,
                );
            } else {
                const other = ins.other ?? 0;
                const truth =
                    ins.cmp === ">"
                        ? cond > other
                        : ins.cmp === "=="
                          ? cond === other
                          : cond < other;
                markEdge(b, truth ? trueTarget : falseTarget);
                yield frame(
                    `B${b}: branch on constant ${cond} keeps only the ${truth ? "true" : "false"} edge.`,
                    6,
                    b,
                );
            }
        } else if (ins.op === "jump") {
            markEdge(b, blocks[b]?.succ[0]);
        }
    }

    while (work.length > 0) {
        const b = work.shift() as number;
        queued.delete(b);
        active.add(b);
        yield frame(`Pop B${b} from the worklist.`, 3, b);
        yield frame(`Evaluate every instruction in B${b} against the lattice.`, 4, b);
        const before = work.length;
        for (const ins of blocks[b]?.instrs ?? []) {
            yield* evalInstr(b, ins);
        }
        if (work.length > before) {
            yield frame(`A value or edge changed in B${b}; its users are re-enqueued.`, 5, b);
        }
    }

    yield frame(
        "Done: constants are known and blocks without a live path are unreachable.",
        10,
        -1,
        {
            constants: [...values.entries()]
                .filter(([, v]) => typeof v === "number")
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([v, val]) => `${v}=${val}`),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Constant propagation alone wastes effort on code that can never run, and reachability alone cannot see which branches are decided by constants. SCCP runs both at once: a value moves up a three-level lattice from unknown to constant to overdefined, and a branch edge is followed only when a path to it is live and its condition is not yet known to be impossible.",
        invariants: [
            "The lattice only moves upward: undefined, then constant, then overdefined.",
            "An edge is executable only when its source block is reachable and the branch could take it.",
            "A phi meets only the operands of executable incoming edges.",
            "A variable in an unreachable block never affects a reachable one.",
        ],
        correctness:
            "The algorithm is the least fixed point of two monotone systems: the value lattice with meet, and the set of executable edges. Adding an edge can only lower a phi's value and adding a value can only lower a branch condition, so the iteration terminates. At the fixed point every constant is justified by all reachable assignments and every followed edge by a condition that is not known false, which is exactly the definition of a sound and maximally precise sparse constant propagation.",
        complexityRationale:
            "Each variable moves up the lattice at most twice and each edge is marked once, and a change re-enqueues only its users. With a worklist the practical cost is linear in the instruction and edge count, while the worst case revisits blocks as values change, giving O(E * V). The lattice, edge set, and worklist take O(V + E) space.",
        uses: [
            "Dead-branch and unreachable-code elimination",
            "Folding constants before register allocation",
            "Enabling later optimizations such as dead code removal",
        ],
        references: [
            'M. Wegman, F. Zadeck, "Constant Propagation with Conditional Branches", ACM TOPLAS 1991',
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 12",
        ],
        workedExample:
            "With n a parameter, x = 1, and a branch x < 2, the branch is constant true, so only the true edge survives. The false block's z = 3 is never evaluated. At the merge w = phi(y, z) meets only y = n + 1, which is overdefined, so w is overdefined and its branch keeps both edges.",
    },
    id: "sparse-conditional-constant-propagation",
    name: "Sparse Conditional Constant Propagation",
    category: "compilers",
    complexity: { time: "O(E*V)", space: "O(V + E)" },
    defaultInput: { blocks: DEFAULT_BLOCKS },
    visualType: "grid",
    run,
    pseudocode: [
        "mark only the entry edge executable and every value undefined",
        "a phi meets the values of its executable incoming edges",
        "a branch on a non-constant marks both edges executable",
        "take a block from the worklist",
        "evaluate its instructions against the lattice",
        "a changed value re-enqueues the instructions that use it",
        "a branch on a constant marks only the chosen edge executable",
        "otherwise the result is overdefined",
        "a constant operand yields a constant result",
        "an undefined operand leaves the result undefined",
        "done: report constants and unreachable blocks",
    ],
};

export default module;

/**
 * phi-elimination.ts - Eliminating Phi Functions (Out of SSA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SSA form is convenient for optimization but not for machines, so the last
 * phase of an SSA pipeline removes every phi function and replaces it with
 * ordinary copies on the incoming edges. A phi `x = phi(a, b)` becomes
 * `x <- a` on the first predecessor edge and `x <- b` on the second. When an
 * edge is critical (its source has several successors and its target has
 * several predecessors) the copies need a new block of their own, because a
 * copy on a shared edge would run for the wrong successor.
 *
 * Copies on one edge are parallel: all right-hand sides are read before any
 * left-hand side is written. A naive sequential emission is wrong when the
 * copies form a cycle such as `a <- b, b <- a`, because the first write
 * destroys a value the second one still needs. The scheduler emits a copy
 * whose destination is not read by any remaining copy, and when everything
 * left is a cycle it saves one destination in a temporary first, turning the
 * cycle into a chain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + C^2) for C copies on an edge, from the repeated scan
 *   Space: O(V + C) for blocks, copies, and the emitted code
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per block and per edge that carries copies.
 *   - The block whose phis are being processed is YELLOW (comparing).
 *   - The edge being scheduled is YELLOW, emitted copies turn GREEN (sorted).
 *   - A temporary inserted to break a cycle is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - After the pass no phi function remains.
 *   - Every parallel copy appears exactly once in the emitted code.
 *   - Reading the emitted code sequentially reproduces the parallel semantics.
 *   - A cycle of length k is broken with exactly one temporary.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Phi {
    variable: string;
    operands: string[];
}

interface Stmt {
    def: string;
    use: string | null;
}

interface Block {
    succ: number[];
    phis: Phi[];
    stmts: Stmt[];
}

interface EdgePlan {
    key: string;
    critical: boolean;
    parallel: Array<[string, string]>;
    emitted: Array<[string, string]>;
    temps: number;
}

const DEFAULT_BLOCKS: Block[] = [
    { succ: [1], phis: [], stmts: [{ def: "a0", use: null }, { def: "b0", use: null }, { def: "d0", use: null }] },
    {
        succ: [2, 3],
        phis: [
            { variable: "a1", operands: ["a0", "b1"] },
            { variable: "b1", operands: ["b0", "a1"] },
        ],
        stmts: [{ def: "t1", use: "a1" }],
    },
    { succ: [1], phis: [{ variable: "d1", operands: ["d0", "d2"] }], stmts: [] },
    { succ: [2], phis: [], stmts: [{ def: "d2", use: "d1" }] },
];

function cloneDefaults(): Block[] {
    return DEFAULT_BLOCKS.map((block) => ({
        succ: [...block.succ],
        phis: block.phis.map((phi) => ({ variable: phi.variable, operands: [...phi.operands] })),
        stmts: block.stmts.map((stmt) => ({ ...stmt })),
    }));
}

function normalize(input: unknown): Block[] {
    const task = (input as { blocks?: unknown } | null) ?? {};
    if (!Array.isArray(task.blocks) || task.blocks.length === 0) return cloneDefaults();
    const raw = task.blocks as Array<{ succ?: unknown; phis?: unknown; stmts?: unknown }>;
    const n = raw.length;
    const blocks: Block[] = raw.map((entry) => {
        const succ = Array.isArray(entry.succ)
            ? [...new Set((entry.succ as unknown[]).map(Number).filter((s) => Number.isInteger(s) && s >= 0 && s < n))]
            : [];
        const phis = Array.isArray(entry.phis)
            ? (entry.phis as Array<{ variable?: unknown; operands?: unknown }>)
                  .filter((phi) => typeof phi.variable === "string" && phi.variable.length > 0)
                  .map((phi) => ({
                      variable: phi.variable as string,
                      operands: Array.isArray(phi.operands)
                          ? (phi.operands as unknown[]).filter((op): op is string => typeof op === "string")
                          : [],
                  }))
            : [];
        const stmts = Array.isArray(entry.stmts)
            ? (entry.stmts as Array<{ def?: unknown; use?: unknown }>)
                  .filter((stmt) => typeof stmt.def === "string" && stmt.def.length > 0)
                  .map((stmt) => ({
                      def: stmt.def as string,
                      use: typeof stmt.use === "string" ? stmt.use : null,
                  }))
            : [];
        return { succ, phis, stmts };
    });
    return blocks.length > 0 ? blocks : cloneDefaults();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const blocks = normalize(input);
    const n = blocks.length;
    const preds: number[][] = blocks.map(() => []);
    blocks.forEach((block, b) => block.succ.forEach((s) => preds[s]?.push(b)));

    const plans: EdgePlan[] = [];
    for (let b = 0; b < n; b += 1) {
        const block = blocks[b] as Block;
        (preds[b] ?? []).forEach((p, index) => {
            const parallel: Array<[string, string]> = [];
            for (const phi of block.phis) {
                const operand = phi.operands[index];
                if (operand && operand.length > 0) parallel.push([phi.variable, operand]);
            }
            if (parallel.length === 0) return;
            const key = `${p}->${b}`;
            plans.push({
                key,
                critical: (blocks[p]?.succ.length ?? 0) > 1 && (preds[b]?.length ?? 0) > 1,
                parallel,
                emitted: [],
                temps: 0,
            });
        });
    }

    let activeKey: string | null = null;
    let activeBlock = -1;
    let activeCopy: string | null = null;
    let phase: "phi" | "copy" | "done" = "phi";
    let step = 0;

    const phiCount = blocks.reduce((sum, block) => sum + block.phis.length, 0);

    const planText = (plan: EdgePlan): string => {
        if (plan.emitted.length > 0) return plan.emitted.map(([d, s]) => `${d} <- ${s}`).join("; ");
        return plan.parallel.map(([d, s]) => `${d} <- ${s}`).join(", ");
    };

    const frame = (line: number, description: string, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        blocks.forEach((block, b) => {
            const phiText = phase === "phi" && block.phis.length > 0 ? block.phis.map((phi) => `${phi.variable} = phi`).join("; ") : "";
            const stmtText = block.stmts.map((stmt) => `${stmt.def} = ${stmt.use ?? "const"}`).join("; ");
            const text = [phiText, stmtText].filter((part) => part.length > 0).join("; ") || "entry";
            const state: EntityState = phase === "done" ? "sorted" : b === activeBlock ? "comparing" : "idle";
            entities.push({
                id: `block-${b}`,
                type: "cell",
                label: `B${b}`,
                value: text,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: b, kind: "block", text },
            });
        });
        plans.forEach((plan, index) => {
            const state: EntityState =
                phase === "done"
                    ? "sorted"
                    : plan.key === activeKey
                      ? "comparing"
                      : activeCopy !== null && plan.emitted.some(([d, s]) => `${d}<-${s}` === activeCopy)
                        ? "highlight"
                        : "idle";
            entities.push({
                id: `edge-${index}`,
                type: "cell",
                label: plan.key,
                value: planText(plan),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 1,
                    col: index,
                    kind: plan.critical ? "critical-edge" : "edge",
                    text: planText(plan),
                    parallel: plan.parallel.map(([d, s]) => `${d}<-${s}`).join(","),
                    emitted: plan.emitted.map(([d, s]) => `${d}<-${s}`).join(";"),
                },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 2,
                cols: Math.max(blocks.length, plans.length),
                phase,
                phiCount,
                phisRemaining: phase === "done" ? 0 : phiCount,
                parallel: plans.map((plan) => `${plan.key}|${plan.parallel.map(([d, s]) => `${d}<-${s}`).join(",")}`),
                emitted: plans.map((plan) => `${plan.key}|${plan.emitted.map(([d, s]) => `${d}<-${s}`).join(";")}`),
                criticalEdges: plans.filter((plan) => plan.critical).map((plan) => plan.key),
                temps: plans.reduce((sum, plan) => sum + plan.temps, 0),
                ...extra,
            },
        };
    };

    yield frame(0, `${phiCount} phi function(s) in ${n} block(s); compute predecessors and edge copies.`);

    for (let b = 0; b < n; b += 1) {
        const block = blocks[b] as Block;
        if (block.phis.length === 0) continue;
        activeBlock = b;
        yield frame(
            1,
            `Block B${b} has ${block.phis.length} phi(s): ${block.phis.map((phi) => `${phi.variable} = phi(${phi.operands.join(", ")})`).join("; ")}.`,
        );
        const incoming = plans.filter((plan) => plan.key.endsWith(`->${b}`));
        for (const plan of incoming) {
            activeKey = plan.key;
            if (plan.critical) {
                yield frame(
                    2,
                    `${plan.key} is critical: the source has several successors and the target several predecessors, so split it with an edge block.`,
                );
            }
            yield frame(
                3,
                `Append parallel copies to ${plan.key}: ${plan.parallel.map(([d, s]) => `${d} <- ${s}`).join(", ")}.`,
            );
        }
        activeKey = null;
    }

    phase = "copy";
    for (const plan of plans) {
        activeKey = plan.key;
        yield frame(4, `Schedule ${plan.key}: ${plan.parallel.length} parallel copy(ies), all right-hand sides read first.`);
        const copies: Array<[string, string]> = plan.parallel.map(([d, s]) => [d, s]);
        let tempIndex = 0;
        while (copies.length > 0) {
            const sources = new Set(copies.map(([, s]) => s));
            const ready = copies.findIndex(([d]) => !sources.has(d));
            if (ready >= 0) {
                const [d, s] = copies.splice(ready, 1)[0] as [string, string];
                plan.emitted.push([d, s]);
                activeCopy = `${d}<-${s}`;
                yield frame(5, `${plan.key}: ${d} is read by no remaining copy, so emit ${d} <- ${s}.`);
            } else {
                const [d] = copies[0] as [string, string];
                const temp = `t${tempIndex}`;
                tempIndex += 1;
                plan.temps += 1;
                plan.emitted.push([temp, d]);
                for (const copy of copies) {
                    if (copy[1] === d) copy[1] = temp;
                }
                activeCopy = `${temp}<-${d}`;
                yield frame(
                    6,
                    `${plan.key}: every remaining copy is in a cycle; save ${d} in ${temp} and rewrite the reads of ${d}.`,
                );
            }
        }
        activeCopy = null;
    }

    activeKey = null;
    phase = "done";
    const finalCode = [
        ...blocks.map((block, b) => `B${b}: ${block.stmts.map((stmt) => `${stmt.def} = ${stmt.use ?? "const"}`).join("; ") || "-"}`),
        ...plans.map((plan) => `${plan.key}${plan.critical ? " (new block)" : " (append)"}: ${plan.emitted.map(([d, s]) => `${d} <- ${s}`).join("; ")}`),
    ];
    yield frame(7, "Drop the phi functions; every merge is now an edge copy.", { finalCode });
    yield frame(8, `Done: ${plans.reduce((sum, plan) => sum + plan.emitted.length, 0)} cop(ies) emitted, ${plans.reduce((sum, plan) => sum + plan.temps, 0)} temporary(ies) used.`, {
        finalCode,
    });
}

const module: AlgorithmModule = {
    id: "phi-elimination",
    name: "Phi Elimination (Out of SSA)",
    category: "compilers",
    complexity: { time: "O(V + E + C²)", space: "O(V + C)" },
    defaultInput: { blocks: cloneDefaults() },
    visualType: "grid",
    run,
    pseudocode: [
        "input: a control-flow graph in SSA form with phi functions",
        "for each block B with phi functions and each predecessor P",
        "   if the edge P->B is critical, split it with an empty edge block",
        "   append the parallel copies phiVar <- operand to that edge",
        "while an edge still has unresolved copies",
        "   emit a copy whose destination is not read by another copy",
        "   if every remaining copy sits in a cycle, save one destination to a temp",
        "remove the phi functions and keep the ordinary statements",
        "done: ordinary code that computes the same values",
    ],
    education: {
        intuition:
            "A phi function is a merge: it names the value that arrives from whichever branch ran. A real machine has no phi, only moves, so the merge becomes a move on each incoming edge. The only trap is that the moves on one edge happen at the same instant, and a careless order can overwrite a value before it is copied. Scheduling the moves like a puzzle, and breaking a cycle with one temporary, makes a sequential program behave exactly like the parallel one.",
        invariants: [
            "Every phi has one copy per incoming edge, in the order of that block's predecessors.",
            "The emitted copies of an edge are a permutation of its parallel copies plus temporaries.",
            "After the pass no phi function remains in any block.",
            "A temporary is written before any copy that reads it.",
        ],
        correctness:
            "On a non-critical edge only the phi copies of that one target run, so appending them to the predecessor is safe. On a critical edge the copies would otherwise run for the other successor too, which is why the edge gets its own block. For the schedule, if a destination is not read by any remaining copy, emitting it cannot destroy a live value. If every remaining destination is read, the copies contain a cycle; saving one destination in a temporary and redirecting reads of it to the temporary preserves every original value, and each such operation removes one edge from the cycle. Induction on the number of remaining copies shows the emitted sequence computes exactly the parallel assignment.",
        complexityRationale:
            "Building the edge copies visits every block, predecessor, and phi once. Scheduling an edge rescans at most C copies for each of C emissions, so one edge costs O(C^2); summing over edges gives the bound. Blocks, copies, and emitted code are the only storage.",
        uses: [
            "Lowering SSA back to machine code in optimizing compilers",
            "Preparing SSA-based IR for register allocation",
            "Teaching the parallel-copy problem in compiler courses",
        ],
        references: [
            "R. Cytron, J. Ferrante, B. Rosen, M. Wegman, K. Zadeck, \"Efficiently Computing Static Single Assignment Form and the Control Dependence Graph\", ACM TOPLAS 1991",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 19",
            "K. Cooper, T. Harvey, K. Kennedy, \"A Simple, Fast Dominance Algorithm\", Software Practice and Experience 2001",
        ],
        workedExample:
            "A loop header holds a1 = phi(a0, b1) and b1 = phi(b0, a1). The back edge carries the parallel copies a1 <- b1 and b1 <- a1, a two-cycle. No destination is unread, so the scheduler emits t0 <- a1, rewrites the reads of a1 to t0, then emits a1 <- b1 and b1 <- t0. The pair has swapped, as the parallel assignment requires, with one temporary.",
    },
};

export default module;

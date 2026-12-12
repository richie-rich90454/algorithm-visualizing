/**
 * dead-store-elimination.ts - Dead Store Elimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A store is dead when no path from it reads the stored variable before the
 * variable is overwritten. Dead stores waste bandwidth and can keep a value
 * alive in a cache line for no reason. The pass computes live-in and live-out
 * sets with backward dataflow, then scans each block backward: a store whose
 * variable is not live afterward is deleted, and deleting it can expose an
 * earlier store to the same variable as dead as well.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B * S * V) for B blocks, S statements, and V variables
 *   Space: O(B * V) for the live sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per statement, row indexed by block.
 *   - The statement being scanned is highlighted; dead stores turn red.
 *   - meta carries live-in, live-out, and the deleted stores.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Stmt {
    kind: "store" | "use";
    name: string;
    value?: number;
}

interface Block {
    succ: number[];
    stmts: Stmt[];
}

const DEFAULT_BLOCKS: Block[] = [
    { succ: [1, 2], stmts: [{ kind: "store", name: "x", value: 1 }] },
    {
        succ: [3],
        stmts: [
            { kind: "use", name: "x" },
            { kind: "store", name: "x", value: 2 },
            { kind: "store", name: "x", value: 6 },
        ],
    },
    { succ: [3], stmts: [{ kind: "store", name: "x", value: 3 }] },
    {
        succ: [],
        stmts: [
            { kind: "store", name: "x", value: 4 },
            { kind: "use", name: "x" },
            { kind: "store", name: "z", value: 5 },
        ],
    },
];

function normalize(input: unknown): Block[] {
    const task = (input as { blocks?: unknown } | null) ?? {};
    if (!Array.isArray(task.blocks) || task.blocks.length === 0) {
        return DEFAULT_BLOCKS.map((b) => ({ succ: [...b.succ], stmts: b.stmts.map((s) => ({ ...s })) }));
    }
    const raw = task.blocks as Array<{ succ?: unknown; stmts?: unknown }>;
    const n = raw.length;
    return raw.map((block) => ({
        succ: Array.isArray(block.succ)
            ? [...new Set((block.succ as unknown[]).map(Number).filter((s) => Number.isInteger(s) && s >= 0 && s < n))]
            : [],
        stmts: Array.isArray(block.stmts)
            ? (block.stmts as Array<{ kind?: unknown; name?: unknown; value?: unknown }>)
                  .filter((s) => (s.kind === "store" || s.kind === "use") && typeof s.name === "string")
                  .map((s) => ({
                      kind: s.kind as "store" | "use",
                      name: s.name as string,
                      ...(typeof s.value === "number" ? { value: s.value } : {}),
                  }))
            : [],
    }));
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
    return a.size === b.size && [...a].every((v) => b.has(v));
}

function setText(set: Set<string>): string {
    return `{${[...set].sort().join(",")}}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const blocks = normalize(input);
    const n = blocks.length;
    const liveIn: Array<Set<string>> = blocks.map(() => new Set<string>());
    const liveOut: Array<Set<string>> = blocks.map(() => new Set<string>());
    const dead = new Set<string>();
    const totalStmts = blocks.reduce((sum, b) => sum + b.stmts.length, 0);
    const maxStmts = Math.max(1, ...blocks.map((b) => b.stmts.length));
    let active = "";
    let step = 0;

    const frame = (
        description: string,
        line: number,
        current: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        active = current;
        const entities: VisualEntity[] = [];
        blocks.forEach((block, b) =>
            block.stmts.forEach((stmt, i) => {
                const key = `${b}:${i}`;
                const state: EntityState =
                    key === active ? "comparing" : dead.has(key) ? "error" : "idle";
                entities.push({
                    id: `stmt-${b}-${i}`,
                    type: "cell" as const,
                    label: stmt.kind === "use" ? `use ${stmt.name}` : `${stmt.name} = ${stmt.value ?? "?"}`,
                    value: stmt.name,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: b, col: i, kind: stmt.kind },
                });
            }),
        );
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: n,
                cols: maxStmts,
                liveIn: liveIn.map((set, b) => `B${b}${setText(set)}`),
                liveOut: liveOut.map((set, b) => `B${b}${setText(set)}`),
                dead: [...dead].sort(),
                ...extra,
            },
        };
    };

    yield frame("Initialize live-in and live-out of every block to the empty set.", 0, "");

    let changed = true;
    let round = 0;
    while (changed) {
        changed = false;
        round += 1;
        for (let b = n - 1; b >= 0; b -= 1) {
            const out = new Set<string>();
            for (const succ of blocks[b]?.succ ?? []) {
                for (const v of liveIn[succ] ?? []) out.add(v);
            }
            if (!sameSet(out, liveOut[b] as Set<string>)) {
                liveOut[b] = out;
                changed = true;
            }
            yield frame(`Round ${round}: live-out of B${b} is the union of its successors' live-in.`, 1, ``, {
                block: b,
            });
            const live = new Set(out);
            const stmts = blocks[b]?.stmts ?? [];
            for (let i = stmts.length - 1; i >= 0; i -= 1) {
                const stmt = stmts[i] as Stmt;
                if (stmt.kind === "use") {
                    live.add(stmt.name);
                    yield frame(`B${b} statement ${i} reads ${stmt.name}; add it to the live set.`, 2, `${b}:${i}`);
                } else {
                    live.delete(stmt.name);
                    yield frame(`B${b} statement ${i} defines ${stmt.name}; remove it from the live set.`, 3, `${b}:${i}`);
                }
            }
            if (!sameSet(live, liveIn[b] as Set<string>)) {
                liveIn[b] = live;
                changed = true;
            }
            yield frame(`Live-in of B${b} becomes ${setText(live)}.`, 4, ``, { block: b });
        }
    }

    yield frame(`No live set changed after ${round} round(s).`, 5, "");

    for (let b = 0; b < n; b += 1) {
        const live = new Set(liveOut[b] ?? []);
        const stmts = blocks[b]?.stmts ?? [];
        for (let i = stmts.length - 1; i >= 0; i -= 1) {
            const stmt = stmts[i] as Stmt;
            if (stmt.kind === "use") {
                live.add(stmt.name);
            } else if (live.has(stmt.name)) {
                live.delete(stmt.name);
            } else {
                dead.add(`${b}:${i}`);
                yield frame(`Store ${stmt.name} at B${b}:${i} is dead; delete it.`, 6, `${b}:${i}`);
            }
        }
    }

    yield frame(`Recheck earlier stores after deletion; ${dead.size} store(s) are dead in total.`, 7, "");
    yield frame("Done: the remaining stores all have a read on some path.", 8, "", {
        deadStores: [...dead].sort(),
        totalStmts,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A value written to memory is worth keeping only if somebody reads it before the next write. Scanning a block backward, a read makes its variable live and a write makes it not live, because the old value is gone. A store to a variable that is already not live overwrites a value nobody wanted, so it can be deleted.",
        invariants: [
            "A variable is live-in to a block if some path from the entry reads it before redefining it.",
            "live-out of a block is the union of live-in over its successors.",
            "Backward scanning maintains the live set exactly at the current statement.",
            "A deleted store never changes the set of reads a program can perform.",
        ],
        correctness:
            "Liveness is the least fixed point of liveIn(b) = use(b) union (liveOut(b) minus def(b)) and liveOut(b) = union of liveIn over successors, the standard backward may-analysis. The initial empty sets are below the solution and the transfer functions are monotone, so the iteration converges to the least fixpoint. During the final backward scan the live set equals the true liveness after each statement, so a store whose variable is absent cannot be read before being overwritten and is safely removed; removing it does not change liveness because it defined no live value.",
        complexityRationale:
            "Each round scans every statement of every block, and at most O(B * V) set elements can change before the fixpoint, so the worst case is O(B * S * V). The live-in and live-out sets for each block hold at most V variables, giving O(B * V) space.",
        uses: [
            "Reducing memory traffic in optimized code",
            "Cleaning up redundant initialization before register allocation",
            "Eliminating overwritten writes in generated code",
        ],
        references: [
            "A. Aho, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 10",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 14",
        ],
        workedExample:
            "In the default program x is read in B1 and B3, so the store x = 1 in B0 is live. The stores x = 2 and x = 6 in B1, x = 3 in B2, and z = 5 in B3 have no read before the next definition or exit and are deleted. The store x = 4 stays because B3 reads x immediately after it.",
    },
    id: "dead-store-elimination",
    name: "Dead Store Elimination",
    category: "compilers",
    complexity: { time: "O(B*S*V)", space: "O(B*V)" },
    defaultInput: { blocks: DEFAULT_BLOCKS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize live-in and live-out sets to empty",
        "repeat: live-out of a block is the union of live-in of its successors",
        "scan a block backward: a use adds the variable to the live set",
        "a definition removes the variable unless it is used first",
        "live-in is the set at the top of the block",
        "repeat until no live set changes",
        "for each store, if its variable is not live afterward, delete it",
        "deleting a store may make an earlier store dead, so recheck",
        "done: report the dead stores",
    ],
};

export default module;

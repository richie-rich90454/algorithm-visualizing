/**
 * global-value-numbering.ts - Global Value Numbering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Value numbering gives every distinct expression a number, so two
 * computations that always produce the same value share one. This global
 * variant walks the dominator tree and hashes each expression with the value
 * numbers of its operands. A hit in the hash table means the expression is
 * redundant on this path and can be replaced by the earlier leader. Entries
 * added in a block are undone when the walk leaves it, so siblings never see
 * each other's numbers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E*V) for the simple dominator solve, O(I) for numbering
 *   Space: O(V + I) for dominator sets, the table, and the undo logs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per instruction, colored when it is redundant.
 *   - meta carries the current value number of each variable and the
 *     replacements discovered so far.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Instr {
    def: string;
    op: string;
    args: string[];
}

interface Block {
    succ: number[];
    instrs: Instr[];
}

const COMMUTATIVE = new Set(["+", "*", "==", "!=", "min", "max"]);

const DEFAULT_BLOCKS: Block[] = [
    {
        succ: [1, 2],
        instrs: [
            { def: "a", op: "+", args: ["x", "y"] },
            { def: "b", op: "+", args: ["x", "y"] },
        ],
    },
    { succ: [2], instrs: [{ def: "c", op: "+", args: ["a", "b"] }] },
    { succ: [], instrs: [{ def: "d", op: "+", args: ["y", "x"] }] },
];

function normalize(input: unknown): Block[] {
    const task = (input as { blocks?: unknown } | null) ?? {};
    if (!Array.isArray(task.blocks) || task.blocks.length === 0) {
        return DEFAULT_BLOCKS.map((b) => ({
            succ: [...b.succ],
            instrs: b.instrs.map((i) => ({ ...i, args: [...i.args] })),
        }));
    }
    const raw = task.blocks as Array<{ succ?: unknown; instrs?: unknown }>;
    const n = raw.length;
    return raw.map((block) => ({
        succ: Array.isArray(block.succ)
            ? [
                  ...new Set(
                      (block.succ as unknown[])
                          .map(Number)
                          .filter((s) => Number.isInteger(s) && s >= 0 && s < n),
                  ),
              ]
            : [],
        instrs: Array.isArray(block.instrs)
            ? (block.instrs as Array<{ def?: unknown; op?: unknown; args?: unknown }>)
                  .filter((i) => typeof i.def === "string" && typeof i.op === "string")
                  .map((i) => ({
                      def: i.def as string,
                      op: i.op as string,
                      args: Array.isArray(i.args) ? (i.args as unknown[]).map(String) : [],
                  }))
            : [],
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const blocks = normalize(input);
    const n = blocks.length;
    const preds: number[][] = blocks.map(() => []);
    blocks.forEach((block, b) => block.succ.forEach((s) => preds[s]?.push(b)));

    const maxInstrs = Math.max(1, ...blocks.map((b) => b.instrs.length));
    const varVN = new Map<string, string>();
    const table = new Map<string, string>();
    const replacement = new Map<string, string>();
    const replaced: Array<[string, string]> = [];
    const text = new Map<string, string>();
    blocks.forEach((block, b) =>
        block.instrs.forEach((ins, i) =>
            text.set(`${b}:${i}`, `${ins.def} = ${ins.op}(${ins.args.join(", ")})`),
        ),
    );
    let active = "";
    let step = 0;

    const vnOf = (v: string): string => varVN.get(v) ?? v;
    const snapshot = (): string[] =>
        [...varVN.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([v, vn]) => `${v}=${vn}`);

    const frame = (
        description: string,
        line: number,
        current: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        blocks.forEach((block, b) =>
            block.instrs.forEach((ins, i) => {
                const key = `${b}:${i}`;
                const state: EntityState =
                    key === current ? "comparing" : replacement.has(ins.def) ? "sorted" : "idle";
                entities.push({
                    id: `ins-${b}-${i}`,
                    type: "cell" as const,
                    label: text.get(key) ?? "",
                    value: vnOf(ins.def),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: b, col: i, vn: vnOf(ins.def) },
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
                cols: maxInstrs,
                valueNumbers: snapshot(),
                replacements: replaced.map(([def, leader]) => `${def}->${leader}`),
                ...extra,
            },
        };
    };

    yield frame("Every variable starts with itself as its value number.", 0, active);

    const dom: Array<Set<number>> = blocks.map((_, b) =>
        b === 0 ? new Set([0]) : new Set(blocks.map((_, i) => i)),
    );
    let changed = true;
    while (changed) {
        changed = false;
        for (let b = 1; b < n; b += 1) {
            const ps = preds[b] ?? [];
            let next: Set<number>;
            if (ps.length === 0) {
                next = new Set([b]);
            } else {
                next = new Set(dom[ps[0] as number] ?? []);
                for (const p of ps.slice(1)) {
                    const other = dom[p] ?? new Set<number>();
                    next = new Set([...next].filter((x) => other.has(x)));
                }
            }
            next.add(b);
            const cur = dom[b] as Set<number>;
            if (next.size !== cur.size || [...next].some((x) => !cur.has(x))) {
                dom[b] = next;
                changed = true;
            }
        }
    }
    const idom: Array<number | null> = blocks.map((_, b) => {
        if (b === 0) return null;
        const strict = [...(dom[b] ?? new Set<number>())].filter((x) => x !== b);
        let best: number | null = null;
        for (const candidate of strict) {
            if (best === null || (dom[candidate]?.size ?? 0) > (dom[best]?.size ?? 0))
                best = candidate;
        }
        return best;
    });
    const children: number[][] = blocks.map(() => []);
    idom.forEach((parent, b) => {
        if (parent !== null) children[parent]?.push(b);
    });

    yield frame(
        "The dominator tree fixes the inheritance order of the value-number table.",
        1,
        active,
        {
            idom: idom.map((p) => (p === null ? "none" : p)),
        },
    );

    function* visit(b: number): Generator<VisualFrame, void, unknown> {
        const undoVar: Array<[string, string | undefined]> = [];
        const undoTable: Array<[string, string | undefined]> = [];
        const undoReplacement: Array<[string, string | undefined]> = [];
        const undoText: Array<[string, string]> = [];
        yield frame(`Enter B${b}; its table is inherited from the immediate dominator.`, 2, active);
        const instrs = blocks[b]?.instrs ?? [];
        for (let i = 0; i < instrs.length; i += 1) {
            const ins = instrs[i] as Instr;
            active = `${b}:${i}`;
            const commutative = COMMUTATIVE.has(ins.op);
            if (commutative) {
                yield frame(`Normalize the commutative operands of ${ins.def}.`, 3, active);
            }
            const vns = ins.args.map(vnOf);
            if (commutative) vns.sort();
            const key = `${ins.op}(${vns.join(",")})`;
            yield frame(`Hash ${ins.op} with operand numbers ${vns.join(", ")}.`, 4, active, {
                key,
            });
            const leader = table.get(key);
            if (leader !== undefined) {
                undoVar.push([ins.def, varVN.get(ins.def)]);
                varVN.set(ins.def, leader);
                undoReplacement.push([ins.def, replacement.get(ins.def)]);
                replacement.set(ins.def, leader);
                replaced.push([ins.def, leader]);
                undoText.push([`${b}:${i}`, text.get(`${b}:${i}`) as string]);
                text.set(`${b}:${i}`, `${ins.def} = ${leader}`);
                yield frame(
                    `${ins.def} repeats ${key}, already computed as ${leader}; replace it.`,
                    5,
                    active,
                );
            } else {
                undoTable.push([key, table.get(key)]);
                table.set(key, ins.def);
                undoVar.push([ins.def, varVN.get(ins.def)]);
                varVN.set(ins.def, ins.def);
                undoText.push([`${b}:${i}`, text.get(`${b}:${i}`) as string]);
                text.set(`${b}:${i}`, `${ins.def} = vn${ins.def}`);
                yield frame(`${key} is new; give it ${ins.def} as its leader.`, 6, active);
            }
        }
        for (const child of children[b] ?? []) {
            yield* visit(child);
        }
        for (const [key, old] of [...undoTable].reverse()) {
            if (old === undefined) table.delete(key);
            else table.set(key, old);
        }
        for (const [name, old] of [...undoVar].reverse()) {
            if (old === undefined) varVN.delete(name);
            else varVN.set(name, old);
        }
        for (const [name, old] of [...undoReplacement].reverse()) {
            if (old === undefined) replacement.delete(name);
            else replacement.set(name, old);
        }
        for (const [key, old] of [...undoText].reverse()) text.set(key, old);
        yield frame(`Leave B${b} and undo the entries it inserted.`, 7, active);
    }

    yield* visit(0);

    yield frame("Done: every redundant expression now names its dominating leader.", 8, "", {
        redundant: [...replacement.keys()].sort(),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If two expressions compute the same function of the same values, the second can reuse the first result. Value numbering captures this by assigning one number to each equivalence class of expressions. Doing it globally means the numbering must respect control flow: an expression is only reusable where its leader is guaranteed to have executed, which is exactly the dominance relation.",
        invariants: [
            "Two expressions share a value number only if their operators and operand numbers match.",
            "Commutative operands are compared in a canonical order.",
            "A replacement is visible only in blocks dominated by its leader.",
            "The table on entry to a block equals the table at the end of its immediate dominator.",
        ],
        correctness:
            "Structural induction on the dominator tree: the table at a block is the union of the tables on its dominator path, and every entry was created by an expression that dominates the block. A hash hit therefore names an earlier expression with identical operator and operand numbers, and by induction those operands hold equal values, so the expressions are equal. Undoing a block's entries restores the parent table exactly, so siblings cannot observe each other's numbers.",
        complexityRationale:
            "Each instruction is hashed once per visit and each table entry is inserted and undone once, so numbering is O(I) with O(I) space for the table and undo logs. The simple iterative dominator solve adds O(E*V) time and O(V^2) worst-case space for the sets.",
        uses: [
            "Common subexpression elimination in optimizing compilers",
            "Redundancy elimination before instruction scheduling",
            "Detecting equivalent expressions across basic blocks",
        ],
        references: [
            'G. Kildall, "A Unified Approach to Global Program Optimization", POPL 1973',
            'B. Alpern, M. Wegman, F. Zadeck, "Detecting Equality of Variables in Programs", POPL 1988',
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 13",
        ],
        workedExample:
            "In a diamond where B0 computes a = x + y and b = x + y, b hashes to the same key as a and is replaced. B1 computes c = a + b, which hashes as a + a. B2 computes d = y + x; because B0 dominates B2 and the operands were normalized, d also hits a's entry and is replaced by a.",
    },
    id: "global-value-numbering",
    name: "Global Value Numbering",
    category: "compilers",
    complexity: { time: "O(E*V + I)", space: "O(V + I)" },
    defaultInput: { blocks: DEFAULT_BLOCKS },
    visualType: "grid",
    run,
    pseudocode: [
        "assign every variable an initial value number",
        "build the dominator tree of the control-flow graph",
        "walk the dominator tree from the entry block",
        "normalize commutative operands into a canonical order",
        "hash the operator and operand value numbers",
        "if the hash already has a leader, mark this expression redundant",
        "otherwise assign a fresh value number and record it",
        "recurse into dominated blocks, then undo this block's entries",
        "done: replace every redundant expression with its leader",
    ],
};

export default module;

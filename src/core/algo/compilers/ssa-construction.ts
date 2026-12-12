/**
 * ssa-construction.ts - Static Single Assignment Construction (Cytron et al.)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Static single assignment (SSA) form rewrites every variable so each name is
 * assigned exactly once. Defines that reach a join from different paths are
 * merged by phi functions. Cytron's algorithm computes dominators, derives the
 * dominance frontier, places phi nodes at the iterated frontier of each
 * definition, and then renames every definition and use along the dominator
 * tree while keeping a version stack per variable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E * V) for the simple iterative dominators plus renaming
 *   Space: O(V + D) for dominator sets, phi nodes, and version stacks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per basic block shows its evolving SSA listing.
 *   - The block being renamed is highlighted.
 *   - meta carries dominator sets, the frontier, phis, and every renamed edge.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Stmt {
    def: string;
    use: string | null;
}

interface Block {
    succ: number[];
    stmts: Stmt[];
}

const DEFAULT_BLOCKS: Block[] = [
    { succ: [1, 2], stmts: [{ def: "x", use: null }, { def: "y", use: null }] },
    { succ: [3], stmts: [{ def: "y", use: "x" }] },
    { succ: [3], stmts: [{ def: "x", use: null }] },
    { succ: [], stmts: [{ def: "z", use: "x" }, { def: "z", use: "y" }] },
];

function normalize(input: unknown): Block[] {
    const task = (input as { blocks?: unknown } | null) ?? {};
    if (!Array.isArray(task.blocks) || task.blocks.length === 0) {
        return DEFAULT_BLOCKS.map((b) => ({ succ: [...b.succ], stmts: b.stmts.map((s) => ({ ...s })) }));
    }
    const raw = task.blocks as Array<{ succ?: unknown; stmts?: unknown }>;
    const n = raw.length;
    return raw.map((block) => {
        const succ = Array.isArray(block.succ)
            ? (block.succ as unknown[]).map(Number).filter((s) => Number.isInteger(s) && s >= 0 && s < n)
            : [];
        const stmts = Array.isArray(block.stmts)
            ? (block.stmts as Array<{ def?: unknown; use?: unknown }>)
                  .filter((s) => typeof s.def === "string" && s.def.length > 0)
                  .map((s) => ({ def: s.def as string, use: typeof s.use === "string" ? s.use : null }))
            : [];
        return { succ: [...new Set(succ)], stmts };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const blocks = normalize(input);
    const n = blocks.length;
    const preds: number[][] = blocks.map(() => []);
    blocks.forEach((block, b) => block.succ.forEach((s) => preds[s]?.push(b)));

    const phiLines: string[][] = blocks.map(() => []);
    const stmtLines: string[][] = blocks.map(() => []);
    const render = (b: number): string => [...(phiLines[b] ?? []), ...(stmtLines[b] ?? [])].join("; ");
    let step = 0;

    const frame = (
        description: string,
        line: number,
        active: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = blocks.map((_, b) => {
            const state: EntityState = b === active ? "comparing" : "idle";
            const text = render(b);
            return {
                id: `block-${b}`,
                type: "cell" as const,
                label: `B${b}`,
                value: text,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b, col: 0, text },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { rows: n, cols: 1, ...extra },
        };
    };

    const initialText = blocks.map((b) => b.stmts.map((s) => `${s.def} = ${s.use ?? "const"}`).join("; ") || "entry");
    initialText.forEach((text, b) => {
        stmtLines[b] = [text];
    });

    yield frame("Build the control-flow graph and start every dominator set.", 0, 0, {
        dominators: Array.from({ length: n }, () => ""),
    });

    const dom: Array<Set<number>> = blocks.map((_, b) => (b === 0 ? new Set([0]) : new Set(blocks.map((_, i) => i))));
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
        if (b === 0) {
            return null;
        }
        const strict = [...(dom[b] ?? new Set<number>())].filter((x) => x !== b);
        let best: number | null = null;
        for (const candidate of strict) {
            if (best === null || (dom[candidate]?.size ?? 0) > (dom[best]?.size ?? 0)) {
                best = candidate;
            }
        }
        return best;
    });
    const children: number[][] = blocks.map(() => []);
    idom.forEach((parent, b) => {
        if (parent !== null) {
            children[parent]?.push(b);
        }
    });

    yield frame("Dominators reach their fixed point by intersecting predecessor sets.", 1, 0, {
        dominators: dom.map((set) => `{${[...set].sort((a, b) => a - b).join(",")}}`),
        idom: idom.map((p) => (p === null ? "none" : p)),
    });

    const df: Array<Set<number>> = blocks.map(() => new Set<number>());
    for (let b = 1; b < n; b += 1) {
        const ps = preds[b] ?? [];
        if (ps.length < 2) {
            continue;
        }
        for (const p of ps) {
            let runner: number | null = p;
            const stop = idom[b];
            while (runner !== null && runner !== stop) {
                df[runner]?.add(b);
                runner = idom[runner];
            }
        }
    }

    yield frame("Compute the dominance frontier of every block.", 2, 0, {
        frontier: df.map((set) => `{${[...set].sort((a, b) => a - b).join(",")}}`),
    });

    const variables = [...new Set(blocks.flatMap((b) => b.stmts.flatMap((s) => [s.def, ...(s.use ? [s.use] : [])])))].sort();
    const defBlocks = new Map<string, Set<number>>();
    for (const v of variables) {
        defBlocks.set(v, new Set());
    }
    blocks.forEach((block, b) => block.stmts.forEach((s) => defBlocks.get(s.def)?.add(b)));

    const phi = new Map<number, string[]>();
    for (const v of variables) {
        const work = [...(defBlocks.get(v) ?? new Set<number>())].sort((a, b) => a - b);
        const queued = new Set(work);
        const placed = new Set<number>();
        while (work.length > 0) {
            const b = work.shift() as number;
            for (const d of [...(df[b] ?? new Set<number>())].sort((x, y) => x - y)) {
                if (placed.has(d)) {
                    continue;
                }
                placed.add(d);
                const list = phi.get(d) ?? [];
                list.push(v);
                phi.set(d, list);
                phiLines[d] = [...(phiLines[d] ?? []), `${v} = phi`];
                if (!queued.has(d)) {
                    queued.add(d);
                    work.push(d);
                }
                yield frame(`Place phi for ${v} in B${d}, reached through the iterated frontier.`, 3, d, {
                    phi: [...phi.entries()].flatMap(([block, vars]) => vars.map((vv) => `B${block}:${vv}`)),
                });
            }
        }
    }

    const counter = new Map<string, number>();
    const stack = new Map<string, string[]>();
    for (const v of variables) {
        counter.set(v, 0);
        stack.set(v, []);
    }
    const origins = new Map<string, string>();
    const phiDefs: string[] = [];
    const stmtDefs: string[] = [];
    const uses: string[] = [];
    const phiOperands: string[] = [];

    const newVersion = (v: string): string => {
        const next = counter.get(v) ?? 0;
        counter.set(v, next + 1);
        return `${v}${next}`;
    };

    function* rename(b: number): Generator<VisualFrame, void, unknown> {
        const pushed: Array<[string, string]> = [];
        phiLines[b] = [];
        stmtLines[b] = [];
        yield frame(`Enter B${b} on the dominator-tree walk with its version stacks.`, 4, b, {
            stackTop: variables.map((v) => `${v}:${stack.get(v)?.slice(-1)[0] ?? "-"}`).join(" "),
        });
        for (const v of phi.get(b) ?? []) {
            const version = newVersion(v);
            origins.set(version, `phi:${b}:${v}`);
            phiDefs.push(`${b}:${v}:${version}`);
            stack.get(v)?.push(version);
            pushed.push([v, version]);
            phiLines[b] = [...(phiLines[b] ?? []), `${version} = phi`];
            yield frame(`Rename phi ${v} in B${b} to ${version}.`, 5, b, { version });
        }
        const stmts = blocks[b]?.stmts ?? [];
        for (let index = 0; index < stmts.length; index += 1) {
            const s = stmts[index] as Stmt;
            let useVersion: string | null = null;
            if (s.use !== null) {
                useVersion = stack.get(s.use)?.slice(-1)[0] ?? `${s.use}0`;
                uses.push(`${b}:${index}:${s.use}:${useVersion}`);
                yield frame(`Rename use of ${s.use} in B${b} to ${useVersion}.`, 6, b, { version: useVersion });
            }
            const version = newVersion(s.def);
            origins.set(version, `stmt:${b}:${index}`);
            stmtDefs.push(`${b}:${index}:${version}`);
            stack.get(s.def)?.push(version);
            pushed.push([s.def, version]);
            stmtLines[b] = [...(stmtLines[b] ?? []), `${version} = ${useVersion ?? "const"}`];
            yield frame(`Rename definition ${s.def} in B${b} to ${version}.`, 7, b, { version });
        }
        for (const succ of blocks[b]?.succ ?? []) {
            for (const v of phi.get(succ) ?? []) {
                const version = stack.get(v)?.slice(-1)[0] ?? `${v}0`;
                phiOperands.push(`${succ}:${v}:${b}:${version}`);
                yield frame(`Fill the ${v} operand of B${succ}'s phi from B${b} with ${version}.`, 8, b, {
                    operand: `${v}<-${version}`,
                });
            }
        }
        for (const child of children[b] ?? []) {
            yield* rename(child);
        }
        for (const [v] of [...pushed].reverse()) {
            stack.get(v)?.pop();
        }
        if (pushed.length > 0) {
            yield frame(`Leave B${b} and pop the ${pushed.length} version(s) it pushed.`, 9, b, {
                stackTop: variables.map((v) => `${v}:${stack.get(v)?.slice(-1)[0] ?? "-"}`).join(" "),
            });
        }
    }

    yield* rename(0);

    yield frame("Done: every version has one definition and every use names a reaching version.", 10, -1, {
        phiDefs,
        stmtDefs,
        uses,
        phiOperands,
        origins: [...origins.entries()].map(([version, origin]) => `${version}:${origin}`),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A variable written on two branches is ambiguous at the merge: which value is live? SSA removes the ambiguity by giving every write a fresh name and inserting a phi at the merge that selects the name from the branch that was taken. Once each name has one definition, optimizations become simple graph questions.",
        invariants: [
            "Every version name is defined exactly once, by a statement or a phi.",
            "A use is dominated by the definition it names.",
            "A phi in block B has one operand for each predecessor of B.",
            "The iterated dominance frontier places every phi that a merge needs.",
        ],
        correctness:
            "Dominators are the least fixed point of {b} union the intersection of the predecessors' sets, which is exactly the set of nodes on every path from entry. A definition in block b reaches a join only through blocks in b's dominance frontier, and the iterated frontier closes that relation, so every merge that can see two versions gets a phi. Renaming walks the dominator tree, so the top of each version stack at a use is the single reaching definition, and phi operands are filled from each predecessor's stack top at the edge.",
        complexityRationale:
            "The iterative dominator solve intersects sets of size O(V) for each node over O(V) rounds, giving O(E*V) in the simple version shown. Phi placement and renaming each visit every block, definition, and edge once, so the total is dominated by the dominator solve, with O(V + D) space for sets, phis, and version stacks.",
        uses: [
            "Enabling sparse dataflow optimizations in modern compilers",
            "Global value numbering and constant propagation",
            "Register allocation and instruction scheduling on def-use chains",
        ],
        references: [
            "R. Cytron, J. Ferrante, B. Rosen, M. Wegman, K. Zadeck, \"Efficiently Computing Static Single Assignment Form and the Control Dependence Graph\", ACM TOPLAS 1991",
            "M. Braun et al., \"Simple and Efficient Construction of Static Single Assignment Form\", CC 2013",
        ],
        workedExample:
            "In a diamond where B0 sets x and y, B1 resets y from x, B2 resets x, and B3 uses x and y, the frontier of B0, B1, and B2 is B3, so B3 receives x3 = phi(x0, x2) and y2 = phi(y1, y0). Renaming then rewrites z = x to z1 = x3 and z = y to z2 = y2.",
    },
    id: "ssa-construction",
    name: "SSA Construction (Cytron)",
    category: "compilers",
    complexity: { time: "O(E*V)", space: "O(V + D)" },
    defaultInput: { blocks: DEFAULT_BLOCKS },
    visualType: "grid",
    run,
    pseudocode: [
        "build the control-flow graph and initialize dominator sets",
        "iterate dominators until no set changes",
        "compute the dominance frontier of every block",
        "place a phi at each iterated frontier of a definition",
        "walk the dominator tree in preorder with a version stack",
        "rename each phi definition to a fresh version",
        "rename each use to the top version on its stack",
        "rename each definition and push its new version",
        "fill phi operands of successors from the current versions",
        "pop the versions pushed in this block",
        "done: every variable has a single definition per version",
    ],
};

export default module;

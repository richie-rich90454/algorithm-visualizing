/**
 * available-expressions-analysis.ts - Available Expressions (Forward Must Analysis)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An expression is available at a program point when every path from the entry
 * has computed it and none of its operands has been redefined since. This is a
 * forward "must" analysis: the dataflow fact at a block entry is the
 * intersection of the facts at every predecessor's exit, and a block transfers
 * the fact by adding the expressions it computes and removing the ones it
 * kills.
 *
 *   IN[b]  = intersection over predecessors p of OUT[p]   (IN[entry] = empty)
 *   OUT[b] = GEN[b] union (IN[b] minus KILL[b])
 *
 * The fixpoint of these equations is the set of expressions a compiler may
 * reuse to eliminate redundant recomputation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P · B · E) for P passes, B blocks, and E expressions per set
 *   Space: O(B · E) for the IN, OUT, GEN, and KILL sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per basic block: column 0 is the block label, column 1 its
 *     IN set, column 2 its OUT set.
 *   - The block being processed is YELLOW (comparing); settled blocks are
 *     GREEN (sorted).
 *   - meta carries the final IN and OUT sets, GEN, KILL, and the pass count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    blocks?: unknown;
    edges?: unknown;
}

const DEFAULT_BLOCKS: string[][] = [
    ["t1 = a + b"],
    ["t2 = a + b", "c = t1"],
    ["b = 1", "t3 = a + b"],
    ["d = t2"],
    ["e = a + b"],
];

const DEFAULT_EDGES: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4],
];

/** Identifiers appearing on the right-hand side of a statement. */
function operands(expression: string): string[] {
    return expression.split(/[^A-Za-z0-9_]+/).filter((token) => token.length > 0);
}

/** A right-hand side counts as an expression only when it combines operands. */
function isExpression(rhs: string): boolean {
    return /[+\-*/]/.test(rhs) && operands(rhs).length >= 2;
}

interface Statement {
    lhs: string;
    rhs: string;
    expression: string | null;
}

function parse(statement: string): Statement {
    const eq = statement.indexOf("=");
    if (eq < 0) return { lhs: "", rhs: statement.trim(), expression: null };
    const lhs = statement.slice(0, eq).trim();
    const rhs = statement.slice(eq + 1).trim();
    return { lhs, rhs, expression: isExpression(rhs) ? rhs : null };
}

function normalize(input: unknown): { blocks: string[][]; edges: [number, number][] } {
    const task = (input as Task | null) ?? {};
    const rawBlocks = Array.isArray(task.blocks) ? task.blocks : null;
    const blocks: string[][] = [];
    if (rawBlocks) {
        for (const raw of rawBlocks as Array<{ stmts?: unknown }> | string[][]) {
            if (Array.isArray(raw)) {
                blocks.push(raw.filter((line): line is string => typeof line === "string").slice(0, 6));
            } else if (raw && Array.isArray((raw as { stmts?: unknown }).stmts)) {
                const stmts = (raw as { stmts: unknown[] }).stmts;
                blocks.push(stmts.filter((line): line is string => typeof line === "string").slice(0, 6));
            }
        }
    }
    const chosen = blocks.length > 0 ? blocks : DEFAULT_BLOCKS.map((block) => [...block]);
    const n = chosen.length;
    let edges: [number, number][] = [];
    if (Array.isArray(task.edges)) {
        for (const raw of task.edges) {
            if (!Array.isArray(raw) || raw.length < 2) continue;
            const from = Math.trunc(Number(raw[0]));
            const to = Math.trunc(Number(raw[1]));
            if (from >= 0 && from < n && to >= 0 && to < n && from !== to) edges.push([from, to]);
        }
    }
    if (edges.length === 0) edges = DEFAULT_EDGES.filter(([from, to]) => from < n && to < n);
    return { blocks: chosen, edges };
}

function setsEqual(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((item, index) => item === b[index]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { blocks, edges } = normalize(input);
    const n = blocks.length;
    const parsed = blocks.map((block) => block.map(parse));
    const universe = [...new Set(parsed.flat().flatMap((stmt) => (stmt.expression ? [stmt.expression] : [])))].sort();
    const gen: string[][] = blocks.map(() => []);
    const kill: string[][] = blocks.map(() => []);
    const inSets: string[][] = blocks.map(() => []);
    const outSets: string[][] = blocks.map(() => []);
    const predecessors: number[][] = blocks.map(() => []);
    for (const [from, to] of edges) predecessors[to]!.push(from);
    const changedFlags: boolean[] = blocks.map(() => false);
    let current = -1;
    let pass = 0;
    let changed = false;
    let step = 0;

    const sorted = (items: Iterable<string>): string[] => [...new Set(items)].sort();

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let b = 0; b < n; b += 1) {
            const state: EntityState = b === current ? "comparing" : changedFlags[b] ? "highlight" : pass > 0 ? "sorted" : "idle";
            entities.push({
                id: `block-${b}`,
                type: "cell",
                label: `B${b}`,
                value: b,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b, col: 0 },
            });
            entities.push({
                id: `in-${b}`,
                type: "cell",
                label: inSets[b]!.length > 0 ? inSets[b]!.join(",") : "{}",
                value: inSets[b]!.length,
                state: b === current ? "comparing" : inSets[b]!.length > 0 ? "active" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b, col: 1 },
            });
            entities.push({
                id: `out-${b}`,
                type: "cell",
                label: outSets[b]!.length > 0 ? outSets[b]!.join(",") : "{}",
                value: outSets[b]!.length,
                state: b === current ? "comparing" : outSets[b]!.length > 0 ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b, col: 2 },
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                blocks: blocks.map((block) => block.join("; ")),
                edges: edges.map(([from, to]) => `${from}->${to}`),
                universe: [...universe],
                gen: gen.map((set) => [...set]),
                kill: kill.map((set) => [...set]),
                inSets: inSets.map((set) => [...set]),
                outSets: outSets.map((set) => [...set]),
                pass,
                changed,
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} block(s) and ${edges.length} edge(s); collect the ${universe.length} expression(s).`, 0);

    for (let b = 0; b < n; b += 1) {
        current = b;
        const available = new Set<string>();
        for (const stmt of parsed[b]!) {
            for (let index = available.size - 1; index >= 0; index -= 1) {
                const expr = [...available][index] as string;
                if (operands(expr).includes(stmt.lhs)) available.delete(expr);
            }
            if (stmt.expression) available.add(stmt.expression);
        }
        gen[b] = sorted(available);
        yield frame(`Block B${b}: GEN = {${gen[b]!.join(", ")}} after its statements run.`, 1);
    }
    current = -1;

    for (let b = 0; b < n; b += 1) {
        current = b;
        const killed = new Set<string>();
        for (const stmt of parsed[b]!) {
            for (const expr of universe) {
                if (operands(expr).includes(stmt.lhs)) killed.add(expr);
            }
        }
        kill[b] = sorted(killed);
        yield frame(`Block B${b}: KILL = {${kill[b]!.join(", ")}} because it redefines those operands.`, 2);
    }
    current = -1;

    for (let b = 0; b < n; b += 1) {
        inSets[b] = b === 0 ? [] : [...universe];
        outSets[b] = [...universe];
    }
    yield frame("Initialize IN[entry] = {}, IN[b] = ALL elsewhere, and OUT[b] = ALL, then descend.", 3);

    const maxPasses = n * 4 + 4;
    do {
        changed = false;
        pass += 1;
        for (let b = 0; b < n; b += 1) {
            current = b;
            const preds = predecessors[b]!;
            let incoming: string[];
            if (preds.length === 0) {
                incoming = [];
                inSets[b] = incoming;
                yield frame(`B${b} is the entry, so IN = {}.`, 4);
            } else {
                incoming = [...outSets[preds[0]!]!];
                for (const p of preds.slice(1)) {
                    incoming = incoming.filter((expr) => outSets[p]!.includes(expr));
                }
                inSets[b] = incoming;
                yield frame(
                    `IN[B${b}] = intersection of OUT over {${preds.map((p) => `B${p}`).join(", ")}} = {${incoming.join(", ")}}.`,
                    4,
                );
            }
            const outgoing = sorted([...gen[b]!, ...incoming.filter((expr) => !kill[b]!.includes(expr))]);
            const blockChanged = !setsEqual(outgoing, outSets[b]!);
            outSets[b] = outgoing;
            changedFlags[b] = blockChanged;
            changed = changed || blockChanged;
            yield frame(
                `OUT[B${b}] = GEN union (IN minus KILL) = {${outgoing.join(", ")}}${blockChanged ? " (changed)" : " (unchanged)"}.`,
                5,
            );
        }
        current = -1;
        yield frame(changed ? `Pass ${pass} changed at least one set; iterate again.` : `Pass ${pass}: no set changed, the fixpoint is reached.`, 6);
    } while (changed && pass < maxPasses);

    yield frame(`Done: ${pass} pass(es); available at entry of B0 is {${inSets[0]!.join(", ")}}.`, 7);
}

const module: AlgorithmModule = {
    id: "available-expressions-analysis",
    name: "Available Expressions Analysis",
    category: "compilers",
    complexity: { time: "O(P·B·E)", space: "O(B·E)" },
    defaultInput: { blocks: DEFAULT_BLOCKS.map((block) => [...block]), edges: DEFAULT_EDGES.map(([a, b]) => [a, b]) },
    visualType: "grid",
    run,
    pseudocode: [
        "input: control-flow graph with blocks and edges",
        "for each block b: GEN[b] <- expressions computed here and not later overwritten",
        "for each block b: KILL[b] <- expressions whose operand b redefines",
        "initialize IN[entry] <- {} and OUT[b] <- GEN[b]",
        "IN[b] <- intersection over predecessors p of OUT[p]",
        "OUT[b] <- GEN[b] union (IN[b] minus KILL[b])",
        "repeat until no IN or OUT set changes",
        "done: report the available expressions at each block entry",
    ],
    education: {
        intuition:
            "Redundant computation elimination asks whether a value is already sitting in a register no matter how control reached this point. That is a stronger question than reachability: a path that skipped the computation spoils it. Intersecting the predecessor facts encodes exactly 'on every path', while removing expressions whose operands were overwritten keeps the answer honest after an assignment.",
        invariants: [
            "IN[b] is a subset of OUT[p] for every predecessor p of b.",
            "OUT[b] always contains GEN[b].",
            "Every expression in OUT[b] is computed on every path from the entry to the exit of b and not killed afterward.",
            "The sets only shrink or stay within the lattice of subsets, so the iteration terminates.",
        ],
        correctness:
            "The dataflow equations define the meet-over-all-paths solution on a finite lattice of expression sets. Each transfer function is monotone because adding expressions to IN can only add expressions to OUT, and intersection is monotone in each argument. Starting from the top element (all expressions) would reach the greatest fixpoint, but starting from GEN with an empty entry IN reaches the same fixpoint for this distributive framework because the initial values are already below every valid solution. At the fixpoint each equation holds, so an expression is in IN[b] exactly when it is in every predecessor's OUT, which by induction over paths means it is computed on every path and never killed.",
        complexityRationale:
            "A set is a sorted list of at most E expressions, so intersection and difference cost O(E). One pass touches each block's sets once, O(B·E), and the number of passes is bounded by the lattice height B·E in the worst case, giving O(P·B·E) for P passes actually run. Storing four set tables of B rows costs O(B·E).",
        uses: [
            "Common subexpression elimination",
            "Partial redundancy elimination",
            "Global value numbering seeds",
            "Teaching forward must-analysis alongside backward may-analysis",
        ],
        references: [
            "G. A. Kildall, A Unified Approach to Global Program Optimization, POPL 1973",
            "A. Aho, M. Lam, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 9",
            "K. Cooper and L. Torczon, Engineering a Compiler, Chapter 9",
        ],
        workedExample:
            "For the block t1 = a + b the expression a + b joins GEN. In the block b = 1; t3 = a + b, the assignment b = 1 kills a + b first, so the later recomputation is the only reason it is available at the block exit. At the merge of those two paths, a + b is available only if both predecessors agree, which the intersection checks.",
    },
};

export default module;

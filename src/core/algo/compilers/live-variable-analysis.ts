/**
 * live-variable-analysis.ts - Live Variable Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A variable is live at a program point when some path from that point reads
 * it before writing it. Liveness is a backward may-analysis over the control
 * flow graph: the live-out set of a block is the union of the live-in sets of
 * its successors, and the live-in set adds the block's uses while removing the
 * variables it defines:
 *
 *   liveOut[b] = union of liveIn[s] for s in succ(b)
 *   liveIn[b]  = use[b] union (liveOut[b] minus def[b])
 *
 * Starting from empty sets and iterating in reverse block order grows the sets
 * monotonically until a least fixed point is reached. The result drives dead
 * code elimination, register allocation interference, and SSA construction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * B * V) for B blocks, V variables, and a small bound
 *          on iterations
 *   Space: O(B * V) for the live-in and live-out sets plus the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are liveIn (row 0) and liveOut (row 1); columns are basic blocks.
 *   - The block being processed is YELLOW (comparing); its successors are PINK
 *     (highlight); blocks with a nonempty set are BLUE (visited).
 *   - meta carries both tables, the iteration number, and the change flag.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Block {
    name: string;
    def: string[];
    use: string[];
    succ: string[];
}

const DEFAULT_BLOCKS: Block[] = [
    { name: "B0", def: ["a"], use: ["b"], succ: ["B1"] },
    { name: "B1", def: ["b"], use: ["a"], succ: ["B2", "B3"] },
    { name: "B2", def: ["c"], use: ["b"], succ: ["B1"] },
    { name: "B3", def: [], use: ["c"], succ: [] },
];

function cleanNames(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const names: string[] = [];
    for (const entry of value) {
        if (typeof entry === "string" && entry.length > 0 && !names.includes(entry)) names.push(entry);
    }
    return names;
}

function normalize(input: unknown): Block[] {
    const task = (input as { blocks?: unknown } | null) ?? {};
    const raw = Array.isArray(task.blocks) ? task.blocks : [];
    const parsed: Block[] = [];
    for (const entry of raw) {
        if (!entry || typeof entry !== "object") continue;
        const block = entry as { name?: unknown; def?: unknown; use?: unknown; succ?: unknown };
        const name = typeof block.name === "string" && block.name.length > 0 ? block.name : `B${parsed.length}`;
        if (parsed.some((existing) => existing.name === name)) continue;
        parsed.push({
            name,
            def: cleanNames(block.def),
            use: cleanNames(block.use),
            succ: cleanNames(block.succ),
        });
        if (parsed.length >= 8) break;
    }
    if (parsed.length === 0) {
        return DEFAULT_BLOCKS.map((block) => ({
            name: block.name,
            def: [...block.def],
            use: [...block.use],
            succ: [...block.succ],
        }));
    }
    const names = new Set(parsed.map((block) => block.name));
    return parsed.map((block) => ({ ...block, succ: block.succ.filter((name) => names.has(name)) }));
}

const sorted = (set: Set<string>): string[] => [...set].sort();

const sameSet = (left: Set<string>, right: Set<string>): boolean =>
    left.size === right.size && [...left].every((value) => right.has(value));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const blocks = normalize(input);
    const index = new Map(blocks.map((block, at) => [block.name, at]));
    const liveIn = blocks.map(() => new Set<string>());
    const liveOut = blocks.map(() => new Set<string>());
    let step = 0;
    let active = -1;
    let activeSuccessors: string[] = [];
    let iteration = 0;
    let changedFlag = false;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 2; row += 1) {
            blocks.forEach((block, col) => {
                const set = row === 0 ? liveIn[col]! : liveOut[col]!;
                let state: EntityState = "unvisited";
                if (col === active) state = "comparing";
                else if (activeSuccessors.includes(block.name)) state = "highlight";
                else if (set.size > 0) state = "visited";
                entities.push({
                    id: `${row === 0 ? "in" : "out"}-${block.name}`,
                    type: "cell",
                    label: `${block.name}: {${sorted(set).join(",")}}`,
                    value: set.size,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, block: block.name, variables: sorted(set).join(",") },
                });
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
                rows: 2,
                cols: blocks.length,
                iteration,
                changed: changedFlag,
                activeBlock: active >= 0 ? blocks[active]!.name : "",
                liveIn: Object.fromEntries(blocks.map((block, at) => [block.name, sorted(liveIn[at]!)])),
                liveOut: Object.fromEntries(blocks.map((block, at) => [block.name, sorted(liveOut[at]!)])),
                ...extra,
            },
        };
    };

    yield frame(`${blocks.length} block(s) with ${new Set(blocks.flatMap((block) => [...block.def, ...block.use])).size} variable(s); liveness flows backward.`, 0);
    yield frame("Initialize liveIn and liveOut to the empty set for every block.", 1);

    let changed = true;
    while (changed && iteration < 50) {
        iteration += 1;
        changed = false;
        changedFlag = false;
        yield frame(`Iteration ${iteration}: repeat the sweep until no set grows.`, 2);
        for (let at = blocks.length - 1; at >= 0; at -= 1) {
            active = at;
            const block = blocks[at]!;
            activeSuccessors = [...block.succ];
            yield frame(`Process ${block.name} in reverse block order.`, 3);

            const out = new Set<string>();
            for (const successor of block.succ) {
                const target = liveIn[index.get(successor) ?? -1];
                if (target) for (const variable of target) out.add(variable);
            }
            const outChanged = !sameSet(out, liveOut[at]!);
            liveOut[at] = out;
            yield frame(
                `liveOut(${block.name}) = union of liveIn over {${block.succ.join(", ") || "no successors"}} = {${sorted(out).join(", ")}}.`,
                4,
                { changed: outChanged },
            );

            const inside = new Set<string>(block.use);
            for (const variable of out) {
                if (!block.def.includes(variable)) inside.add(variable);
            }
            const inChanged = !sameSet(inside, liveIn[at]!);
            liveIn[at] = inside;
            yield frame(
                `liveIn(${block.name}) = use {${[...block.use].sort().join(", ")}} ∪ (liveOut − def {${[...block.def].sort().join(", ")}}) = {${sorted(inside).join(", ")}}.`,
                5,
                { changed: inChanged },
            );

            changed = changed || outChanged || inChanged;
            changedFlag = changed;
            yield frame(`Did anything change? ${outChanged || inChanged ? "yes" : "no"}; keep sweeping: ${changed}.`, 6, {
                changed,
            });
        }
    }

    active = -1;
    activeSuccessors = [];
    yield frame(
        `Fixpoint after ${iteration} iteration(s): liveIn ${blocks.map((block, at) => `${block.name}={${sorted(liveIn[at]!).join(",")}}`).join(", ")}.`,
        7,
    );
    yield frame(`Done: every block has its least-fixpoint live-in and live-out sets.`, 8);
}

const module: AlgorithmModule = {
    id: "live-variable-analysis",
    name: "Live Variable Analysis",
    category: "compilers",
    complexity: { time: "O(iterations · B · V)", space: "O(B · V)" },
    defaultInput: { blocks: DEFAULT_BLOCKS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: a control-flow graph with def and use sets per block",
        "initialize liveIn and liveOut to empty for every block",
        "repeat until nothing changes",
        "for each block b in reverse order",
        "liveOut[b] <- union of liveIn[s] over successors s of b",
        "liveIn[b] <- use[b] union (liveOut[b] minus def[b])",
        "if either set grew, mark a change",
        "report liveIn and liveOut for every block",
        "done: the least fixpoint is reached",
    ],
    education: {
        intuition:
            "A value is worth keeping only if something later reads it. Liveness answers that question backward: start from what each block reads, add what its successors need, and drop what the block overwrites. Iterating to a fixpoint accounts for loops, where a variable needed at the end of the loop body is also needed at the top of the next iteration.",
        invariants: [
            "The sets only grow during the iteration, so the loop reaches a fixpoint in finitely many steps.",
            "liveIn[b] contains use[b] at every iteration.",
            "No variable in liveIn[b] is defined in b before it is used on a path to a use.",
            "At the fixpoint, liveOut[b] equals the union of liveIn over the successors of b.",
        ],
        correctness:
            "Liveness at a point is defined existentially: a variable is live when some path reaches a use before a definition. The transfer functions are monotone and the empty assignment is below every solution, so the iteration converges to the least fixpoint. At that fixpoint the equations hold exactly, which means the sets satisfy the definition for paths of every length, including paths that go around a loop: each round of the sweep extends the guaranteed path length by one block, and after B rounds no new path can appear. The test checks the fixpoint against a direct graph search for a use-before-definition path, an independent specification of the same predicate.",
        complexityRationale:
            "Each sweep visits B blocks and, per block, unions at most V variables over its successors, so one sweep is O(B * V) for a bounded out-degree. Sets can grow at most B * V times in total, so the iteration count is bounded by B * V in the worst case, and in practice it is proportional to the loop nesting depth. The two tables and the emitted frames each hold O(B * V) values.",
        uses: [
            "Register allocation, where live ranges build the interference graph",
            "Dead code and dead store elimination",
            "Constructing SSA form and placing phi nodes",
            "Garbage collector and ownership analyses that need last-use information",
        ],
        references: [
            "A. Aho, M. Lam, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 9",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 14",
            "K. Cooper and L. Torczon, Engineering a Compiler, Chapter 9",
            "F. Nielson, H. R. Nielson, C. Hankin, Principles of Program Analysis, 1999",
        ],
        workedExample:
            "For blocks B0: a = f(b), B1: b = g(a) branching to B2 and B3, B2: c = h(b) looping to B1, and B3: k = j(c), the fixpoint is liveIn(B0) = {b,c}, liveIn(B1) = {a,c}, liveIn(B2) = {a,b}, liveIn(B3) = {c}. The loop matters: c is used in B3, so it is live at the top of B1 and again in B2, which is exactly the cycle the iteration discovers.",
    },
};

export default module;

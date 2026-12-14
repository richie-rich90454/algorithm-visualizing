/**
 * if-conversion.ts - If-Conversion (Predication)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A diamond-shaped branch executes one of two blocks and then a join block.
 * If-conversion replaces that control flow with straight-line code by turning
 * each branch statement into a predicated update:
 *
 *   then:  t = c ? f(t) : t
 *   else:  t = c ? t : g(t)
 *   join:  t = h(t)          (unconditional)
 *
 * Running every predicated update in order is equivalent to the original
 * diamond for every initial state: when c is true the else updates are the
 * identity, and when c is false the then updates are. The branch edges
 * disappear, which is what makes the region schedulable as one basic block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|T| + |E| + |J|) for the statements of the three blocks
 *   Space: O(|T| + |E| + |J|) for the predicated sequence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the then block, row 1 the else block, row 2 the join block.
 *   - Row 3 appears once conversion starts and holds the predicated sequence.
 *   - The statement being converted is YELLOW (comparing).
 *   - Predicated statements are GREEN (sorted); untouched ones stay GRAY.
 *   - meta carries the condition and the predicated sequence.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Op = "set" | "add" | "sub" | "mul";

interface Stmt {
    target: string;
    op: Op;
    operand: string | number;
}

interface Task {
    condition: string;
    thenBlock: Stmt[];
    elseBlock: Stmt[];
    joinBlock: Stmt[];
}

interface Predicated extends Stmt {
    when: "c" | "!c" | "always";
}

const OPS: Op[] = ["set", "add", "sub", "mul"];

const DEFAULT_TASK: Task = {
    condition: "c",
    thenBlock: [
        { target: "x", op: "add", operand: 1 },
        { target: "y", op: "set", operand: "x" },
    ],
    elseBlock: [
        { target: "x", op: "mul", operand: 2 },
        { target: "y", op: "sub", operand: 1 },
    ],
    joinBlock: [{ target: "z", op: "add", operand: "x" }],
};

function cloneStatements(statements: Stmt[]): Stmt[] {
    return statements.map((statement) => ({ ...statement }));
}

function normalizeStatements(value: unknown, fallback: Stmt[]): Stmt[] {
    if (!Array.isArray(value)) return cloneStatements(fallback);
    const parsed: Stmt[] = [];
    for (const entry of value as Array<Record<string, unknown>>) {
        const target = typeof entry.target === "string" && entry.target.length > 0 ? entry.target : null;
        if (!target) continue;
        const op = OPS.includes(entry.op as Op) ? (entry.op as Op) : "set";
        const operand =
            typeof entry.operand === "number" && Number.isFinite(entry.operand)
                ? entry.operand
                : typeof entry.operand === "string" && entry.operand.length > 0
                  ? entry.operand
                  : 0;
        parsed.push({ target, op, operand });
    }
    return parsed.length > 0 ? parsed : cloneStatements(fallback);
}

function normalize(input: unknown): Task {
    const task = (input as { condition?: unknown; thenBlock?: unknown; elseBlock?: unknown; joinBlock?: unknown } | null) ?? {};
    const condition =
        typeof task.condition === "string" && task.condition.length > 0 ? task.condition : DEFAULT_TASK.condition;
    return {
        condition,
        thenBlock: normalizeStatements(task.thenBlock, DEFAULT_TASK.thenBlock),
        elseBlock: normalizeStatements(task.elseBlock, DEFAULT_TASK.elseBlock),
        joinBlock: normalizeStatements(task.joinBlock, DEFAULT_TASK.joinBlock),
    };
}

function describe(statement: Stmt): string {
    return `${statement.target} ${statement.op} ${statement.operand}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { condition, thenBlock, elseBlock, joinBlock } = normalize(input);
    const predicated: Predicated[] = [];
    const columns = Math.max(thenBlock.length, elseBlock.length, joinBlock.length, 1);
    let step = 0;

    const frame = (
        description: string,
        line: number,
        active: { row: number; col: number } | null = null,
    ): VisualFrame => {
        const blocks: Array<{ title: string; statements: Stmt[]; when: "c" | "!c" | "always" }> = [
            { title: "then", statements: thenBlock, when: "c" },
            { title: "else", statements: elseBlock, when: "!c" },
            { title: "join", statements: joinBlock, when: "always" },
        ];
        const entities: VisualEntity[] = [];
        blocks.forEach((block, row) => {
            block.statements.forEach((statement, col) => {
                const isActive = active?.row === row && active.col === col;
                entities.push({
                    id: `block-${row}-${col}`,
                    type: "cell",
                    label: describe(statement),
                    value: statement.target,
                    state: (isActive ? "comparing" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, block: block.title, when: block.when, target: statement.target },
                });
            });
        });
        if (predicated.length > 0) {
            predicated.forEach((statement, col) => {
                const row = 3;
                const isActive = active?.row === row && active.col === col;
                entities.push({
                    id: `block-${row}-${col}`,
                    type: "cell",
                    label: `${statement.when}: ${describe(statement)}`,
                    value: statement.target,
                    state: (isActive ? "comparing" : "sorted") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, block: "predicated", when: statement.when, target: statement.target },
                });
            });
        }
        const rows = predicated.length > 0 ? 4 : 3;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols: columns,
                condition,
                thenCount: thenBlock.length,
                elseCount: elseBlock.length,
                joinCount: joinBlock.length,
                predicatedCount: predicated.length,
                predicated: predicated.map((statement) => ({
                    target: statement.target,
                    when: statement.when,
                    op: statement.op,
                    operand: statement.operand,
                })) as MetaValue,
            },
        };
    };

    yield frame(
        `Read the diamond: condition ${condition}, ${thenBlock.length} then statement(s), ${elseBlock.length} else statement(s), ${joinBlock.length} join statement(s).`,
        0,
    );
    yield frame(`The then edge is guarded by ${condition} and the else edge by not ${condition}.`, 1);

    for (let col = 0; col < thenBlock.length; col += 1) {
        const statement = thenBlock[col] as Stmt;
        predicated.push({ ...statement, when: "c" });
        yield frame(
            `Predicate ${describe(statement)} with ${condition}: it runs only when ${condition} holds.`,
            2,
            { row: 0, col },
        );
    }

    for (let col = 0; col < elseBlock.length; col += 1) {
        const statement = elseBlock[col] as Stmt;
        predicated.push({ ...statement, when: "!c" });
        yield frame(
            `Predicate ${describe(statement)} with not ${condition}: it runs only when ${condition} fails.`,
            3,
            { row: 1, col },
        );
    }

    for (let col = 0; col < joinBlock.length; col += 1) {
        const statement = joinBlock[col] as Stmt;
        predicated.push({ ...statement, when: "always" });
        yield frame(`${describe(statement)} from the join block stays unconditional.`, 4, { row: 2, col });
    }

    yield frame(
        `Drop the branch edges: the diamond is now a straight-line sequence of ${predicated.length} predicated update(s).`,
        5,
    );
    yield frame(
        `Predicated sequence: ${predicated.map((statement) => `${statement.when} ${describe(statement)}`).join("; ")}.`,
        6,
    );
    yield frame(
        `Done: the diamond became one block, and for every initial state the result matches the original branch.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "if-conversion",
    name: "If-Conversion (Predication)",
    category: "compilers",
    complexity: { time: "O(|T| + |E| + |J|)", space: "O(|T| + |E| + |J|)" },
    defaultInput: {
        condition: DEFAULT_TASK.condition,
        thenBlock: cloneStatements(DEFAULT_TASK.thenBlock),
        elseBlock: cloneStatements(DEFAULT_TASK.elseBlock),
        joinBlock: cloneStatements(DEFAULT_TASK.joinBlock),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the diamond CFG: condition c, then block T, else block E, join block J",
        "record that the then edge is guarded by c and the else edge by not c",
        "for each statement s in T, emit s predicated on c",
        "for each statement s in E, emit s predicated on not c",
        "append the statements of J unconditionally",
        "drop the branch edges; the region is now straight-line",
        "report the predicated sequence",
        "done: the diamond is a single block with identical behavior",
    ],
    education: {
        intuition:
            "Branches are expensive on wide, pipelined processors because the machine must guess which way they go. If both sides of a diamond are short, it is cheaper to execute both under a predicate: each update becomes 'do this only if the guard holds'. The guard is just a boolean folded into the operation, so the control dependence turns into a data dependence and the whole diamond becomes one schedulable block.",
        invariants: [
            "Every original statement appears exactly once in the predicated sequence.",
            "Then statements carry the guard c, else statements carry not c, and join statements are unconditional.",
            "Statements from a branch keep their original relative order.",
            "For a fixed initial state only one guard of each pair is ever true.",
        ],
        correctness:
            "Take any initial state. If c is true, every then update applies in order, every else update is the identity, and the join runs, which is exactly the original then path. If c is false, every then update is the identity, the else updates apply in order, and the join runs, which is the original else path. Since the two cases exhaust the possibilities, the final state of the predicated sequence equals the final state of the diamond for every input, and no statement is duplicated or lost.",
        complexityRationale:
            "The conversion copies each statement of the three blocks exactly once, so the work and the resulting sequence are linear in the total number of statements. The visualizer additionally lays the statements out in a grid, which is quadratic only in the display size, not in the algorithm.",
        uses: [
            "Removing unpredictable branches before instruction scheduling",
            "Enabling vectorization of short conditional bodies",
            "Supporting predicated execution on GPUs and VLIW machines",
            "Simplifying a control-flow graph before SSA construction",
        ],
        references: [
            "J. R. Allen, K. Kennedy, C. Porterfield, J. Warren, Conversion of control dependence to data dependence, POPL 1983",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 20",
            "A. Appel, Modern Compiler Implementation in ML, Chapter 19",
        ],
        workedExample:
            "With c, then {x = x + 1; y = x}, else {x = x * 2; y = y - 1}, join {z = z + x}: the converted sequence is c? x = x + 1, c? y = x, !c? x = x * 2, !c? y = y - 1, z = z + x. Starting from x = 3, y = 5, z = 0 and c = 1 gives x = 4, y = 4, z = 4, exactly as the then path; with c = 0 it gives x = 6, y = 4, z = 6, exactly as the else path.",
    },
};

export default module;

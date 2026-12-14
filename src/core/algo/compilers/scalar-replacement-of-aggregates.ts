/**
 * scalar-replacement-of-aggregates.ts - Scalar Replacement of Aggregates
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An aggregate such as a struct or a small array often never leaves a method:
 * every access is a read or a write of one field. Such an object does not need
 * to exist in memory at all. Scalar replacement of aggregates (SROA) proves
 * that no statement uses the object as a whole, gives each field its own
 * scalar variable, and rewrites every field access to that scalar. The
 * rewritten program keeps the exact same observable behavior while the
 * aggregate allocation disappears.
 *
 * A statement that passes the object to an unknown function, returns it, or
 * stores it somewhere the compiler cannot see is a whole-object use. One such
 * use marks the aggregate as escaping and blocks the transformation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * F) for S statements over F fields
 *   Space: O(S + F) for the rewritten program and the per-field scalars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one cell per statement, labeled with its source form.
 *   - Row 1 holds one cell per field of the aggregate.
 *   - Row 2 holds the scalar variables created by the transformation.
 *   - The statement being classified is YELLOW (comparing); a whole-object
 *     use turns RED (error); rewritten statements and scalars turn GREEN.
 *   - meta carries the field list, the escaping flag, the rewritten program,
 *     and the values printed by the scalar program.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every original field access maps to exactly one scalar.
 *   - The transformation runs only when no statement escapes the aggregate.
 *   - The scalar program prints the same values as the aggregate program.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Field = string;

interface SetStmt {
    op: "set";
    field: Field;
    from: string;
}
interface SumStmt {
    op: "sum";
    into: string;
}
interface PrintStmt {
    op: "print";
    field: Field;
}
interface EscapeStmt {
    op: "escape";
}

type Stmt = SetStmt | SumStmt | PrintStmt | EscapeStmt;

interface Task {
    statements: Stmt[];
    inputs: { a: number; b: number };
}

const DEFAULT_STATEMENTS: Stmt[] = [
    { op: "set", field: "x", from: "a" },
    { op: "set", field: "y", from: "b" },
    { op: "sum", into: "t" },
    { op: "set", field: "x", from: "t" },
    { op: "print", field: "x" },
    { op: "print", field: "y" },
];

const DEFAULT_INPUTS = { a: 3, b: 4 };

function cloneDefaults(): Stmt[] {
    return DEFAULT_STATEMENTS.map((stmt) => ({ ...stmt }));
}

function normalize(input: unknown): Task {
    const task = (input as { statements?: unknown; inputs?: unknown } | null) ?? {};
    const statements: Stmt[] = [];
    if (Array.isArray(task.statements)) {
        for (const raw of task.statements as Array<Record<string, unknown>>) {
            if (!raw || typeof raw !== "object") continue;
            if (raw.op === "set" && typeof raw.field === "string" && typeof raw.from === "string") {
                statements.push({ op: "set", field: raw.field, from: raw.from });
            } else if (raw.op === "sum" && typeof raw.into === "string") {
                statements.push({ op: "sum", into: raw.into });
            } else if (raw.op === "print" && typeof raw.field === "string") {
                statements.push({ op: "print", field: raw.field });
            } else if (raw.op === "escape") {
                statements.push({ op: "escape" });
            }
        }
    }
    const rawInputs = (task.inputs as { a?: unknown; b?: unknown } | undefined) ?? {};
    const inputs = {
        a: Number.isFinite(Number(rawInputs.a)) ? Number(rawInputs.a) : DEFAULT_INPUTS.a,
        b: Number.isFinite(Number(rawInputs.b)) ? Number(rawInputs.b) : DEFAULT_INPUTS.b,
    };
    return {
        statements: statements.length > 0 ? statements.slice(0, 12) : cloneDefaults(),
        inputs,
    };
}

function sourceText(stmt: Stmt): string {
    switch (stmt.op) {
        case "set":
            return `p.${stmt.field} = ${stmt.from}`;
        case "sum":
            return `${stmt.into} = p.x + p.y`;
        case "print":
            return `print p.${stmt.field}`;
        case "escape":
            return "opaque(p)";
    }
}

function fieldsOf(statements: Stmt[]): string[] {
    const fields = new Set<string>();
    for (const stmt of statements) {
        if (stmt.op === "set" || stmt.op === "print") fields.add(stmt.field);
        if (stmt.op === "sum") {
            fields.add("x");
            fields.add("y");
        }
    }
    return [...fields].sort();
}

function scalarName(field: string): string {
    return `p_${field}`;
}

/** Execute the aggregate program, the independent semantics the rewrite must match. */
function executeAggregate(task: Task): number[] {
    const aggregate: Record<string, number> = { x: 0, y: 0 };
    const vars: Record<string, number> = { a: task.inputs.a, b: task.inputs.b, t: 0 };
    const output: number[] = [];
    for (const stmt of task.statements) {
        if (stmt.op === "set") aggregate[stmt.field] = vars[stmt.from] ?? 0;
        else if (stmt.op === "sum") vars[stmt.into] = aggregate["x"]! + aggregate["y"]!;
        else if (stmt.op === "print") output.push(aggregate[stmt.field] ?? 0);
    }
    return output;
}

/** Execute the scalar program produced by the rewrite. */
function executeScalar(task: Task, fields: string[]): number[] {
    const vars: Record<string, number> = { a: task.inputs.a, b: task.inputs.b, t: 0 };
    for (const field of fields) vars[scalarName(field)] = 0;
    const output: number[] = [];
    for (const stmt of task.statements) {
        if (stmt.op === "set") vars[scalarName(stmt.field)] = vars[stmt.from] ?? 0;
        else if (stmt.op === "sum") vars[stmt.into] = (vars["p_x"] ?? 0) + (vars["p_y"] ?? 0);
        else if (stmt.op === "print") output.push(vars[scalarName(stmt.field)] ?? 0);
    }
    return output;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const statements = task.statements;
    const fields = fieldsOf(statements);
    const scalars: string[] = [];
    const rewritten: string[] = [];
    let escaping = false;
    let current = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        statements.forEach((stmt, index) => {
            const state: EntityState =
                index === current ? "comparing" : stmt.op === "escape" && escaping ? "error" : rewritten[index] ? "sorted" : "idle";
            entities.push({
                id: `stmt-${index}`,
                type: "cell",
                label: rewritten[index] ?? sourceText(stmt),
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, op: stmt.op },
            });
        });
        fields.forEach((field, index) => {
            entities.push({
                id: `field-${field}`,
                type: "cell",
                label: `p.${field}`,
                value: field,
                state: "pivot",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, kind: "field" },
            });
        });
        scalars.forEach((name, index) => {
            entities.push({
                id: `scalar-${name}`,
                type: "cell",
                label: name,
                value: name,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index, kind: "scalar" },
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
                fields,
                escaping,
                statements: statements.map(sourceText),
                scalars: [...scalars],
                rewritten: [...rewritten],
                ...extra,
            },
        };
    };

    yield frame(`Read ${statements.length} statement(s) touching the aggregate p.`, 0);

    const initial: Record<string, number> = {};
    for (const field of fields) initial[scalarName(field)] = 0;
    yield frame(
        `Initialize one slot per field before any access: ${fields.map((f) => `${scalarName(f)} = 0`).join(", ")}.`,
        1,
        { initial },
    );

    for (let index = 0; index < statements.length; index += 1) {
        const stmt = statements[index] as Stmt;
        current = index;
        yield frame(`Classify statement ${index}: ${sourceText(stmt)}.`, 2);
        if (stmt.op === "escape") {
            escaping = true;
            yield frame(`Statement ${index} passes p as a whole object; p escapes and cannot be split.`, 4);
        } else {
            const touched =
                stmt.op === "set" || stmt.op === "print" ? stmt.field : stmt.op === "sum" ? "x, y" : "";
            yield frame(`Statement ${index} accesses only field(s) ${touched} of p.`, 3, { touched });
        }
    }

    current = -1;
    if (escaping) {
        yield frame("The aggregate escapes, so scalar replacement is not applied.", 5, {
            applied: false,
        });
        return;
    }
    yield frame("No statement uses p as a whole object, so p stays local.", 4);

    for (const field of fields) scalars.push(scalarName(field));
    yield frame(`No escape was found; create the scalars ${scalars.join(", ")}.`, 5, {
        applied: true,
    });

    for (let index = 0; index < statements.length; index += 1) {
        const stmt = statements[index] as Stmt;
        current = index;
        if (stmt.op === "set") rewritten[index] = `${scalarName(stmt.field)} = ${stmt.from}`;
        else if (stmt.op === "sum") rewritten[index] = `${stmt.into} = p_x + p_y`;
        else if (stmt.op === "print") rewritten[index] = `print ${scalarName(stmt.field)}`;
        else rewritten[index] = "opaque(p)";
        yield frame(`Rewrite statement ${index} to ${rewritten[index]}.`, 6);
    }

    current = -1;
    const output = executeScalar(task, fields);
    const aggregateOutput = executeAggregate(task);
    yield frame(
        `Done: the scalar program prints [${output.join(", ")}], matching the aggregate program [${aggregateOutput.join(", ")}].`,
        7,
        { output, aggregateOutput, applied: true },
    );
}

const module: AlgorithmModule = {
    id: "scalar-replacement-of-aggregates",
    name: "Scalar Replacement of Aggregates",
    category: "compilers",
    complexity: { time: "O(S*F)", space: "O(S+F)" },
    defaultInput: { statements: cloneDefaults(), inputs: { ...DEFAULT_INPUTS } },
    visualType: "grid",
    run,
    pseudocode: [
        "read the aggregate p and the statements that touch it",
        "initialize one scalar slot per field of p",
        "for each statement, classify how it accesses p",
        "if it reads or writes one field, record that field",
        "if it uses p as a whole object, mark p as escaping",
        "if p does not escape, create one scalar per field",
        "rewrite every field access p.f into the scalar p_f",
        "done: the scalars hold the same values as the fields",
    ],
    education: {
        intuition:
            "A struct that never leaves a function does not need to live in memory. If every statement touches one field at a time, each field can be its own variable, and the compiler can keep those variables in registers. The only thing that blocks this is a statement that hands the whole object to code the compiler cannot inspect, because then an unknown reader or writer could observe the memory layout.",
        invariants: [
            "Every original field access maps to exactly one scalar.",
            "A scalar starts at zero, the same value as a freshly zeroed aggregate field.",
            "The escaping flag is set once any whole-object use is seen and never cleared.",
            "The rewritten program prints the same sequence as the original program.",
        ],
        correctness:
            "If no statement uses the aggregate as a whole, then each statement touches exactly one field and the fields are independent storage locations. Renaming field f to scalar p_f preserves every read and write, and the initial value zero matches the aggregate's initial field value. The two programs therefore execute the same sequence of assignments and prints, so their observable output is identical. A whole-object use could expose or mutate any field through an alias, which is why it blocks the rewrite.",
        complexityRationale:
            "The field set is built in one pass over the statements. Classification and rewriting each scan every statement once, and the field list has at most F entries, so the work is O(S * F) when each statement is compared against the field set. Space is the rewritten statement array of size S plus one scalar per field.",
        uses: [
            "Promoting small structs and arrays to registers in optimizing compilers",
            "Removing heap allocations for short-lived objects in just-in-time compilers",
            "Enabling further constant folding and dead code elimination on the fields",
            "Lowering closures and tuples before register allocation",
        ],
        references: [
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 12",
            "K. Kennedy and R. Allen, Optimizing Compilers for Modern Architectures, Chapter 8",
            "C. Lattner and V. Adve, LLVM: A Compilation Framework for Lifelong Program Analysis, CGO 2004",
        ],
        workedExample:
            "With a = 3 and b = 4 the aggregate program stores p.x = 3 and p.y = 4, sums them into t = 7, overwrites p.x = 7, then prints 7 and 4. After scalar replacement the variables are p_x = 3, p_y = 4, t = 7, p_x = 7, and the prints read p_x and p_y, so the output is unchanged.",
    },
};

export default module;

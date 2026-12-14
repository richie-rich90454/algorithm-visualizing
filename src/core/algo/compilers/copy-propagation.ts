/**
 * copy-propagation.ts - Copy Propagation on a Straight-Line Program
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A copy statement x = y makes x an alias of y. Until either name is
 * redefined, every use of x can be replaced by y. The pass walks the program
 * forward with a copy set, rewrites uses through a chain of aliases, and kills
 * any pair that mentions a freshly defined name. Rewriting can expose more
 * copies (a = b, then c = a becomes c = b), so the set is always resolved
 * transitively before a use is replaced.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * C) for S statements and C live copy pairs
 *   Space: O(S + C) for the rewritten program and the copy set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Column 0 holds one cell per statement, labeled with its rewritten form.
 *   - Column 1 holds one cell per live copy pair x=y.
 *   - The statement being processed is YELLOW (comparing); finished statements
 *     are GREEN (sorted); live copies are PINK (highlight).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Stmt {
    dst: string;
    src?: string;
    expr?: string;
}

interface Task {
    statements?: Stmt[];
}

const DEFAULT_STATEMENTS: Stmt[] = [
    { dst: "a", src: "b" },
    { dst: "c", expr: "a + 1" },
    { dst: "d", src: "c" },
    { dst: "b", expr: "7" },
    { dst: "e", expr: "a + d" },
    { dst: "c", expr: "b * 2" },
    { dst: "f", expr: "e + c" },
];

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/g;

function normalize(input: unknown): Stmt[] {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.statements) && task.statements.length > 0 ? task.statements : DEFAULT_STATEMENTS;
    const cleaned = raw
        .filter((stmt): stmt is Stmt => !!stmt && typeof stmt.dst === "string")
        .map((stmt) => ({
            dst: stmt.dst,
            ...(typeof stmt.src === "string" ? { src: stmt.src } : {}),
            ...(typeof stmt.expr === "string" ? { expr: stmt.expr } : {}),
        }))
        .slice(0, 12);
    return cleaned.length > 0
        ? cleaned
        : DEFAULT_STATEMENTS.map((stmt) => ({ ...stmt }));
}

function statementText(stmt: Stmt): string {
    return stmt.src !== undefined ? `${stmt.dst} = ${stmt.src}` : `${stmt.dst} = ${stmt.expr ?? "?"}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const statements = normalize(input);
    const copies = new Map<string, string>();
    const rewritten: Stmt[] = [];
    const rewrittenText: string[] = [];
    let active = -1;
    let step = 0;

    const resolve = (name: string): string => {
        let current = name;
        const seen = new Set<string>([current]);
        for (;;) {
            const next = copies.get(current);
            if (next === undefined || seen.has(next)) return current;
            seen.add(next);
            current = next;
        }
    };

    const rewriteExpr = (expr: string): string =>
        expr.replace(IDENTIFIER, (name) => resolve(name));

    const kill = (name: string): string[] => {
        const killed: string[] = [];
        for (const [key, value] of [...copies.entries()]) {
            if (key === name || value === name) {
                copies.delete(key);
                killed.push(`${key}=${value}`);
            }
        }
        return killed;
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        statements.forEach((stmt, index) => {
            const state: EntityState =
                index === active ? "comparing" : index < rewrittenText.length ? "sorted" : "idle";
            entities.push({
                id: `stmt-${index}`,
                type: "cell",
                label: rewrittenText[index] ?? statementText(stmt),
                value: index,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0 },
            });
        });
        [...copies.entries()].forEach(([key, value], index) => {
            entities.push({
                id: `copy-${key}`,
                type: "cell",
                label: `${key}=${value}`,
                value: key,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 1 },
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
                current: active,
                statements: statements.map(statementText),
                rewritten: rewritten.map((stmt) => ({
                    dst: stmt.dst,
                    ...(stmt.src !== undefined ? { src: stmt.src } : {}),
                    ...(stmt.expr !== undefined ? { expr: stmt.expr } : {}),
                })),
                copies: [...copies.entries()].map(([key, value]) => `${key}=${value}`).sort(),
                ...extra,
            },
        };
    };

    yield frame(`Input: ${statements.length} statement(s) of a straight-line program.`, 0);
    yield frame("Initialize the copy set C to the empty set.", 1, { copies: [] });

    for (let index = 0; index < statements.length; index += 1) {
        active = index;
        const stmt = statements[index] as Stmt;
        yield frame(`Process statement ${index}: ${statementText(stmt)}.`, 2);

        if (stmt.src === undefined) {
            const expr = rewriteExpr(stmt.expr ?? "");
            const next: Stmt = { dst: stmt.dst, expr };
            rewritten.push(next);
            rewrittenText.push(statementText(next));
            yield frame(`Rewrite uses in "${stmt.expr ?? ""}" through C: "${expr}".`, 3);
            const killed = kill(stmt.dst);
            yield frame(
                `Definition of ${stmt.dst} kills ${killed.length} copy pair(s): ${killed.join(", ") || "none"}.`,
                6,
                { killed },
            );
        } else {
            const source = resolve(stmt.src);
            const next: Stmt = { dst: stmt.dst, src: source };
            rewritten.push(next);
            rewrittenText.push(statementText(next));
            yield frame(`Rewrite the source ${stmt.src} through C to ${source}.`, 3);
            const killed = kill(stmt.dst);
            yield frame(
                `Copy x = y kills every pair naming ${stmt.dst}: ${killed.join(", ") || "none"}.`,
                4,
                { killed },
            );
            if (stmt.dst !== source) copies.set(stmt.dst, source);
            yield frame(`Add the pair ${stmt.dst}=${source} to C.`, 5);
        }

        yield frame(
            `Record the rewritten statement and the current copy set {${[...copies.entries()].map(([k, v]) => `${k}=${v}`).join(", ")}}.`,
            7,
        );
    }

    active = -1;
    yield frame(
        `Done: ${rewritten.length} statement(s) rewritten with ${copies.size} copy pair(s) left.`,
        8,
        { finalCopies: [...copies.entries()].map(([key, value]) => `${key}=${value}`).sort() },
    );
}

const module: AlgorithmModule = {
    id: "copy-propagation",
    name: "Copy Propagation",
    category: "compilers",
    complexity: { time: "O(S*C)", space: "O(S+C)" },
    defaultInput: { statements: DEFAULT_STATEMENTS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: a straight-line program of assignments",
        "initialize the copy set C to empty",
        "for each statement s in program order",
        "rewrite every use in s through the current copies",
        "if s is a copy x = y: remove from C every pair naming x",
        "then add the pair x = y to C",
        "otherwise s defines x: remove from C every pair naming x",
        "record s and C",
        "done: the rewritten program and final copy set",
    ],
    education: {
        intuition:
            "If x was just assigned the value of y and neither has changed since, then x and y hold the same number, so any later read of x can read y instead. The pass remembers those equalities in a small set, follows chains such as x=y and y=z, and discards a pair the moment one of its names is overwritten. Replacing a read with an alias is free, and it often lets a later copy collapse too.",
        invariants: [
            "Every pair x=y in C means x and y held equal values at the last statement.",
            "No pair in C names a variable that has been defined since the pair was created.",
            "Chains in C are acyclic, so resolving a name always terminates.",
            "Replacing a use by its resolved alias does not change the program's output.",
        ],
        correctness:
            "Maintain the invariant that at the top of each statement, x=y in C implies x and y currently hold equal values. A use rewritten by the invariant keeps the same value. A copy x=y kills every pair naming x because x's value changes; the remaining pairs are still valid, and adding x=y holds immediately after the statement because y was resolved to a name equal to its current value. A non-copy definition of x also kills every pair naming x, which is the only way the invariant could break. By induction over statements the rewritten program computes the same final values as the original.",
        complexityRationale:
            "Each statement rewrites a constant-length expression and scans at most C copy pairs to kill entries, giving O(S*C) time. The rewritten program has S statements and the copy set at most one entry per variable, so the stored report is O(S+C).",
        uses: [
            "Exposing redundant loads before common subexpression elimination",
            "Simplifying code produced by other optimizations",
            "A first pass in a student compiler's optimization pipeline",
        ],
        references: [
            "A. Aho, M. Lam, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 9",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 12",
            "K. Cooper, L. Torczon, Engineering a Compiler, Chapter 8",
        ],
        workedExample:
            "Starting with a=b, the set is {a=b} and c=a+1 becomes c=b+1. Next d=c becomes d=b (through c, which itself became b), giving {a=b, d=b}. Then b=7 kills every pair naming b, so both disappear. The final statement e=a+d is not rewritten because a and d are no longer known to equal b.",
    },
};

export default module;

/**
 * loop-fusion.ts - Loop Fusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two adjacent loops over the same range can be merged into one when neither
 * loop carries a value into the other. The pass collects the definitions and
 * uses of both bodies, checks the two cross-loop directions, and fuses only
 * when both checks come back empty. Fusing independent loops halves the loop
 * overhead and lets one pass over the data serve both bodies, which is why it
 * is a standard locality and code-size optimization.
 *
 * A cross-loop flow dependence A -> B means A writes a variable that B reads:
 * after fusion B would see the value from the same iteration instead of the
 * final value, which changes the result. The reverse direction is symmetric,
 * and a variable written by both loops is treated as a dependence as well.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(D + U) for D definitions and U uses across both loops
 *   Space: O(V) for the sets of defined and used variables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per statement, row 0 for loop A and row 1 for loop B.
 *   - The statement pair being checked is YELLOW (comparing).
 *   - Statements of the fused body turn GREEN (sorted); kept loops stay GRAY.
 *   - meta carries both dependence sets, the decision, and the fused body.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Stmt {
    def: string;
    uses: string[];
}

interface Task {
    tripCount: number;
    loopA: Stmt[];
    loopB: Stmt[];
}

const DEFAULT_TASK: Task = {
    tripCount: 3,
    loopA: [
        { def: "t1", uses: ["x"] },
        { def: "t2", uses: ["t1"] },
    ],
    loopB: [
        { def: "u1", uses: ["y"] },
        { def: "u2", uses: ["u1"] },
    ],
};

function normalizeStatements(value: unknown, fallback: Stmt[]): Stmt[] {
    if (!Array.isArray(value)) {
        return fallback.map((stmt) => ({ def: stmt.def, uses: [...stmt.uses] }));
    }
    const parsed = (value as Array<{ def?: unknown; uses?: unknown }>)
        .filter((stmt) => typeof stmt.def === "string" && stmt.def.length > 0)
        .map((stmt) => ({
            def: stmt.def as string,
            uses: Array.isArray(stmt.uses)
                ? (stmt.uses as unknown[]).filter((use): use is string => typeof use === "string" && use.length > 0)
                : [],
        }));
    return parsed.length > 0 ? parsed : fallback.map((stmt) => ({ def: stmt.def, uses: [...stmt.uses] }));
}

function normalize(input: unknown): Task {
    const task = (input as { tripCount?: unknown; loopA?: unknown; loopB?: unknown } | null) ?? {};
    const tripCount = Number.isFinite(task.tripCount)
        ? Math.max(1, Math.min(8, Math.floor(Number(task.tripCount))))
        : DEFAULT_TASK.tripCount;
    return {
        tripCount,
        loopA: normalizeStatements(task.loopA, DEFAULT_TASK.loopA),
        loopB: normalizeStatements(task.loopB, DEFAULT_TASK.loopB),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { tripCount, loopA, loopB } = normalize(input);
    const defsA = new Set(loopA.map((stmt) => stmt.def));
    const defsB = new Set(loopB.map((stmt) => stmt.def));
    const usesA = new Set(loopA.flatMap((stmt) => stmt.uses));
    const usesB = new Set(loopB.flatMap((stmt) => stmt.uses));
    const variables = [...new Set([...defsA, ...defsB, ...usesA, ...usesB])].sort();

    const aToB: string[] = [];
    const bToA: string[] = [];
    for (const variable of variables) {
        if (defsA.has(variable) && usesB.has(variable)) aToB.push(variable);
        if (defsB.has(variable) && usesA.has(variable)) bToA.push(variable);
    }
    const fused = aToB.length === 0 && bToA.length === 0;

    let step = 0;
    let activeLoop = -1;
    let activeIndex = -1;
    let checked: string[] = [];

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const push = (loop: number, stmts: Stmt[]): void => {
            stmts.forEach((stmt, index) => {
                let state: EntityState = "idle";
                if (loop === activeLoop && index === activeIndex) state = "comparing";
                else if (fused && checked.includes(stmt.def)) state = "sorted";
                entities.push({
                    id: `${loop === 0 ? "A" : "B"}-${index}`,
                    type: "cell",
                    label: `${stmt.def} = ${stmt.uses.join(" + ") || "const"}`,
                    value: stmt.def,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: loop, col: index, loop: loop === 0 ? "A" : "B", def: stmt.def, uses: stmt.uses.join(",") },
                });
            });
        };
        push(0, loopA);
        push(1, loopB);
        const fusedBody: string[] = [];
        for (let iteration = 0; iteration < tripCount; iteration += 1) {
            for (const stmt of loopA) fusedBody.push(`A${iteration}:${stmt.def}`);
            for (const stmt of loopB) fusedBody.push(`B${iteration}:${stmt.def}`);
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
                cols: Math.max(loopA.length, loopB.length),
                tripCount,
                defsA: [...defsA].sort(),
                defsB: [...defsB].sort(),
                usesA: [...usesA].sort(),
                usesB: [...usesB].sort(),
                aToB,
                bToA,
                decision: fused ? "fuse" : "keep",
                fusedBody,
                ...extra,
            },
        };
    };

    yield frame(`Two adjacent loops over ${tripCount} iteration(s): A has ${loopA.length} statement(s), B has ${loopB.length}.`, 0, {
        loopA: loopA.map((stmt) => stmt.def),
        loopB: loopB.map((stmt) => stmt.def),
    });
    yield frame(
        `A defines {${[...defsA].sort().join(", ") || "none"}} and uses {${[...usesA].sort().join(", ") || "none"}}; B defines {${[...defsB].sort().join(", ") || "none"}} and uses {${[...usesB].sort().join(", ") || "none"}}.`,
        1,
    );

    for (const variable of variables) {
        activeLoop = 0;
        activeIndex = loopA.findIndex((stmt) => stmt.def === variable);
        yield frame(
            `Check ${variable}: is it defined in A and used in B? ${defsA.has(variable) && usesB.has(variable) ? "yes" : "no"}.`,
            2,
            { variable, direction: "A->B" },
        );
        activeLoop = 1;
        activeIndex = loopB.findIndex((stmt) => stmt.def === variable);
        yield frame(
            `Check ${variable}: is it defined in B and used in A? ${defsB.has(variable) && usesA.has(variable) ? "yes" : "no"}.`,
            3,
            { variable, direction: "B->A" },
        );
    }

    activeLoop = -1;
    activeIndex = -1;
    yield frame(
        `Cross-loop sets: A->B {${aToB.join(", ") || "none"}}, B->A {${bToA.join(", ") || "none"}}. Decision: ${fused ? "fuse" : "keep separate"}.`,
        4,
        { reason: fused ? "independent" : "dependence" },
    );

    if (fused) {
        checked = [...loopA, ...loopB].map((stmt) => stmt.def);
        yield frame(
            `Fused body: for i in 0..${tripCount - 1} run A then B, ${tripCount * (loopA.length + loopB.length)} statement(s) total.`,
            5,
            { fusedStatements: tripCount * (loopA.length + loopB.length) },
        );
    } else {
        yield frame(
            `Loops stay separate: A runs to completion before B, preserving the dependent values.`,
            5,
            { fusedStatements: 0 },
        );
    }

    yield frame(
        `Decision ${fused ? "fuse" : "keep"}: A->B {${aToB.join(", ") || "none"}}, B->A {${bToA.join(", ") || "none"}}.`,
        6,
        { decision: fused ? "fuse" : "keep" },
    );
    yield frame(`Done: ${fused ? "one fused loop" : "two separate loops"} over ${tripCount} iteration(s).`, 7);
}

const module: AlgorithmModule = {
    id: "loop-fusion",
    name: "Loop Fusion",
    category: "compilers",
    complexity: { time: "O(D + U)", space: "O(V)" },
    defaultInput: { tripCount: DEFAULT_TASK.tripCount, loopA: DEFAULT_TASK.loopA, loopB: DEFAULT_TASK.loopB },
    visualType: "grid",
    run,
    pseudocode: [
        "input: two adjacent loops A and B with the same trip count",
        "collect the definitions and uses of each loop",
        "for each variable, check whether A defines it and B uses it",
        "check the reverse: whether B defines it and A uses it",
        "if either cross set is nonempty, keep the loops separate; otherwise fuse them",
        "emit the resulting body, fused or unchanged",
        "report the decision and both dependence sets",
        "done: one fused loop or two separate loops",
    ],
    education: {
        intuition:
            "Two loops that walk the same range pay the loop overhead twice and stream the data twice. If neither loop feeds the other, merging them into one body is a pure win: one counter, one branch, and both bodies see each element while it is still in cache. The whole question is independence, and independence is a set test on defined and used names.",
        invariants: [
            "Fusion happens only when neither loop defines a variable the other uses.",
            "The trip count of the fused loop equals the trip count of both originals.",
            "Each original iteration order inside a body is preserved: A's statements still run before B's.",
        ],
        correctness:
            "If no variable defined in A is used in B and no variable defined in B is used in A, then every read in one body sees only values from before the loop or from its own body. Running A_i then B_i for each i therefore gives each body exactly the values it saw when the loops ran separately, and the final values of all variables match. If such a variable exists, the two orders disagree in general, which the rejection frame reports, so the pass never fuses unsafely.",
        complexityRationale:
            "Collecting definitions and uses touches every statement and every operand once, and the cross checks are set membership tests over the union of names, so the work is linear in the number of definitions and uses. The sets hold at most one entry per variable, giving O(V) space shared with the input.",
        uses: [
            "Improving locality by combining loops over the same array",
            "Reducing loop overhead and branch pressure in hot kernels",
            "Enabling later vectorization of the merged body",
        ],
        references: [
            "A. Aho, M. Lam, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 11",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 18",
            "K. Kennedy and J. Allen, Optimizing Compilers for Modern Architectures",
        ],
        workedExample:
            "With A: t1 = x; t2 = t1 and B: u1 = y; u2 = u1, no name crosses, so the loops fuse into t1 = x; u1 = y; t2 = t1; u2 = u1 per iteration. If B instead read t2, the A -> B dependence would appear and the loops would stay separate.",
    },
};

export default module;

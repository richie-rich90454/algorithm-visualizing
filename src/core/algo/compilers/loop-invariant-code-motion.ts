/**
 * loop-invariant-code-motion.ts - Loop-Invariant Code Motion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A computation inside a loop is invariant when every operand it reads has
 * the same value on every iteration. Moving it to the preheader executes it
 * once instead of once per iteration. An operand is stable when it is defined
 * outside the loop and never redefined inside it, or when it is produced by a
 * statement that has already been hoisted. The pass scans the body repeatedly
 * until no statement moves, then reports what left the loop.
 *
 * The demo loop is treated as a do-while, so the body runs at least once and
 * speculating a pure, non-trapping computation into the preheader is safe.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(passes * S * U) for S statements with at most U uses each
 *   Space: O(S + V) for the statement list and the available set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per statement shows `def = use + use`.
 *   - The statement being decided is YELLOW (comparing).
 *   - Hoisted statements turn GREEN (sorted); kept statements stay GRAY.
 *   - meta carries the available set, the pass number, and the hoisted list.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Stmt {
    def: string;
    uses: string[];
}

interface Task {
    outside: string[];
    body: Stmt[];
}

const DEFAULT_TASK: Task = {
    outside: ["x", "k", "i"],
    body: [
        { def: "t1", uses: ["k"] },
        { def: "t2", uses: ["t1", "x"] },
        { def: "i", uses: ["i"] },
        { def: "t3", uses: ["t2", "i"] },
        { def: "z", uses: ["t3", "k"] },
        { def: "w", uses: ["t2"] },
    ],
};

function normalize(input: unknown): Task {
    const task = (input as { outside?: unknown; body?: unknown } | null) ?? {};
    const outside = Array.isArray(task.outside)
        ? (task.outside as unknown[]).filter(
              (v): v is string => typeof v === "string" && v.length > 0,
          )
        : DEFAULT_TASK.outside;
    const body = Array.isArray(task.body)
        ? (task.body as Array<{ def?: unknown; uses?: unknown }>)
              .filter((s) => typeof s.def === "string" && s.def.length > 0)
              .map((s) => ({
                  def: s.def as string,
                  uses: Array.isArray(s.uses)
                      ? (s.uses as unknown[]).filter(
                            (u): u is string => typeof u === "string" && u.length > 0,
                        )
                      : [],
              }))
        : DEFAULT_TASK.body.map((s) => ({ def: s.def, uses: [...s.uses] }));
    return { outside: [...new Set(outside)], body };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { outside, body } = normalize(input);
    const n = body.length;
    const loopDefs = new Set(body.map((s) => s.def));
    const defsOf = new Map<string, number[]>();
    body.forEach((stmt, index) => {
        const list = defsOf.get(stmt.def) ?? [];
        list.push(index);
        defsOf.set(stmt.def, list);
    });
    const usedBefore = (index: number, name: string): boolean =>
        body.some((stmt, at) => at < index && stmt.uses.includes(name));
    const stable = new Set(outside.filter((v) => !loopDefs.has(v)));
    const hoisted = new Set<number>();
    const hoistOrder: string[] = [];
    let pass = 0;
    let active = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = body.map((stmt, index) => {
            let state: EntityState = "idle";
            if (index === active) state = "comparing";
            else if (hoisted.has(index)) state = "sorted";
            return {
                id: `stmt-${index}`,
                type: "cell" as const,
                label: `${stmt.def} = ${stmt.uses.join(" + ") || "const"}`,
                value: stmt.def,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, hoisted: hoisted.has(index) },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                pass,
                active,
                available: [...stable].sort(),
                hoisted: [...hoisted].sort((a, b) => a - b),
                hoistOrder: [...hoistOrder],
                loopDefs: [...loopDefs].sort(),
                outside: [...outside].sort(),
                ...extra,
            },
        };
    };

    yield frame(
        `Preheader definitions: {${outside.join(", ")}}. Loop-defined: {${[...loopDefs].sort().join(", ")}}.`,
        0,
    );
    yield frame(
        `Only definitions that the loop never overwrites stay available: {${[...stable].sort().join(", ")}}.`,
        1,
    );

    let changed = true;
    while (changed) {
        pass += 1;
        changed = false;
        yield frame(`Pass ${pass}: rescan the body in program order.`, 2);

        for (let index = 0; index < n; index += 1) {
            const stmt = body[index] as Stmt;
            active = index;
            if (hoisted.has(index)) {
                yield frame(`${stmt.def} was already hoisted; its definition is available.`, 3);
                continue;
            }
            const operandReady = (use: string): boolean => {
                const defs = defsOf.get(use) ?? [];
                if (defs.length === 0) return stable.has(use);
                const only = defs[0] as number;
                return defs.length === 1 && hoisted.has(only) && only < index;
            };
            const blocked = stmt.uses.filter((use) => !operandReady(use));
            const repeated = (defsOf.get(stmt.def) ?? []).length > 1;
            const readEarlier = usedBefore(index, stmt.def);
            yield frame(
                `${stmt.def} reads {${stmt.uses.join(", ") || "nothing"}}; check each against the available set.`,
                4,
            );
            if (blocked.length === 0 && !repeated && !readEarlier) {
                hoisted.add(index);
                hoistOrder.push(stmt.def);
                stable.add(stmt.def);
                changed = true;
                yield frame(
                    `All uses of ${stmt.def} are available, so hoist it to the preheader.`,
                    5,
                    { decision: "hoist" },
                );
            } else {
                const reason =
                    blocked.length > 0
                        ? `reads {${blocked.join(", ")}}, still defined in the loop`
                        : repeated
                          ? "is defined more than once in the loop, so hoisting it would change which definition later reads see"
                          : "is read before this definition, so hoisting it would change the first iteration";
                yield frame(`${stmt.def} ${reason}; keep it in place.`, 6, {
                    decision: "keep",
                    blocked,
                });
            }
        }
    }

    active = -1;
    yield frame(`No statement moved in pass ${pass}; the invariant set is stable.`, 7);
    yield frame(
        `Done: hoisted ${hoisted.size} of ${n} statement(s): ${
            [...hoisted]
                .sort((a, b) => a - b)
                .map((i) => body[i]?.def)
                .join(", ") || "none"
        }.`,
        8,
        { hoistedCount: hoisted.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a computation inside a loop never changes, recomputing it every iteration is wasted work. Hoist it. The subtlety is deciding what 'never changes' means: an operand defined before the loop is stable unless the loop itself writes it, and a value computed from stable operands becomes stable once it is hoisted. That makes invariance a least fixpoint rather than a single scan.",
        invariants: [
            "Every statement in the hoisted set has all of its uses available at the point it was hoisted.",
            "The available set only grows and contains no definition that the loop overwrites, except hoisted ones.",
            "A kept statement has at least one use that is neither stable nor hoisted.",
            "The order in which statements are hoisted is a valid preheader order: every use is defined before it.",
        ],
        correctness:
            "Treat the body as a do-while so it runs at least once. A hoisted statement is pure and non-trapping, and all of its operands hold the same values on every iteration by the invariant, so computing it once before the loop yields the same value the first iteration would, and every later iteration would recompute the same value. The available set is the least fixpoint of the rule 'stable if defined outside and not overwritten, or produced by a hoisted statement', so the pass hoists exactly the statements whose operands are stable, never more. When a pass hoists nothing, no remaining statement can ever become invariant, because the available set would not change in any future pass.",
        complexityRationale:
            "Each pass inspects every statement and every one of its uses. At most S statements can be hoisted, so at most S passes can change anything, giving O(passes * S * U) time in the worst case. The available set holds at most one entry per outside or hoisted definition, so the space is O(S + V).",
        uses: [
            "Moving address computations out of inner loops",
            "Hoisting constants and bounds in numerical kernels",
            "A groundwork pass before loop unrolling and strength reduction",
        ],
        references: [
            "A. Aho, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 10",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 13",
            "K. Cooper, L. Torczon, Engineering a Compiler, Chapter 9",
        ],
        workedExample:
            "With outside {x, k, i} and body t1 = k, t2 = t1 + x, i = i + 1, t3 = t2 + i, z = t3 + k, w = t2, the first pass hoists t1, then t2 and w. The counter i is never available because the loop defines it, so t3 and z stay inside. The second pass hoists nothing and the pass stops with three statements moved.",
    },
    id: "loop-invariant-code-motion",
    name: "Loop-Invariant Code Motion",
    category: "compilers",
    complexity: { time: "O(passes * S * U)", space: "O(S + V)" },
    defaultInput: { outside: DEFAULT_TASK.outside, body: DEFAULT_TASK.body },
    visualType: "grid",
    run,
    pseudocode: [
        "identify the loop body and the definitions available outside it",
        "available <- outside definitions not redefined in the loop",
        "repeat until no statement is invariant",
        "for each statement s in the body, in order",
        "if every use of s is available",
        "hoist s to the preheader and add its definition to available",
        "otherwise keep s in the loop",
        "until a full pass hoists nothing",
        "done: report the hoisted statements and the loop that remains",
    ],
};

export default module;

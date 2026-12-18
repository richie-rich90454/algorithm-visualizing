/**
 * lalr-lookahead.ts - LALR(1) lookahead construction by merging LR(1) states.
 *
 * A canonical LR(1) automaton tracks a lookahead with every item, which makes
 * it precise but large. LALR(1) observes that states with the same core (the
 * same productions and dot positions, ignoring lookaheads) behave alike, so it
 * merges each core group and unions the lookaheads inside it. The resulting
 * tables are much smaller than LR(1) and usually as powerful.
 *
 *   Time:  O(|G|·S²) for grammar size |G| and the number of item sets S
 *   Space: O(S·|G|) for the item sets and tables
 *
 * Grammar syntax: one production per line, written "A -> x y z".
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export const DEFAULT_GRAMMAR = ["S -> C C", "C -> c C", "C -> d"];
const ACCEPT = "$accept";

interface Production {
    lhs: string;
    rhs: string[];
}

interface Item {
    prod: number;
    dot: number;
    look: string;
}

function parseGrammar(lines: string[]): Production[] {
    const out: Production[] = [];
    for (const line of lines) {
        const [lhsRaw, rhsRaw] = line.split("->");
        if (lhsRaw === undefined || rhsRaw === undefined) continue;
        const lhs = lhsRaw.trim();
        if (lhs.length === 0) continue;
        const rhs = rhsRaw.trim() === "" ? [] : rhsRaw.trim().split(/\s+/);
        out.push({ lhs, rhs });
    }
    return out;
}

function itemKey(item: Item): string {
    return `${item.prod}:${item.dot}:${item.look}`;
}

function stateKey(items: Item[]): string {
    return items.map(itemKey).sort().join("|");
}

function coreKey(items: Item[]): string {
    return [...new Set(items.map((item) => `${item.prod}:${item.dot}`))].sort().join("|");
}

function itemText(item: Item, productions: Production[]): string {
    const prod = productions[item.prod];
    if (!prod) return "?";
    const before = prod.rhs.slice(0, item.dot).join(" ");
    const after = prod.rhs.slice(item.dot).join(" ");
    return `${prod.lhs} -> ${before}·${after}, ${item.look}`;
}

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label: label.length > 26 ? `${label.slice(0, 25)}…` : label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grammar?: string[] } | null) ?? {};
    const grammarLines = (
        Array.isArray(task.grammar) && task.grammar.length > 0
            ? task.grammar.map((line) => String(line))
            : DEFAULT_GRAMMAR
    )
        .slice(0, 20)
        .map((line) => line.slice(0, 200));

    const userProductions = parseGrammar(grammarLines);
    const productions: Production[] = [
        { lhs: ACCEPT, rhs: [userProductions[0]?.lhs ?? "S"] },
        ...userProductions,
    ];
    const nonterminals = new Set(productions.map((prod) => prod.lhs));
    const terminals = new Set<string>();
    for (const prod of productions)
        for (const sym of prod.rhs) if (!nonterminals.has(sym)) terminals.add(sym);

    let step = 0;
    let states: Item[][] = [];
    let mergedStates: Item[][] = [];
    let conflicts: string[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        entities: VisualEntity[],
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            stateCount: states.length,
            mergedCount: mergedStates.length,
            conflicts: conflicts.length,
            ...meta,
        },
    });

    const stateCells = (list: Item[][], highlight: number): VisualEntity[] => {
        const out: VisualEntity[] = [];
        list.forEach((items, s) => {
            items.forEach((item, k) => {
                const state: EntityState =
                    s === highlight ? "comparing" : s < highlight ? "sorted" : "idle";
                out.push(cell(s, k, itemText(item, productions), state));
            });
        });
        return out;
    };

    yield frame(
        "Augment the grammar with a new start production.",
        0,
        [cell(0, 0, `${ACCEPT} -> ${productions[0]?.rhs[0] ?? "S"}`, "active")],
        { productions: productions.map((prod) => `${prod.lhs} -> ${prod.rhs.join(" ")}`) },
    );
    step += 1;

    // FIRST sets and nullability.
    const first = new Map<string, Set<string>>();
    const nullable = new Set<string>();
    for (const terminal of terminals) first.set(terminal, new Set([terminal]));
    first.set("$", new Set(["$"]));
    for (const nt of nonterminals) first.set(nt, new Set());
    let changed = true;
    while (changed) {
        changed = false;
        for (const prod of productions) {
            const target = first.get(prod.lhs) as Set<string>;
            if (prod.rhs.length === 0) {
                if (!nullable.has(prod.lhs)) {
                    nullable.add(prod.lhs);
                    changed = true;
                }
                continue;
            }
            let allNullable = true;
            for (const sym of prod.rhs) {
                for (const t of first.get(sym) ?? []) {
                    if (!target.has(t)) {
                        target.add(t);
                        changed = true;
                    }
                }
                if (!nullable.has(sym)) {
                    allNullable = false;
                    break;
                }
            }
            if (allNullable && !nullable.has(prod.lhs)) {
                nullable.add(prod.lhs);
                changed = true;
            }
        }
    }

    const firstOfSequence = (seq: string[]): Set<string> => {
        const out = new Set<string>();
        for (const sym of seq) {
            for (const t of first.get(sym) ?? []) out.add(t);
            if (!nullable.has(sym)) return out;
        }
        return out;
    };

    const firstSummary = [...first.entries()]
        .filter(([sym]) => nonterminals.has(sym))
        .map(([sym, set]) => [sym, [...set].sort()] as [string, string[]])
        .sort((a, b) => a[0].localeCompare(b[0]));
    yield frame(
        `FIRST sets computed: ${firstSummary.map(([sym, set]) => `${sym}={${set.join(",")}}`).join(" ")}`,
        1,
        firstSummary.flatMap(([sym, set], row) =>
            set.map((t, col) => cell(row, col, `${sym}:${t}`, "sorted")),
        ),
        { first: Object.fromEntries(firstSummary) },
    );
    step += 1;

    const closure = (seed: Item[]): Item[] => {
        const result = new Map<string, Item>();
        const queue: Item[] = [];
        for (const item of seed) {
            if (!result.has(itemKey(item))) {
                result.set(itemKey(item), item);
                queue.push(item);
            }
        }
        while (queue.length > 0) {
            const item = queue.pop() as Item;
            const prod = productions[item.prod];
            if (!prod) continue;
            const sym = prod.rhs[item.dot];
            if (sym === undefined || !nonterminals.has(sym)) continue;
            const lookaheads = firstOfSequence([...prod.rhs.slice(item.dot + 1), item.look]);
            productions.forEach((candidate, index) => {
                if (candidate.lhs !== sym) return;
                for (const look of lookaheads) {
                    const next: Item = { prod: index, dot: 0, look };
                    if (!result.has(itemKey(next))) {
                        result.set(itemKey(next), next);
                        queue.push(next);
                    }
                }
            });
        }
        return [...result.values()].sort(
            (a, b) => a.prod - b.prod || a.dot - b.dot || a.look.localeCompare(b.look),
        );
    };

    const goto = (items: Item[], sym: string): Item[] => {
        const seed: Item[] = [];
        for (const item of items) {
            const prod = productions[item.prod];
            if (prod && prod.rhs[item.dot] === sym)
                seed.push({ prod: item.prod, dot: item.dot + 1, look: item.look });
        }
        return seed.length === 0 ? [] : closure(seed);
    };

    const stateIndex = new Map<string, number>();
    const transitions = new Map<number, Map<string, number>>();
    const start = closure([{ prod: 0, dot: 0, look: "$" }]);
    states.push(start);
    stateIndex.set(stateKey(start), 0);
    yield frame("Close the start item set.", 2, stateCells(states, 0));
    step += 1;

    const queue = [0];
    while (queue.length > 0) {
        const s = queue.shift() as number;
        const current = states[s] ?? [];
        const symbols = [
            ...new Set(
                current
                    .map((item) => productions[item.prod]?.rhs[item.dot])
                    .filter((sym): sym is string => sym !== undefined),
            ),
        ].sort();
        for (const sym of symbols) {
            const target = goto(current, sym);
            if (target.length === 0) continue;
            const key = stateKey(target);
            let targetIndex = stateIndex.get(key);
            yield frame(
                `Goto from I${s} on "${sym}" gives ${target.length} item(s).`,
                3,
                stateCells(states, s),
                {
                    from: s,
                    symbol: sym,
                    target: targetIndex ?? -1,
                },
            );
            step += 1;
            if (targetIndex === undefined) {
                targetIndex = states.length;
                states.push(target);
                stateIndex.set(key, targetIndex);
                queue.push(targetIndex);
                yield frame(
                    `Discover I${targetIndex} as a new item set.`,
                    4,
                    stateCells(states, targetIndex),
                    {
                        discovered: targetIndex,
                    },
                );
                step += 1;
            }
            const row = transitions.get(s) ?? new Map<string, number>();
            row.set(sym, targetIndex);
            transitions.set(s, row);
        }
    }

    // Merge states that share a core.
    const groups = new Map<string, number[]>();
    states.forEach((items, index) => {
        const key = coreKey(items);
        const group = groups.get(key) ?? [];
        group.push(index);
        groups.set(key, group);
    });

    const oldToNew: number[] = new Array(states.length).fill(0);
    const groupList = [...groups.values()];
    for (let newIndex = 0; newIndex < groupList.length; newIndex += 1) {
        const group = groupList[newIndex] as number[];
        for (const old of group) oldToNew[old] = newIndex;
        const looks = new Map<string, Set<string>>();
        for (const old of group) {
            for (const item of states[old] ?? []) {
                const key = `${item.prod}:${item.dot}`;
                const set = looks.get(key) ?? new Set<string>();
                set.add(item.look);
                looks.set(key, set);
            }
        }
        const merged: Item[] = [];
        for (const [key, set] of looks) {
            const [prod, dot] = key.split(":").map(Number);
            for (const look of [...set].sort())
                merged.push({ prod: prod ?? 0, dot: dot ?? 0, look });
        }
        merged.sort((a, b) => a.prod - b.prod || a.dot - b.dot || a.look.localeCompare(b.look));
        mergedStates.push(merged);
        yield frame(
            group.length > 1
                ? `States ${group.map((g) => `I${g}`).join(", ")} share a core; merge into J${newIndex}.`
                : `State I${group[0]} has a unique core; it becomes J${newIndex}.`,
            5,
            stateCells(mergedStates, newIndex),
        );
        step += 1;
        yield frame(
            `Union the lookaheads of the merged items in J${newIndex}.`,
            6,
            stateCells(mergedStates, newIndex),
            {
                lookaheads: merged.map((item) => item.look),
            },
        );
        step += 1;
    }

    // Rebuild transitions on the merged automaton.
    const mergedTransitions = new Map<number, Map<string, number>>();
    for (const [from, row] of transitions) {
        for (const [sym, to] of row) {
            const a = oldToNew[from] ?? 0;
            const b = oldToNew[to] ?? 0;
            const target = mergedTransitions.get(a) ?? new Map<string, number>();
            target.set(sym, b);
            mergedTransitions.set(a, target);
        }
    }

    // Build the action and goto table.
    const table = new Map<number, Map<string, string>>();
    conflicts = [];
    const setAction = (state: number, symbol: string, action: string): void => {
        const row = table.get(state) ?? new Map<string, string>();
        const existing = row.get(symbol);
        if (existing !== undefined && existing !== action) {
            conflicts.push(`J${state} on "${symbol}": ${existing} vs ${action}`);
            row.set(symbol, `${existing}/${action}`);
        } else {
            row.set(symbol, action);
        }
        table.set(state, row);
    };

    mergedStates.forEach((items, state) => {
        for (const item of items) {
            const prod = productions[item.prod];
            if (!prod) continue;
            if (item.dot < prod.rhs.length) {
                const sym = prod.rhs[item.dot] as string;
                if (terminals.has(sym)) {
                    const target = mergedTransitions.get(state)?.get(sym);
                    if (target !== undefined) setAction(state, sym, `s${target}`);
                }
            } else if (prod.lhs === ACCEPT) {
                setAction(state, "$", "acc");
            } else {
                setAction(state, item.look, `r${item.prod}`);
            }
        }
        for (const [sym, target] of mergedTransitions.get(state) ?? []) {
            if (nonterminals.has(sym)) setAction(state, sym, `g${target}`);
        }
    });

    const columns = [...terminals].sort();
    columns.push("$");
    columns.push(...[...nonterminals].sort());
    const tableCells: VisualEntity[] = [];
    mergedStates.forEach((_, row) => {
        columns.forEach((sym, col) => {
            const action = table.get(row)?.get(sym) ?? "·";
            const visual: EntityState = action.includes("/")
                ? "error"
                : action === "·"
                  ? "idle"
                  : "sorted";
            tableCells.push(cell(row, col, `${sym}: ${action}`, visual, action));
        });
    });

    yield frame(
        "Fill shift, reduce, goto, and accept actions from the merged items.",
        7,
        tableCells,
        {
            columns,
        },
    );
    step += 1;

    const tableObject: Record<string, Record<string, string>> = {};
    for (const [state, row] of table) tableObject[String(state)] = Object.fromEntries(row);
    yield frame(
        conflicts.length === 0
            ? `LALR(1) table complete: ${mergedStates.length} states, no conflicts.`
            : `LALR(1) table has ${conflicts.length} conflict(s): ${conflicts.join("; ")}`,
        8,
        tableCells,
        {
            columns,
            table: tableObject,
            productions: productions.map((prod) => `${prod.lhs} -> ${prod.rhs.join(" ")}`),
            conflictList: conflicts.slice(),
        },
    );
}

const module: AlgorithmModule = {
    id: "lalr-lookahead",
    name: "LALR(1) Lookaheads",
    category: "string",
    complexity: { time: "O(|G|·S²)", space: "O(S·|G|)" },
    defaultInput: { grammar: DEFAULT_GRAMMAR },
    visualType: "grid",
    run,
    pseudocode: [
        "augment the grammar with a new start production",
        "compute FIRST sets for every symbol",
        "close an item set by adding productions after the dot",
        "compute goto transitions between item sets",
        "repeat until no new item set appears",
        "merge item sets that share the same core",
        "union their lookaheads during the merge",
        "fill shift, reduce, goto, and accept actions from the merged items",
        "report conflicts or the finished table",
    ],
    education: {
        intuition:
            "An LR(1) item remembers not just how far a production is matched but also which terminal may follow. That precision multiplies states. Two states that differ only in those lookaheads have the same shape, so LALR merges them and keeps the union of their lookaheads, trading a little power for a much smaller table.",
        invariants: [
            "Every merged state contains exactly the items of its core group with unioned lookaheads.",
            "A shift action points at the merged image of the original transition target.",
            "Any conflict in the merged table comes from lookaheads that were distinct in some LR(1) state.",
        ],
        correctness:
            "Canonical LR(1) construction is correct by induction over transitions and closure. Merging states with identical cores never changes the shift or goto structure because those depend only on the core, and unioning lookaheads keeps every reduce action that any merged state could take. The table therefore accepts at least the language of the LR(1) parser, and conflicts arise exactly when two merged states wanted different actions on the same lookahead.",
        complexityRationale:
            "There are O(S) item sets, each holding O(|G|) items, and closure and goto scan them per transition. Merging groups the states in linear time, and building the table scans every item once. The dominant cost is the quadratic number of transitions considered, O(|G|·S²) in the worst case, with O(S·|G|) storage.",
        uses: [
            "Compiler front ends and parser generators such as yacc and bison",
            "Configuration and query language parsers",
            "Teaching the LR family of parsing algorithms",
        ],
        references: [
            "Knuth, 'On the Translation of Languages from Left to Right', 1965",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, 1986",
            "DeRemer and Pennello, 'Efficient Computation of LALR(1) Look-Ahead Sets', 1982",
        ],
        workedExample:
            "For S -> C C, C -> c C | d and input c d d, the parser shifts c, d, reduces C -> d, shifts d, reduces C -> d, then reduces C -> c C and finally S -> C C. The LALR table accepts because each reduce is paired with a lookahead that is valid in the merged state.",
    },
};

export default module;

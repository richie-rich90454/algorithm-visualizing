/**
 * chomsky-normal-form.ts – Chomsky Normal Form Conversion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chomsky normal form restricts every context-free rule to A -> B C (two
 * nonterminals) or A -> c (one terminal), with at most one start rule
 * S0 -> epsilon. The conversion is a pipeline: add a fresh start symbol,
 * find nullable variables and add the rules with nullable symbols deleted,
 * remove epsilon rules, remove unit rules A -> B by copying B's productions,
 * replace terminals inside long right-hand sides with helper nonterminals,
 * and finally split long right-hand sides into binary rules. Every step
 * preserves the generated language.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R^2 * L) – repeated unit closure over R rules of length L
 *   Space: O(R * L) for the grammar and its variants
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row shows the current rule list; the focused rule is YELLOW.
 *   - A newly added rule is PINK (highlight).
 *   - A rule about to be deleted is RED (error).
 *   - The finished grammar is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Nullable symbols are added by a fixed point, never guessed.
 *   - Unit rules are removed one at a time, so the closure terminates.
 *   - The final grammar has no epsilon rules except possibly S0 -> epsilon.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Rule {
    lhs: string;
    rhs: string[];
}

const EPSILON = "ε";

/** Display text for a rule. */
function ruleText(rule: Rule): string {
    return `${rule.lhs}->${rule.rhs.length === 0 ? EPSILON : rule.rhs.join("")}`;
}

/** True for symbols that name a nonterminal, including generated ones. */
function isNonterminal(symbol: string): boolean {
    return symbol.length > 1 || (symbol >= "A" && symbol <= "Z");
}

/** True when the grammar already contains this exact rule. */
function hasRule(rules: Rule[], lhs: string, rhs: string[]): boolean {
    return rules.some((rule) => rule.lhs === lhs && rule.rhs.length === rhs.length && rule.rhs.every((s, i) => s === rhs[i]));
}

/** A deterministic name that no rule uses yet. */
function fresh(base: string, rules: Rule[]): string {
    const used = new Set<string>();
    for (const rule of rules) {
        used.add(rule.lhs);
        for (const symbol of rule.rhs) {
            used.add(symbol);
        }
    }
    if (!used.has(base)) {
        return base;
    }
    let counter = 1;
    while (used.has(`${base}${counter}`)) {
        counter += 1;
    }
    return `${base}${counter}`;
}

/** Parse a compact grammar of the form "S -> AB | a". */
function parseGrammar(input: unknown): { start: string; rules: Rule[] } {
    const task = (input as { start?: string; rules?: string[] } | null) ?? {};
    const fallback: Rule[] = [
        { lhs: "S", rhs: ["A", "B", "C"] },
        { lhs: "S", rhs: ["a", "B"] },
        { lhs: "S", rhs: ["a"] },
        { lhs: "A", rhs: ["S"] },
        { lhs: "A", rhs: ["a"] },
        { lhs: "A", rhs: [] },
        { lhs: "B", rhs: ["b"] },
        { lhs: "B", rhs: ["C"] },
        { lhs: "C", rhs: ["c"] },
    ];
    const raw = Array.isArray(task.rules) ? task.rules.filter((line): line is string => typeof line === "string") : [];
    const parsed: Rule[] = [];
    for (const line of raw) {
        const arrow = line.indexOf("->");
        if (arrow < 0) {
            continue;
        }
        const lhs = line.slice(0, arrow).trim();
        if (lhs.length === 0) {
            continue;
        }
        for (const alternative of line.slice(arrow + 2).split("|")) {
            const text = alternative.trim();
            if (text === "" || text === EPSILON) {
                parsed.push({ lhs, rhs: [] });
            } else {
                const symbols = [...text.replace(/\s+/g, "")];
                if (symbols.length > 0) {
                    parsed.push({ lhs, rhs: symbols });
                }
            }
        }
    }
    const start = typeof task.start === "string" && task.start.length > 0 ? task.start : "S";
    const valid =
        parsed.length > 0 &&
        parsed.length <= 16 &&
        parsed.every((rule) => rule.rhs.length <= 8) &&
        parsed.some((rule) => rule.lhs === start);
    return valid ? { start, rules: parsed } : { start: "S", rules: fallback };
}

/**
 * Render the rule list as one row of characters.
 *
 * @param rules Current grammar.
 * @param focus Index of the focused rule, or -1.
 * @param focusState State used for the focused rule.
 * @returns Character entities.
 */
function renderRules(rules: Rule[], focus: number, focusState: EntityState): VisualEntity[] {
    const pieces: string[] = [];
    const states: EntityState[] = [];
    rules.forEach((rule, index) => {
        if (index > 0) {
            pieces.push("   ");
            states.push("idle", "idle", "idle");
        }
        const text = ruleText(rule);
        pieces.push(text);
        for (let k = 0; k < text.length; k += 1) {
            states.push(index === focus ? focusState : "idle");
        }
    });
    const joined = pieces.join("");
    return [...joined].map((char, index) => ({
        id: `char-rule-${index}`,
        type: "character" as const,
        label: char,
        value: char,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, char },
    }));
}

/**
 * The Chomsky normal form generator.
 *
 * @param input `{ start, rules }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const parsed = parseGrammar(input);
    let start = parsed.start;
    let rules: Rule[] = parsed.rules.map((rule) => ({ lhs: rule.lhs, rhs: [...rule.rhs] }));
    let step = 0;

    const frame = (
        focus: number,
        description: string,
        line: number,
        focusState: EntityState = "comparing",
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: renderRules(rules, focus, focusState),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            ruleCount: rules.length,
            start,
            grammar: rules.map(ruleText).join(" ; "),
            ...extra,
        },
    });

    yield frame(-1, `Convert a grammar with ${rules.length} rules to Chomsky normal form.`, 0);
    step += 1;

    if (rules.some((rule) => rule.rhs.includes(start))) {
        const newStart = fresh("S0", rules);
        rules = [{ lhs: newStart, rhs: [start] }, ...rules];
        yield frame(0, `The start symbol ${start} appears on a right-hand side, so add ${newStart} -> ${start}.`, 0, "highlight");
        start = newStart;
        step += 1;
    } else {
        yield frame(-1, `The start symbol ${start} never appears on a right-hand side, so no new start rule is needed.`, 0);
        step += 1;
    }

    const nullable = new Set<string>();
    let nullableChanged = true;
    while (nullableChanged) {
        nullableChanged = false;
        for (let index = 0; index < rules.length; index += 1) {
            const rule = rules[index];
            if (!rule || nullable.has(rule.lhs)) {
                continue;
            }
            if (rule.rhs.every((symbol) => nullable.has(symbol))) {
                nullable.add(rule.lhs);
                nullableChanged = true;
                yield frame(index, `${rule.lhs} derives the empty string, so it is nullable.`, 1, "highlight");
                step += 1;
            }
        }
    }
    if (nullable.size === 0) {
        yield frame(-1, "No variable derives the empty string.", 1);
        step += 1;
    }

    const variants: Rule[] = rules.map((rule) => ({ lhs: rule.lhs, rhs: [...rule.rhs] }));
    let variantCount = 0;
    for (const rule of rules) {
        const positions = rule.rhs
            .map((symbol, index) => (nullable.has(symbol) ? index : -1))
            .filter((index) => index >= 0);
        if (positions.length === 0) {
            continue;
        }
        for (let mask = 1; mask < 1 << positions.length; mask += 1) {
            const removed = new Set(positions.filter((_, k) => (mask & (1 << k)) !== 0));
            const rhs = rule.rhs.filter((_, index) => !removed.has(index));
            if (rhs.length === 0 || hasRule(variants, rule.lhs, rhs)) {
                continue;
            }
            variants.push({ lhs: rule.lhs, rhs });
            variantCount += 1;
            yield frame(variants.length - 1, `Deleting nullable symbols from ${ruleText(rule)} gives ${ruleText({ lhs: rule.lhs, rhs })}.`, 2, "highlight");
            step += 1;
        }
    }
    if (variantCount === 0) {
        yield frame(-1, "No rule contains a nullable symbol, so no variants are added.", 2);
        step += 1;
    }
    rules = variants;

    let keptEpsilon = false;
    for (let index = 0; index < rules.length; index += 1) {
        const rule = rules[index];
        if (!rule || rule.rhs.length > 0) {
            continue;
        }
        if (rule.lhs === start) {
            keptEpsilon = true;
            yield frame(index, `Keep ${ruleText(rule)} because it is the start rule's epsilon production.`, 3, "active");
            step += 1;
        } else {
            yield frame(index, `Remove the epsilon rule ${ruleText(rule)}.`, 3, "error");
            step += 1;
        }
    }
    rules = rules.filter((rule) => rule.rhs.length > 0 || rule.lhs === start);
    if (nullable.has(start) && !keptEpsilon) {
        rules.push({ lhs: start, rhs: [] });
        yield frame(rules.length - 1, `${start} is nullable, so keep ${start} -> epsilon.`, 3, "highlight");
        step += 1;
    }
    if (!keptEpsilon && !nullable.has(start)) {
        yield frame(-1, "No epsilon rule remains.", 3);
        step += 1;
    }

    let unitChanged = true;
    while (unitChanged) {
        unitChanged = false;
        for (let index = 0; index < rules.length; index += 1) {
            const rule = rules[index];
            if (!rule || rule.rhs.length !== 1) {
                continue;
            }
            const target = rule.rhs[0];
            if (target === undefined || !isNonterminal(target)) {
                continue;
            }
            const additions = rules.filter(
                (candidate) =>
                    candidate.lhs === target &&
                    !(candidate.rhs.length === 1 && isNonterminal(candidate.rhs[0] ?? "")),
            );
            rules.splice(index, 1);
            yield frame(-1, `Remove the unit rule ${ruleText(rule)}.`, 4, "error");
            step += 1;
            for (const addition of additions) {
                if (!hasRule(rules, rule.lhs, addition.rhs)) {
                    rules.push({ lhs: rule.lhs, rhs: [...addition.rhs] });
                    yield frame(
                        rules.length - 1,
                        `${rule.lhs} inherits ${ruleText({ lhs: rule.lhs, rhs: addition.rhs })}.`,
                        4,
                        "highlight",
                    );
                    step += 1;
                }
            }
            unitChanged = true;
            break;
        }
    }

    const terminalNames = new Map<string, string>();
    const lengthBeforeTerminals = rules.length;
    for (let index = 0; index < lengthBeforeTerminals; index += 1) {
        const rule = rules[index];
        if (!rule || rule.rhs.length < 2) {
            continue;
        }
        for (let position = 0; position < rule.rhs.length; position += 1) {
            const symbol = rule.rhs[position];
            if (symbol === undefined || isNonterminal(symbol)) {
                continue;
            }
            let name = terminalNames.get(symbol);
            if (name === undefined) {
                name = fresh(`T${symbol}`, rules);
                terminalNames.set(symbol, name);
                rules.push({ lhs: name, rhs: [symbol] });
                yield frame(rules.length - 1, `Introduce ${name} -> ${symbol} for the terminal ${symbol}.`, 5, "highlight");
                step += 1;
            }
            rule.rhs[position] = name;
            yield frame(index, `Replace ${symbol} in a long right-hand side of ${rule.lhs} with ${name}.`, 5);
            step += 1;
        }
    }
    if (terminalNames.size === 0) {
        yield frame(-1, "No terminal sits inside a right-hand side of length two or more.", 5);
        step += 1;
    }

    let index = 0;
    while (index < rules.length) {
        const rule = rules[index];
        if (!rule || rule.rhs.length <= 2) {
            index += 1;
            continue;
        }
        const first = rule.rhs[0] as string;
        const second = rule.rhs[1] as string;
        const rest = rule.rhs.slice(2);
        const name = fresh("N", rules);
        rules.push({ lhs: name, rhs: [first, second] });
        rule.rhs = [name, ...rest];
        yield frame(
            index,
            `Split ${first}${second}${rest.join("")} into ${name} -> ${first}${second} and ${rule.lhs} -> ${name}${rest.join("")}.`,
            6,
            "highlight",
        );
        step += 1;
    }

    yield frame(-1, "Every rule now has the form A -> BC or A -> c.", 7, "sorted", {
        cnfRules: rules.map((rule) => `${rule.lhs}->${rule.rhs.join(" ")}`),
    });
}

/** The Chomsky Normal Form module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Chomsky normal form makes every derivation binary or terminal. Long rules are split with helper symbols, terminals hiding inside long rules get their own one-letter rules, and the empty and unit rules are removed without changing the language.",
        invariants: [
            "Every transformation preserves the generated language.",
            "A variable is marked nullable only when it really derives the empty string.",
            "Unit rules are removed one at a time and never reintroduced.",
        ],
        correctness:
            "Adding S0 -> S does not change the language and protects it if S appears on a right-hand side. A nullable symbol can be deleted from any right-hand side, which is exactly what the epsilon variants record. Removing epsilon rules except the start's is safe because every use of an epsilon derivation is already represented by a variant. Unit rules A -> B only rename, so copying B's non-unit rules into A preserves derivations. Terminal helpers T_c -> c and binary splits are local rewrites that keep the same strings. Each phase ends with the language unchanged, so the final grammar is equivalent and satisfies the normal form.",
        complexityRationale:
            "There are R rules of bounded length L. The nullable fixed point and the unit closure each rescan the grammar at most R times, so time is O(R^2 * L) and space is O(R * L).",
        uses: [
            "Preparing a grammar for the CYK membership algorithm",
            "Proving closure properties of context-free languages",
            "Normalizing grammars in compiler front ends",
        ],
        references: [
            "Chomsky, On Certain Formal Properties of Grammars, Information and Control, 1959",
            "Hopcroft, Motwani, and Ullman, Introduction to Automata Theory, Languages, and Computation",
        ],
        workedExample:
            "For S -> A B C | a B | a, A -> S | a | epsilon, B -> b | C, C -> c, the pipeline removes A's epsilon, copies S's rules into A through the unit A -> S, introduces T_a -> a, and splits A B C into A N -> ... and N -> B C.",
    },
    id: "chomsky-normal-form",
    name: "Chomsky Normal Form",
    category: "string",
    complexity: { time: "O(R^2 * L)", space: "O(R * L)" },
    defaultInput: {
        start: "S",
        rules: ["S -> A B C | a B | a", "A -> S | a | ε", "B -> b | C", "C -> c"],
    },
    visualType: "text",
    run,
    pseudocode: [
        "start from the grammar and add a fresh start S0 -> S if S appears on a right-hand side",
        "find every nullable variable, one that derives the empty string",
        "for each rule, add the variants with nullable symbols deleted",
        "delete epsilon rules, keeping S0 -> epsilon only if S0 is nullable",
        "replace each unit rule A -> B by copying B's non-unit rules into A",
        "replace each terminal c inside a longer right-hand side by T_c -> c",
        "split each right-hand side of length 3 or more into binary rules",
        "done: every rule has the form A -> BC or A -> c",
    ],
};

export default module;

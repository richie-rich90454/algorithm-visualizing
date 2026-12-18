/**
 * markov-algorithm-string-rewriting.ts - Ordered string rewriting.
 *
 * A Markov algorithm is an ordered list of rules, each a pattern and a
 * replacement, optionally marked terminal. One step scans the rules from the
 * top, applies the first rule whose pattern occurs by replacing its leftmost
 * occurrence, and starts over from the top. A terminal rule stops the process,
 * and so does a pass where no rule applies.
 *
 *   Time:  O(r · n) per rewrite for r rules and n characters
 *   Space: O(n) for the working string
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

interface Rule {
    from: string;
    to: string;
    terminal: boolean;
}

function normalizeRules(raw: unknown): Rule[] {
    if (!Array.isArray(raw)) return [];
    const rules: Rule[] = [];
    for (const item of raw.slice(0, 20)) {
        const rule = (item ?? {}) as { from?: unknown; to?: unknown; terminal?: unknown };
        const from = typeof rule.from === "string" ? rule.from.slice(0, 100) : "";
        if (from.length === 0) continue;
        rules.push({
            from,
            to: typeof rule.to === "string" ? rule.to.slice(0, 100) : "",
            terminal: rule.terminal === true,
        });
    }
    return rules;
}

const WORK_LIMIT = 2000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; rules?: unknown } | null) ?? {};
    const defaultRules: Rule[] = [
        { from: "1+", to: "+1", terminal: false },
        { from: "+", to: "", terminal: true },
    ];
    const rules = normalizeRules(task.rules);
    const activeRules = rules.length > 0 ? rules : defaultRules;
    let text = (typeof task.text === "string" ? task.text : "111+11").slice(0, 400);

    let step = 0;
    let ruleIndex = -1;
    let replacedAt = -1;
    let replacedLength = 0;
    let rewrites = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: [...text].map((ch, index) => ({
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state: (index >= replacedAt && index < replacedAt + replacedLength
                ? "swapped"
                : index >= replacedAt && replacedAt >= 0
                  ? "sorted"
                  : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        })),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { text, ruleIndex, rewrites, ...meta },
    });

    yield frame(`Start with "${text}" and ${activeRules.length} ordered rule(s).`, 0, {
        rules: activeRules.map(
            (rule) => `${rule.from} -> ${rule.to}${rule.terminal ? " (terminal)" : ""}`,
        ),
    });
    step += 1;

    // Cap the rewrite count so a non-terminating rule set cannot hang the generator.
    let haltReason = "";
    while (rewrites < 500 && haltReason === "") {
        if (text.length > WORK_LIMIT) {
            haltReason = `work string exceeds ${WORK_LIMIT} characters`;
            break;
        }
        yield frame(`Scan the rules from the top for a pattern in "${text}".`, 1);
        step += 1;

        let chosen = -1;
        let at = -1;
        for (let index = 0; index < activeRules.length; index += 1) {
            const rule = activeRules[index] as Rule;
            const position = text.indexOf(rule.from);
            if (position >= 0) {
                chosen = index;
                at = position;
                break;
            }
        }

        if (chosen < 0) {
            ruleIndex = -1;
            haltReason = "no rule matches";
            break;
        }

        const rule = activeRules[chosen] as Rule;
        ruleIndex = chosen;
        yield frame(`Rule ${chosen} matches at position ${at}: "${rule.from}".`, 2, {
            position: at,
        });
        step += 1;

        text = text.slice(0, at) + rule.to + text.slice(at + rule.from.length);
        replacedAt = at;
        replacedLength = rule.to.length;
        rewrites += 1;
        yield frame(`Replace "${rule.from}" with "${rule.to}" to get "${text}".`, 3, {
            position: at,
        });
        step += 1;

        if (rule.terminal) {
            haltReason = `terminal rule ${chosen} applied`;
            yield frame(`Rule ${chosen} is terminal, so no further scans run.`, 4);
            step += 1;
        } else {
            yield frame(`Rule ${chosen} is not terminal, so restart the scan.`, 5);
            step += 1;
        }
    }

    yield frame(
        `Done after ${rewrites} rewrite(s): "${text}" (${haltReason || "rewrite cap reached"}).`,
        6,
        {
            halted: true,
            capped: haltReason === "",
        },
    );
}

const module: AlgorithmModule = {
    id: "markov-algorithm-string-rewriting",
    name: "Markov Algorithm",
    category: "string",
    complexity: { time: "O(r · n) per rewrite", space: "O(n)" },
    defaultInput: {
        text: "111+11",
        rules: [
            { from: "1+", to: "+1", terminal: false },
            { from: "+", to: "", terminal: true },
        ],
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with the input string and the ordered rule list",
        "scan the rules from first to last",
        "find the first rule whose pattern occurs in the string",
        "replace the leftmost occurrence of that pattern",
        "if the rule is terminal, stop",
        "otherwise repeat from the first rule",
        "done: no rule applies, return the string",
    ],
    education: {
        intuition:
            "Think of a Markov algorithm as a tiny, ordered find-and-replace machine. Each pass tries the rules in order and applies the first one that matches, always to the leftmost occurrence. A terminal rule acts as a stop instruction, and running out of matches halts the machine as well.",
        invariants: [
            "At most one rule is applied per pass, and it is the first matching rule in the list.",
            "The leftmost occurrence is replaced, so earlier text is fixed before later text is touched.",
            "A terminal rule or an unmatched pass ends the computation immediately.",
        ],
        correctness:
            "The interpreter always applies the transition the rule list defines, starting from the same string, so the sequence of strings is uniquely determined. When it stops, either a terminal rule was just applied or no rule matches, which are exactly the two halting conditions of a Markov algorithm. Hence the final string is the normal form computed by the algorithm, when one exists.",
        complexityRationale:
            "Each pass scans up to r rules and searches the string of length n for each, costing O(r·n); one rewrite happens per pass. Space is the current string plus the rule list, O(n). The rewrite cap bounds the work on rule sets that do not terminate.",
        uses: [
            "Teaching formal models of computation",
            "Specifying ordered normalization rules for text",
            "Prototyping small rewriting systems before writing a parser",
        ],
        references: [
            "Markov, The Theory of Algorithms, 1954",
            "Sipser, Introduction to the Theory of Computation, 3rd edition",
        ],
        workedExample:
            "Starting from 111+11 with rules 1+ -> +1 and + -> (terminal): the first rule moves the plus left one digit at a time until the string is +11111, then the terminal rule deletes the plus, leaving 11111.",
    },
};

export default module;

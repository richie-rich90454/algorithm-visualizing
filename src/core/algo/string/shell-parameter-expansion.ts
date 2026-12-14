/**
 * shell-parameter-expansion.ts - Expand POSIX-style ${...} parameter expressions.
 *
 * The scanner walks a template left to right. A plain character is copied, a
 * "$name" is replaced by its value, and "${...}" is parsed as a name followed
 * by an optional modifier: default and alternate values (:- - := = :+ + :? ?),
 * string length (#), prefix and suffix removal (# ## % %%), and substrings
 * (:offset:length). Alternative text is itself expanded, so expressions nest.
 *
 *   Time:  O(n * m) for a template of n characters and values of length m
 *   Space: O(n) for the output and the trace
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TraceEvent {
    line: number;
    cursor: number;
    description: string;
    meta: Record<string, number | string | boolean>;
}

interface Expansion {
    output: string;
    events: TraceEvent[];
    error: string | null;
    variables: Record<string, string>;
}

function globMatch(text: string, pattern: string): boolean {
    const memo = new Map<string, boolean>();
    const match = (i: number, j: number): boolean => {
        const key = `${i},${j}`;
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let answer: boolean;
        if (j === pattern.length) {
            answer = i === text.length;
        } else if (pattern[j] === "*") {
            answer = match(i, j + 1) || (i < text.length && match(i + 1, j));
        } else if (i < text.length && (pattern[j] === "?" || pattern[j] === text[i])) {
            answer = match(i + 1, j + 1);
        } else if (i < text.length && pattern[j] === "[") {
            const close = pattern.indexOf("]", j + 1);
            if (close < 0) {
                answer = text[i] === "[";
            } else {
                const body = pattern.slice(j + 1, close);
                const negated = body.startsWith("!") || body.startsWith("^");
                const content = negated ? body.slice(1) : body;
                let hit = false;
                for (let k = 0; k < content.length; k += 1) {
                    if (content[k + 1] === "-" && k + 2 < content.length) {
                        if ((text[i] as string) >= (content[k] as string) && (text[i] as string) <= (content[k + 2] as string)) hit = true;
                        k += 2;
                    } else if (content[k] === text[i]) {
                        hit = true;
                    }
                }
                answer = (negated ? !hit : hit) && match(i + 1, close + 1);
            }
        } else {
            answer = false;
        }
        memo.set(key, answer);
        return answer;
    };
    return match(0, 0);
}

function expandTemplate(template: string, variables: Map<string, string>, events: TraceEvent[], cursor: number): string {
    let output = "";
    let index = 0;
    while (index < template.length) {
        const ch = template[index] as string;
        if (ch === "\\" && template[index + 1] === "$") {
            output += "$";
            events.push({ line: 1, cursor, description: "An escaped dollar sign is copied literally.", meta: { index } });
            index += 2;
            continue;
        }
        if (ch !== "$") {
            output += ch;
            events.push({ line: 1, cursor, description: `Copy the ordinary character "${ch}".`, meta: { index } });
            index += 1;
            continue;
        }
        if (template[index + 1] === "$") {
            output += "$";
            events.push({ line: 2, cursor, description: "Double dollar becomes a literal dollar sign.", meta: { index } });
            index += 2;
            continue;
        }
        if (template[index + 1] === "{") {
            let depth = 1;
            let close = index + 2;
            while (close < template.length && depth > 0) {
                if (template[close] === "{") depth += 1;
                else if (template[close] === "}") depth -= 1;
                if (depth === 0) break;
                close += 1;
            }
            if (depth !== 0) {
                output += template.slice(index);
                events.push({ line: 2, cursor, description: "Unclosed brace: copy the rest literally.", meta: { index } });
                break;
            }
            const inner = template.slice(index + 2, close);
            events.push({ line: 2, cursor, description: `Read the braced expression \${${inner}}.`, meta: { index, expression: inner } });
            output += expandBraced(inner, variables, events, cursor);
            index = close + 1;
            continue;
        }
        const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(template.slice(index + 1));
        if (!nameMatch) {
            output += "$";
            events.push({ line: 2, cursor, description: "A lone dollar sign is copied.", meta: { index } });
            index += 1;
            continue;
        }
        const name = nameMatch[0];
        const value = variables.get(name) ?? "";
        events.push({ line: 2, cursor, description: `Read the variable name ${name}.`, meta: { index, name } });
        events.push({ line: 3, cursor, description: `Substitute ${name} = "${value}".`, meta: { index, name, value } });
        output += value;
        index += 1 + name.length;
    }
    return output;
}

function expandBraced(inner: string, variables: Map<string, string>, events: TraceEvent[], cursor: number): string {
    if (inner.startsWith("#")) {
        const name = inner.slice(1).trim();
        const value = variables.get(name) ?? "";
        events.push({ line: 4, cursor, description: `The modifier # asks for the length of ${name}.`, meta: { name, modifier: "#" } });
        return `${value.length}`;
    }

    const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(inner);
    if (!nameMatch) {
        events.push({ line: 4, cursor, description: `"${inner}" has no variable name, so it expands to nothing.`, meta: { expression: inner } });
        return "";
    }
    const name = nameMatch[0];
    const rest = inner.slice(name.length);
    const value = variables.get(name) ?? "";
    const defined = variables.has(name);
    events.push({ line: 4, cursor, description: `Name ${name} with modifier "${rest || "(none)"}".`, meta: { name, modifier: rest || "none" } });

    if (rest.length === 0) return value;

    const withColon = rest.startsWith(":");
    const operator = withColon
        ? rest.slice(0, 2)
        : rest.startsWith("##") ? "##" : rest.startsWith("%%") ? "%%" : rest.slice(0, 1);
    const word = rest.slice(operator.length);

    if (operator === ":-" || operator === ":=" || operator === ":+" || operator === ":?" || operator === "-" || operator === "=" || operator === "+" || operator === "?") {
        const hasValue = withColon ? value.length > 0 : defined;
        const useWord = operator === ":-" || operator === "-" || operator === ":=" || operator === "=" || operator === ":?" || operator === "?"
            ? !hasValue
            : hasValue;
        const expandedWord = useWord
            ? word.includes("$") ? expandTemplate(word, variables, events, cursor) : word
            : "";
        if (useWord && word.includes("$")) {
            events.push({ line: 8, cursor, description: `Expand the nested alternative "${word}" into "${expandedWord}".`, meta: { word, expandedWord } });
        }
        if (operator === ":-" || operator === "-") {
            const chosen = hasValue ? value : expandedWord;
            events.push({ line: 5, cursor, description: hasValue ? `Use the existing value "${value}".` : `Use the default "${expandedWord}".`, meta: { operator, value: chosen } });
            return chosen;
        }
        if (operator === ":=" || operator === "=") {
            if (!hasValue) variables.set(name, expandedWord);
            const chosen = hasValue ? value : expandedWord;
            events.push({ line: 5, cursor, description: hasValue ? `Keep the existing value "${value}".` : `Assign "${expandedWord}" to ${name}.`, meta: { operator, value: chosen } });
            return chosen;
        }
        if (operator === ":+" || operator === "+") {
            const chosen = hasValue ? expandedWord : "";
            events.push({ line: 5, cursor, description: hasValue ? `The name is set, so use "${expandedWord}".` : "The name is unset, so expand to nothing.", meta: { operator, value: chosen } });
            return chosen;
        }
        if (hasValue) {
            events.push({ line: 5, cursor, description: `The name is set, so the ? check passes.`, meta: { operator, value } });
            return value;
        }
        events.push({ line: 5, cursor, description: `The name is unset or empty: ${expandedWord || "error"}.`, meta: { operator, error: expandedWord || "parameter not set" } });
        return "";
    }

    if (operator === "##" || operator === "#") {
        const pattern = word.includes("$") ? expandTemplate(word, variables, events, cursor) : word;
        let result = value;
        if (operator === "#") {
            for (let length = 1; length <= value.length; length += 1) {
                if (globMatch(value.slice(0, length), pattern)) {
                    result = value.slice(length);
                    break;
                }
            }
        } else {
            for (let length = value.length; length >= 1; length -= 1) {
                if (globMatch(value.slice(0, length), pattern)) {
                    result = value.slice(length);
                    break;
                }
            }
        }
        events.push({ line: 6, cursor, description: `Remove the ${operator === "#" ? "shortest" : "longest"} prefix matching "${pattern}" from "${value}", leaving "${result}".`, meta: { operator, pattern, value: result } });
        return result;
    }

    if (operator === "%%" || operator === "%") {
        const pattern = word.includes("$") ? expandTemplate(word, variables, events, cursor) : word;
        let result = value;
        if (operator === "%") {
            for (let length = 1; length <= value.length; length += 1) {
                if (globMatch(value.slice(value.length - length), pattern)) {
                    result = value.slice(0, value.length - length);
                    break;
                }
            }
        } else {
            for (let length = value.length; length >= 1; length -= 1) {
                if (globMatch(value.slice(value.length - length), pattern)) {
                    result = value.slice(0, value.length - length);
                    break;
                }
            }
        }
        events.push({ line: 6, cursor, description: `Remove the ${operator === "%" ? "shortest" : "longest"} suffix matching "${pattern}" from "${value}", leaving "${result}".`, meta: { operator, pattern, value: result } });
        return result;
    }

    if (withColon) {
        const parts = rest.slice(1).split(":");
        const offset = Math.trunc(Number(parts[0] ?? 0)) || 0;
        const length = parts.length > 1 ? Math.trunc(Number(parts[1] ?? 0)) || 0 : undefined;
        const start = offset < 0 ? Math.max(0, value.length + offset) : Math.min(offset, value.length);
        const result = length === undefined ? value.slice(start) : value.slice(start, start + Math.max(0, length));
        events.push({ line: 7, cursor, description: `Take ${length === undefined ? "the tail" : `${length} character(s)`} from offset ${offset}: "${result}".`, meta: { operator: ":", offset, length: length ?? -1, value: result } });
        return result;
    }

    events.push({ line: 5, cursor, description: `Unknown modifier "${rest}": keep the value "${value}".`, meta: { operator: rest } });
    return value;
}

function expand(template: string, variables: Record<string, string>): Expansion {
    const store = new Map(Object.entries(variables));
    const events: TraceEvent[] = [];
    let error: string | null = null;
    const output = expandTemplate(template, store, events, 0);
    for (const event of events) {
        if (typeof event.meta["error"] === "string") error = event.meta["error"] as string;
    }
    return { output, events, error, variables: Object.fromEntries(store) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { template?: string; variables?: Record<string, string> } | null) ?? {};
    const template = typeof cfg.template === "string" && cfg.template.length > 0 ? cfg.template.slice(0, 80) : "${NAME:-${USER}} $USER ${FILE#*.} ${FILE:4:3} ${#USER}";
    const variables = cfg.variables && typeof cfg.variables === "object"
        ? Object.fromEntries(Object.entries(cfg.variables).map(([key, value]) => [key, String(value)]))
        : { USER: "Ada", FILE: "report.tar.gz" };
    const result = expand(template, variables);
    const chars = template.split("");
    let step = 0;

    const frame = (line: number, description: string, cursor: number, meta: Record<string, number | string | boolean> = {}): VisualFrame => {
        const entities: VisualEntity[] = chars.map((ch, index) => ({
            id: `ch-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state: (index === cursor ? "active" : index < cursor ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { template, ...meta },
        };
    };

    yield frame(0, `Scan "${template}" left to right.`, 0, { phase: "setup" });
    step += 1;

    for (const event of result.events) {
        yield frame(event.line, event.description, event.cursor, event.meta);
        step += 1;
    }

    yield frame(9, result.error ? `Stopped with an error: ${result.error}.` : `Done: "${result.output}".`, template.length, {
        variables: result.variables,
        output: result.output,
        error: result.error ?? "",
    });
}

const mod: AlgorithmModule = {
    id: "shell-parameter-expansion",
    name: "Shell Parameter Expansion",
    category: "string",
    complexity: { time: "O(n * m)", space: "O(n)" },
    defaultInput: { template: "${NAME:-${USER}} $USER ${FILE#*.} ${FILE:4:3} ${#USER}", variables: { USER: "Ada", FILE: "report.tar.gz" } },
    visualType: "text",
    run,
    pseudocode: [
        "scan the template from left to right",
        "copy ordinary characters to the output",
        "on a dollar sign, read a variable name or a braced expression",
        "without braces, substitute the variable value",
        "inside braces, read the name and an optional modifier",
        "for :-, :+, :=, and :?, choose the value or the alternative",
        "for # and %, strip the shortest or longest matching prefix or suffix",
        "for :offset:length, take a slice of the value",
        "expand any nested expression in the alternative text",
        "done: report the expanded text",
    ],
    education: {
        intuition:
            "Shells use ${...} to describe how a variable should be turned into text: fall back to a default, strip a prefix or suffix, take a slice, or measure its length. The scanner recognizes the grammar, resolves the variable, applies the modifier, and recursively expands any expression that appears inside the alternative text.",
        invariants: [
            "Characters outside a dollar expression are copied unchanged.",
            "An unset variable behaves as the empty string unless a modifier says otherwise.",
            "A colon operator treats an empty value as unset, while the bare operator only checks whether the name exists.",
            "Prefix and suffix removal only delete text that matches the glob pattern.",
        ],
        correctness:
            "The scanner consumes exactly one token per iteration, so it always makes progress. Braced expressions are matched with a depth counter, so nested braces are handled. Each modifier is a direct transcription of its shell meaning: the tests for set and nonempty decide which branch is taken, and the pattern loops try every possible prefix or suffix length, taking the first match for the shortest form and the last for the longest. Recursive expansion of the alternative text reuses the same scanner, so nesting is consistent.",
        complexityRationale:
            "Each template character is visited once at the top level. Pattern removal compares up to m prefixes or suffixes of a value of length m, and the glob matcher memoizes its states, so a value costs O(m^2) in the worst case. The output and the trace are linear in the template plus the substituted values.",
        uses: [
            "Writing portable shell scripts and configuration templates",
            "Explaining the difference between ${x:-y} and ${x-y}",
            "Implementing small templating engines",
        ],
        references: [
            "IEEE Std 1003.1, Shell Command Language, Section 2.6.2 Parameter Expansion",
            "Bash Reference Manual, Shell Parameter Expansion",
            "Kernighan and Pike, The Unix Programming Environment",
        ],
        workedExample:
            "With NAME=Ada and FILE=report.tar.gz, ${NAME:-anon} is Ada while ${MISSING:-anon} is anon. ${#NAME} is 3, ${FILE#*.} is tar.gz, ${FILE%%.*} is report, and ${FILE:7:3} is tar.",
    },
};

export default mod;

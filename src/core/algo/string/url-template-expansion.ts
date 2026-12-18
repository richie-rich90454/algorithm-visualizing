/**
 * url-template-expansion.ts – URI Template Expansion (RFC 6570)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A URI template mixes literal text with expressions such as {?q,page}. Each
 * expression has an optional operator that decides the prefix, the separator,
 * and whether values are named, plus variables that may carry a prefix (:3)
 * or an explode modifier (*). Expanding the template means copying literals,
 * encoding each value, joining the pieces, and appending the result.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every template character and value character is visited once
 *   Space: O(n) for the expanded output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The template is drawn as character boxes, followed by the output.
 *   - The literal or expression being expanded is YELLOW (comparing).
 *   - Copied literals and emitted output are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Unreserved characters are never percent-encoded.
 *   - The '+' and '#' operators keep reserved characters as they are.
 *   - An undefined variable expands to the empty string.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Operators recognized by this implementation. */
const OPERATORS = "+#./;?&";

/** Characters that may stay unencoded for reserved expansion. */
const RESERVED = ":/?#[]@!$&'()*+,;=";

/** A parsed variable specification such as `list*` or `name:3`. */
interface VariableSpec {
    name: string;
    prefix: number | null;
    explode: boolean;
}

/** Percent-encode a value, keeping reserved characters only when allowed. */
function encode(value: string, allowReserved: boolean): string {
    let output = "";
    for (const ch of value) {
        if (/[A-Za-z0-9\-._~]/.test(ch) || (allowReserved && RESERVED.includes(ch))) {
            output += ch;
        } else {
            for (const byte of new TextEncoder().encode(ch)) {
                output += `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
            }
        }
    }
    return output;
}

/** Normalize a variable value into a list of string items. */
function valueItems(value: unknown): string[] {
    if (Array.isArray(value)) return value.map((item) => String(item));
    if (value !== null && typeof value === "object") {
        return Object.entries(value as Record<string, unknown>).map(
            ([key, item]) => `${key},${item}`,
        );
    }
    return [value === undefined || value === null ? "" : String(value)];
}

/** Parse `name`, `name*`, or `name:3`. */
function parseSpec(spec: string): VariableSpec {
    let name = spec;
    let explode = false;
    let prefix: number | null = null;
    if (name.endsWith("*")) {
        explode = true;
        name = name.slice(0, -1);
    }
    const colon = name.indexOf(":");
    if (colon !== -1) {
        const parsed = Number(name.slice(colon + 1));
        prefix = Number.isFinite(parsed) ? parsed : null;
        name = name.slice(0, colon);
    }
    return { name, prefix, explode };
}

/** Expand one variable for the given operator. */
function expandValue(spec: VariableSpec, value: unknown, operator: string): string {
    const allowReserved = operator === "+" || operator === "#";
    const named = operator === ";" || operator === "?" || operator === "&";
    const separator =
        operator === "."
            ? "."
            : operator === "/"
              ? "/"
              : named
                ? operator === ";"
                    ? ";"
                    : "&"
                : ",";
    const encodeWithPrefix = (item: string): string =>
        encode(spec.prefix === null ? item : item.slice(0, spec.prefix), allowReserved);
    const items = valueItems(value).map(encodeWithPrefix);
    const entries =
        value !== null && typeof value === "object" && !Array.isArray(value)
            ? Object.entries(value as Record<string, unknown>).map(
                  ([key, item]) =>
                      [encode(key, allowReserved), encodeWithPrefix(String(item))] as const,
              )
            : null;

    if (named) {
        if (spec.explode && entries !== null)
            return entries.map(([key, item]) => `${key}=${item}`).join(separator);
        if (spec.explode && Array.isArray(value))
            return items.map((item) => `${spec.name}=${item}`).join(separator);
        const joined =
            entries !== null
                ? entries.map(([key, item]) => `${key},${item}`).join(",")
                : items.join(",");
        if (joined.length === 0) return operator === ";" ? spec.name : `${spec.name}=`;
        return `${spec.name}=${joined}`;
    }
    if (entries !== null)
        return entries
            .map(([key, item]) => (spec.explode ? `${key}=${item}` : `${key},${item}`))
            .join(spec.explode ? separator : ",");
    return spec.explode ? items.join(separator) : items.join(",");
}

/**
 * Build the character entities for the template and the output so far.
 *
 * @param template The URI template.
 * @param output The expanded text produced so far.
 * @param from First template character of the active span.
 * @param to One past the last template character of the active span.
 * @param done When true the whole template is painted as consumed.
 */
function makeView(
    template: string,
    output: string,
    from: number,
    to: number,
    done: boolean,
): VisualEntity[] {
    const display = `${template} => ${output}`;
    const outputStart = template.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < template.length) {
            if (done || index < from) state = "sorted";
            else if (index >= from && index < to) state = "comparing";
        } else if (index >= outputStart) {
            state = "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The URI template expander generator.
 *
 * @param input `{ template, vars }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { template?: string; vars?: Record<string, unknown> } | null) ?? {};
    const template =
        typeof task.template === "string" ? task.template : "/users{/id}{?fields,limit}";
    const vars =
        task.vars !== null && typeof task.vars === "object"
            ? task.vars
            : { id: "42", fields: ["name", "email"], limit: 10 };

    let output = "";
    let pos = 0;
    let step = 0;
    let active: { from: number; to: number } = { from: 0, to: 0 };

    const frame = (description: string, codeLineNumber: number, done = false): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(template, output, active.from, active.to, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { output, position: pos, template },
    });

    yield frame("Start with the template and an empty output.", 0);

    while (pos < template.length) {
        const open = template.indexOf("{", pos);
        const literalEnd = open === -1 ? template.length : open;
        const literal = template.slice(pos, literalEnd);
        active = { from: pos, to: literalEnd };
        output += literal;
        yield frame(
            literal.length > 0
                ? `Copy the literal "${literal}".`
                : "No literal text before the next expression.",
            1,
        );

        if (open === -1) break;
        const close = template.indexOf("}", open + 1);
        const end = close === -1 ? template.length : close;
        const body = template.slice(open + 1, end);
        active = { from: open, to: Math.min(end + 1, template.length) };

        const operator = OPERATORS.includes(body[0] ?? "") ? (body[0] ?? "") : "";
        const specs = (operator ? body.slice(1) : body)
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean);
        yield frame(
            `Read the operator "${operator || "none"}" and ${specs.length} variable(s).`,
            2,
        );

        const parts: string[] = [];
        for (const specText of specs) {
            const spec = parseSpec(specText);
            const value = vars[spec.name];
            yield frame(
                `Read "${spec.name}"${spec.explode ? " (explode)" : ""}${spec.prefix !== null ? ` (prefix ${spec.prefix})` : ""}.`,
                3,
            );
            const expanded = expandValue(spec, value, operator);
            parts.push(expanded);
            yield frame(`Encode "${spec.name}" as "${expanded}".`, 4);
        }

        const separator =
            operator === "."
                ? "."
                : operator === "/"
                  ? "/"
                  : operator === ";"
                    ? ";"
                    : operator === "?" || operator === "&"
                      ? "&"
                      : ",";
        const prefix = ["#", ".", "/", ";", "?", "&"].includes(operator) ? operator : "";
        const joined = parts.join(separator);
        const expression = joined.length === 0 ? "" : prefix + joined;
        yield frame(`Join the values with "${separator}" to get "${expression}".`, 5);

        output += expression;
        yield frame(`Append the expression result; output is now "${output}".`, 6);
        pos = end + 1;
        yield frame("Move to the next literal or expression.", 7);
    }

    yield frame(`Done: ${output}`, 8, true);
}

/** The URI template module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A URI template is a fill-in-the-blanks URL. Literal characters are copied unchanged, and each brace expression expands a list of variables using rules chosen by a one-character operator: how to prefix the result, what separator to use, and whether names are repeated.",
        invariants: [
            "The output so far is the expansion of the template prefix already processed.",
            "Unreserved characters are never percent-encoded.",
            "Every expression contributes exactly one prefix and one joined value list.",
        ],
        correctness:
            "The algorithm processes the template left to right. Literals are copied verbatim, and an expression is expanded by encoding each variable according to the operator and joining the pieces with that operator's separator. Since the rules are applied exactly once per expression and the cursor advances past each expression, the final output equals the RFC 6570 expansion of the template.",
        complexityRationale:
            "Each template character is inspected once, and each variable value is encoded once, so the work is proportional to the total input size. The output can be several times larger than the template when values are long, which gives linear space.",
        uses: [
            "Building API request URLs from parameter objects",
            "Client-side routing and link generation",
            "Describing HTTP endpoints in OpenAPI documents",
        ],
        references: [
            "Gregorio, Fielding, and Ho, RFC 6570: URI Template, 2012",
            "Berners-Lee, Fielding, and Masinter, RFC 3986: Uniform Resource Identifier (URI): Generic Syntax, 2005",
        ],
        workedExample:
            "With id = 42 and fields = [name, email], the template /users{/id}{?fields} expands to /users/42?fields=name,email because the '/' operator prefixes a slash and the '?' operator names the list.",
    },
    id: "url-template-expansion",
    name: "URI Template Expansion",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        template: "/users{/id}{?fields,limit}",
        vars: { id: "42", fields: ["name", "email"], limit: 10 },
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with the template and an empty output",
        "copy literal text up to the next '{'",
        "read the operator and the variable list",
        "for each variable, read its value and any prefix or explode modifier",
        "encode the value, keeping reserved characters for '+' and '#'",
        "join the expanded values with the operator's separator",
        "append the expression result to the output",
        "repeat until the template is exhausted",
        "done: return the expanded URL",
    ],
};

export default module;

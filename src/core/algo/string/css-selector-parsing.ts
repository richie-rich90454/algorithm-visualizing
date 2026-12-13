/**
 * css-selector-parsing.ts – Parse a CSS selector list.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A CSS selector is a comma-separated list of complex selectors. Each complex
 * selector is a chain of compound selectors joined by combinators: descendant
 * (whitespace), child (`>`), adjacent sibling (`+`), and general sibling (`~`).
 * A compound may contain a type or universal selector, an id, classes,
 * attribute tests, and pseudo-classes. This module parses the text into that
 * structure and computes the specificity triple (ids, classes, types) that
 * decides which rule wins.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters in the selector text
 *   Space: O(s) for s parsed selector components
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Selector characters are drawn as boxes.
 *   - The character being read is YELLOW (comparing).
 *   - Parsed text is GREEN (visited).
 *   - The current compound and specificity live in `meta`.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Attribute = { name: string; operator: string; value: string };

type Compound = {
    type: string | null;
    id: string | null;
    classes: string[];
    attributes: Attribute[];
    pseudos: string[];
};

type Complex = {
    compounds: Compound[];
    combinators: string[];
};

const DEFAULT_SELECTOR = "main#content > ul.items li:first-child, a[href^='https']";

const IDENT = /[A-Za-z_-][A-Za-z0-9_-]*/y;

function emptyCompound(): Compound {
    return { type: null, id: null, classes: [], attributes: [], pseudos: [] };
}

function readIdent(text: string, position: number): { value: string; next: number } {
    IDENT.lastIndex = position;
    const match = IDENT.exec(text);
    if (!match) return { value: "", next: position };
    return { value: match[0], next: position + match[0].length };
}

function isCombinator(ch: string): boolean {
    return ch === ">" || ch === "+" || ch === "~";
}

function specificity(selector: Complex): [number, number, number] {
    let ids = 0;
    let classes = 0;
    let types = 0;
    for (const compound of selector.compounds) {
        if (compound.id) ids += 1;
        classes += compound.classes.length + compound.attributes.length + compound.pseudos.length;
        if (compound.type && compound.type !== "*") types += 1;
    }
    return [ids, classes, types];
}

function describe(compound: Compound): string {
    const parts: string[] = [];
    parts.push(compound.type ?? "*");
    if (compound.id) parts.push(`#${compound.id}`);
    for (const cls of compound.classes) parts.push(`.${cls}`);
    for (const attr of compound.attributes)
        parts.push(`[${attr.name}${attr.operator}${attr.value}]`);
    for (const pseudo of compound.pseudos) parts.push(`:${pseudo}`);
    return parts.join("");
}

/** Serialize a complex selector back to text with its combinators. */
function formatSelector(selector: Complex): string {
    let out = "";
    selector.compounds.forEach((compound, index) => {
        if (index > 0) {
            const combinator = selector.combinators[index - 1] ?? " ";
            out += combinator === " " ? " " : ` ${combinator} `;
        }
        out += describe(compound);
    });
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { selector?: string } | null) ?? {};
    const text =
        typeof task.selector === "string" && task.selector.trim().length > 0
            ? task.selector
            : DEFAULT_SELECTOR;

    const selectors: Complex[] = [];
    let position = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | string[]> = {},
        active: number | null = null,
    ): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(text).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (active !== null && index === active) state = "comparing";
            else if (index < position) state = "visited";
            return { ...char, state };
        });
        const current = selectors[selectors.length - 1];
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                position,
                selectors: selectors.map((selector) => formatSelector(selector)),
                specificities: selectors.map((selector) => specificity(selector).join(",")),
                compound: current
                    ? describe(current.compounds[current.compounds.length - 1] ?? emptyCompound())
                    : "",
                ...extra,
            },
        };
    };

    yield frame("Start with the selector text and an empty selector list.", 0);
    step += 1;

    while (position < text.length) {
        while (position < text.length && /[\s,]/.test(text[position]!)) position += 1;
        if (position >= text.length) break;

        yield frame(`Start complex selector ${selectors.length + 1}.`, 1, {}, position);
        step += 1;

        const compounds: Compound[] = [];
        const combinators: string[] = [];
        let compound = emptyCompound();
        let started = false;

        while (position < text.length && text[position] !== ",") {
            const ch = text[position]!;

            if (/\s/.test(ch) || isCombinator(ch)) {
                if (started) {
                    compounds.push(compound);
                    started = false;
                }
                let combinator = " ";
                while (position < text.length && /\s/.test(text[position]!)) position += 1;
                if (position < text.length && isCombinator(text[position]!)) {
                    combinator = text[position]!;
                    position += 1;
                }
                if (compounds.length > 0) {
                    combinators.push(combinator);
                    yield frame(
                        `Combinator "${combinator}" joins the next compound.`,
                        5,
                        { combinator },
                        position,
                    );
                    step += 1;
                }
                while (position < text.length && /\s/.test(text[position]!)) position += 1;
                yield frame("Skip whitespace before the next compound.", 6, {}, position);
                step += 1;
                compound = emptyCompound();
                if (position < text.length && text[position] !== ",") {
                    yield frame("Start a new compound selector.", 2, {}, position);
                    step += 1;
                }
                continue;
            }

            if (!started) {
                started = true;
                const ident = readIdent(text, position);
                if (ch === "*") {
                    compound.type = "*";
                    position += 1;
                } else if (ident.value) {
                    compound.type = ident.value;
                    position = ident.next;
                }
                yield frame(
                    compound.type
                        ? `Type selector ${compound.type}.`
                        : "No type selector in this compound.",
                    3,
                    {},
                    position - 1,
                );
                step += 1;
                continue;
            }

            if (ch === "#") {
                const ident = readIdent(text, position + 1);
                compound.id = ident.value;
                position = ident.next;
                yield frame(`Id selector #${ident.value}.`, 4, {}, position - 1);
                step += 1;
            } else if (ch === ".") {
                const ident = readIdent(text, position + 1);
                compound.classes.push(ident.value);
                position = ident.next;
                yield frame(`Class selector .${ident.value}.`, 4, {}, position - 1);
                step += 1;
            } else if (ch === "[") {
                let cursor = position + 1;
                const name = readIdent(text, cursor);
                cursor = name.next;
                let operator = "";
                if (text[cursor] === "=") {
                    operator = "=";
                    cursor += 1;
                } else if (
                    text[cursor] &&
                    "~|^$*".includes(text[cursor]!) &&
                    text[cursor + 1] === "="
                ) {
                    operator = `${text[cursor]}=`;
                    cursor += 2;
                }
                let value = "";
                const quote = text[cursor];
                if (quote === "'" || quote === '"') {
                    cursor += 1;
                    while (cursor < text.length && text[cursor] !== quote) {
                        value += text[cursor];
                        cursor += 1;
                    }
                    cursor += 1;
                } else {
                    const raw = readIdent(text, cursor);
                    value = raw.value;
                    cursor = raw.next;
                }
                while (cursor < text.length && text[cursor] !== "]") cursor += 1;
                position = Math.min(cursor + 1, text.length);
                compound.attributes.push({ name: name.value, operator, value });
                yield frame(
                    `Attribute test [${name.value}${operator}${value}].`,
                    4,
                    {},
                    position - 1,
                );
                step += 1;
            } else if (ch === ":") {
                const ident = readIdent(text, position + 1);
                let cursor = ident.next;
                let pseudo = ident.value;
                if (text[cursor] === "(") {
                    let depth = 1;
                    const start = cursor + 1;
                    cursor += 1;
                    while (cursor < text.length && depth > 0) {
                        if (text[cursor] === "(") depth += 1;
                        if (text[cursor] === ")") depth -= 1;
                        cursor += 1;
                    }
                    pseudo += `(${text.slice(start, cursor - 1)})`;
                }
                compound.pseudos.push(pseudo);
                position = cursor;
                yield frame(`Pseudo-class :${pseudo}.`, 4, {}, position - 1);
                step += 1;
            } else {
                position += 1;
            }
        }

        if (started) compounds.push(compound);
        if (compounds.length > 0) {
            selectors.push({ compounds, combinators });
            yield frame(`Finish complex selector ${selectors.length}.`, 7);
            step += 1;
            const triple = specificity(selectors[selectors.length - 1]!);
            yield frame(`Specificity is (${triple.join(", ")}).`, 8, {
                specificity: triple.join(","),
            });
            step += 1;
        }
        if (text[position] === ",") position += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCharacters(text).map((char) => ({ ...char, state: "sorted" as EntityState })),
        edges: [],
        description: `Done: ${selectors.length} complex selector${selectors.length === 1 ? "" : "s"} parsed.`,
        codeLineNumber: 9,
        layout: "text",
        meta: {
            selectors: selectors.map((selector) => formatSelector(selector)),
            specificities: selectors.map((selector) => specificity(selector).join(",")),
            count: selectors.length,
        },
    };
}

const module: AlgorithmModule = {
    id: "css-selector-parsing",
    name: "CSS Selector Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(s)" },
    defaultInput: { selector: DEFAULT_SELECTOR },
    visualType: "text",
    run,
    pseudocode: [
        "start with the selector text and an empty selector list",
        "split the text into comma-separated complex selectors",
        "for each complex selector, start a new compound",
        "read an optional type selector or universal *",
        "read #id, .class, [attribute], and :pseudo parts into the compound",
        "when whitespace, >, +, or ~ appears, record the combinator",
        "skip whitespace and continue with the next compound",
        "append the finished complex selector to the list",
        "compute specificity (ids, classes, types) for each selector",
        "done: return the parsed selector list with specificities",
    ],
    education: {
        intuition:
            "A selector is read left to right as a chain of tests. Each compound narrows the set of elements, and the combinator between compounds says where the next match must be relative to the previous one: a descendant, a child, or a sibling. Specificity is a compact score that lets the browser break ties when two rules target the same element.",
        invariants: [
            "Every compound in a complex selector contains at least one simple selector.",
            "The number of combinators is one less than the number of compounds.",
            "Specificity counts each id, class-like test, and type exactly once per occurrence.",
            "Parsing never moves backward through the selector text.",
        ],
        correctness:
            "The scanner consumes one component at a time and advances the cursor by exactly the characters it recognized, so components cannot overlap or be skipped. Combinators are recorded only after a compound has been completed, which keeps the chain aligned. Specificity follows the CSS cascade definition: ids weigh most, then classes, attributes, and pseudo-classes, then types and pseudo-elements.",
        complexityRationale:
            "Each character is examined a constant number of times and the cursor only moves forward, so time is linear. The parsed structure stores one entry per simple selector, so space is proportional to the number of components.",
        uses: [
            "Query engines such as document.querySelectorAll",
            "CSS-in-JS tooling and style linters",
            "Scraping libraries that locate elements by selector",
            "Computing cascade order in a browser engine",
        ],
        references: [
            "W3C, Selectors Level 4",
            "MDN Web Docs, CSS Selectors and Specificity",
            "Mozilla, Web Platform Tests for selector parsing",
        ],
        workedExample:
            'For "ul.items li:first-child" the parser builds two compounds, ul.items and li:first-child, joined by a descendant combinator. Specificity is (0, 2, 2): one class plus one pseudo-class, and two types.',
    },
};

export default module;

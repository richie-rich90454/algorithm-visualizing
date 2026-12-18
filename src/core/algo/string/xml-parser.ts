/**
 * xml-parser.ts - Recursive descent XML parser.
 *
 * An XML document is a tree of elements, each with a name, attributes, and
 * mixed content of text, entities, comments, CDATA, and child elements. The
 * parser reads one element at a time: it consumes the open tag, recurses on
 * children until the matching close tag, and decodes entities as it goes.
 *
 *   Time:  O(n) for n characters
 *   Space: O(d) for the nesting depth d
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Task = { text?: string };

const DEFAULT_TEXT = '<root id="1"><item>Hello</item><item>World &amp; more</item><empty/></root>';

interface XmlNode {
    name: string;
    attributes: Array<[string, string]>;
    children: XmlNode[];
    text: string;
}

interface Event {
    line: number;
    description: string;
    pos: number;
    depth: number;
    kind: string;
}

function codePointToString(codePoint: number): string | null {
    if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff) return null;
    if (codePoint >= 0xd800 && codePoint <= 0xdfff) return null;
    return String.fromCodePoint(codePoint);
}

function structureOf(node: XmlNode): MetaValue {
    const attributes: { [key: string]: MetaValue } = {};
    for (const [name, value] of node.attributes) attributes[name] = value;
    return {
        name: node.name,
        attributes,
        text: node.text,
        children: node.children.map(structureOf),
    };
}

function parse(text: string): {
    events: Event[];
    root: XmlNode | null;
    elements: number;
    errorAt: number;
} {
    const events: Event[] = [];
    let pos = 0;
    let depth = 0;
    let elements = 0;
    let errorAt = -1;

    const record = (
        line: number,
        description: string,
        at: number,
        level: number,
        kind: string,
    ): void => {
        events.push({ line, description, pos: at, depth: level, kind });
    };

    const fail = (message: string, at: number, level: number): null => {
        if (errorAt < 0) errorAt = at;
        record(7, message, at, level, "error");
        return null;
    };

    const skipSpace = (): void => {
        while (pos < text.length && /\s/.test(text[pos] as string)) pos += 1;
    };

    /** Skip comments, processing instructions, and (before the root) a DOCTYPE. */
    const skipMisc = (allowDoctype: boolean): boolean => {
        for (;;) {
            skipSpace();
            if (text.startsWith("<!--", pos)) {
                const end = text.indexOf("-->", pos + 4);
                if (end < 0) {
                    fail("Comment is never closed.", pos, 0);
                    return false;
                }
                pos = end + 3;
            } else if (text.startsWith("<?", pos)) {
                const end = text.indexOf("?>", pos + 2);
                if (end < 0) {
                    fail("Processing instruction is never closed.", pos, 0);
                    return false;
                }
                pos = end + 2;
            } else if (allowDoctype && text.startsWith("<!DOCTYPE", pos)) {
                const end = text.indexOf(">", pos);
                if (end < 0) {
                    fail("DOCTYPE is never closed.", pos, 0);
                    return false;
                }
                pos = end + 1;
            } else {
                return true;
            }
        }
    };

    const readName = (): string => {
        const match = /^[A-Za-z_:][A-Za-z0-9_.:-]*/.exec(text.slice(pos));
        if (match === null) return "";
        pos += match[0].length;
        return match[0];
    };

    const readEntity = (level: number): string | null => {
        const start = pos;
        const semicolon = text.indexOf(";", pos);
        if (semicolon < 0) return fail("Entity is missing its closing semicolon.", start, level);
        const body = text.slice(pos + 1, semicolon);
        let value: string | null = null;
        if (body === "amp") value = "&";
        else if (body === "lt") value = "<";
        else if (body === "gt") value = ">";
        else if (body === "quot") value = '"';
        else if (body === "apos") value = "'";
        else if (/^#x[0-9a-fA-F]+$/.test(body))
            value = codePointToString(parseInt(body.slice(2), 16));
        else if (/^#[0-9]+$/.test(body)) value = codePointToString(parseInt(body.slice(1), 10));
        if (value === null) return fail(`Unknown or invalid entity &${body};.`, start, level);
        pos = semicolon + 1;
        record(6, `Decode entity &${body}; to "${value}".`, start, level, "entity");
        return value;
    };

    const readText = (level: number): string => {
        let out = "";
        while (pos < text.length && text[pos] !== "<") {
            if (text[pos] === "&") {
                const value = readEntity(level);
                if (value === null) return out;
                out += value;
            } else {
                out += text[pos] as string;
                pos += 1;
            }
        }
        return out;
    };

    const readQuoted = (level: number): string | null => {
        const quote = text[pos];
        if (quote !== '"' && quote !== "'")
            return fail("Attribute value must be quoted.", pos, level);
        pos += 1;
        let out = "";
        while (pos < text.length && text[pos] !== quote) {
            if (text[pos] === "&") {
                const value = readEntity(level);
                if (value === null) return null;
                out += value;
            } else {
                out += text[pos] as string;
                pos += 1;
            }
        }
        if (pos >= text.length)
            return fail("Attribute value is missing its closing quote.", pos, level);
        pos += 1;
        return out;
    };

    const parseElement = (level: number): XmlNode | null => {
        if (text[pos] !== "<") return fail("Expected '<' to start an element.", pos, level);
        const openAt = pos;
        pos += 1;
        const name = readName();
        if (name === "") return fail("Expected an element name after '<'.", pos, level);
        record(1, `Open element <${name}>.`, openAt, level, "open");

        const attributes: Array<[string, string]> = [];
        for (;;) {
            skipSpace();
            if (text.startsWith("/>", pos) || text[pos] === ">") break;
            const attrAt = pos;
            const attrName = readName();
            if (attrName === "")
                return fail("Expected an attribute name or the end of the tag.", pos, level);
            skipSpace();
            if (text[pos] !== "=") return fail(`Attribute ${attrName} is missing '='.`, pos, level);
            pos += 1;
            skipSpace();
            const value = readQuoted(level);
            if (value === null) return null;
            attributes.push([attrName, value]);
            record(2, `Attribute ${attrName}="${value}".`, attrAt, level, "attribute");
        }

        const node: XmlNode = { name, attributes, children: [], text: "" };
        elements += 1;

        if (text.startsWith("/>", pos)) {
            pos += 2;
            record(3, `<${name}/> is self-closing.`, openAt, level, "self-close");
            return node;
        }
        if (text[pos] !== ">") return fail(`Expected '>' to end the tag <${name}>.`, pos, level);
        pos += 1;
        record(4, `Parse the content of <${name}>.`, pos, level, "content");

        for (;;) {
            if (pos >= text.length) return fail(`Element <${name}> is never closed.`, pos, level);
            if (text.startsWith("</", pos)) break;
            if (text.startsWith("<!--", pos)) {
                const end = text.indexOf("-->", pos + 4);
                if (end < 0) return fail("Comment is never closed.", pos, level);
                pos = end + 3;
                continue;
            }
            if (text.startsWith("<![CDATA[", pos)) {
                const end = text.indexOf("]]>", pos + 9);
                if (end < 0) return fail("CDATA section is never closed.", pos, level);
                node.text += text.slice(pos + 9, end);
                pos = end + 3;
                continue;
            }
            if (text.startsWith("<?", pos)) {
                const end = text.indexOf("?>", pos + 2);
                if (end < 0) return fail("Processing instruction is never closed.", pos, level);
                pos = end + 2;
                continue;
            }
            if (text[pos] === "<") {
                const child = parseElement(level + 1);
                if (child === null) return node;
                node.children.push(child);
                continue;
            }
            node.text += readText(level);
            if (errorAt >= 0) return node;
        }

        const closeAt = pos;
        pos += 2;
        const closeName = readName();
        if (closeName !== name) {
            return fail(`Close tag </${closeName}> does not match <${name}>.`, closeAt, level);
        }
        skipSpace();
        if (text[pos] !== ">") return fail("Expected '>' after the close tag.", pos, level);
        pos += 1;
        record(5, `Close element </${name}>.`, closeAt, level, "close");
        return node;
    };

    skipSpace();
    if (!skipMisc(true)) return { events, root: null, elements, errorAt };
    const root = parseElement(0);
    if (root !== null) {
        if (!skipMisc(false)) return { events, root, elements, errorAt };
        if (pos !== text.length) fail("Trailing characters after the root element.", pos, 0);
        else record(7, "No structural error: the document is well formed.", pos, 0, "check");
    }
    return { events, root, elements, errorAt };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const text = typeof task.text === "string" ? task.text : DEFAULT_TEXT;
    const outcome = parse(text);

    let step = 0;
    const frame = (
        pos: number,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        error = false,
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < pos && i < text.length; i += 1) states.set(i, "sorted");
        if (pos < text.length && pos >= 0) states.set(pos, error ? "error" : "comparing");
        const entities = makeCharacters(text).map((entity) => {
            const index = Number(entity.metadata["index"]);
            return { ...entity, state: states.get(index) ?? "idle" };
        });
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { length: text.length, pos, ...extra },
        };
        step += 1;
        return result;
    };

    yield frame(0, `Parse an XML document of ${text.length} character(s).`, 0);

    for (const event of outcome.events) {
        yield frame(
            event.pos,
            event.description,
            event.line,
            {
                depth: event.depth,
                kind: event.kind,
                errorAt: outcome.errorAt,
            },
            event.kind === "error",
        );
    }

    yield frame(
        text.length,
        outcome.errorAt < 0
            ? `Done: parsed ${outcome.elements} element(s), root <${outcome.root?.name ?? ""}>.`
            : `Done with an error at position ${outcome.errorAt}.`,
        8,
        {
            errorAt: outcome.errorAt,
            elements: outcome.elements,
            structure: outcome.root === null ? null : structureOf(outcome.root),
            valid: outcome.errorAt < 0,
        },
    );
}

const module: AlgorithmModule = {
    id: "xml-parser",
    name: "XML Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "start at position 0 and skip leading whitespace",
        "expect '<' and read the element name",
        "read attributes name=\"value\" until '>' or '/>'",
        "if self-closing, finish the element",
        "otherwise parse content: text, entities, comments, CDATA, or child elements",
        "on '<name' recurse for a child; on '</name>' close the current element",
        "decode entities in text (&amp;, &#65;, ...)",
        "report an error if a tag is mismatched, unclosed, or malformed",
        "done: return the root element tree",
    ],
    education: {
        intuition:
            "XML is a balanced bracket language with names: an open tag may carry attributes, then content follows, then a matching close tag or a self-closing slash. Recursive descent mirrors that shape with one function for elements and small helpers for attributes, text, entities, comments, and CDATA.",
        invariants: [
            "Every recursive call returns an element whose close tag has been consumed.",
            "The parser position never moves backward, and text outside the current element is untouched.",
            "The first error position is recorded once and the partial tree is still returned.",
        ],
        correctness:
            "The element parser consumes a complete open tag, recurses until it sees the matching close tag, and verifies the name on that close tag. Attributes and entities are decoded by their own helpers, each of which validates its delimiters. Because every construct consumes exactly the characters it recognizes and the root check rejects trailing input, a successful parse is exactly a well-formed document, and a failed one stops at the first malformed construct.",
        complexityRationale:
            "Each character is inspected a constant number of times by the tag, text, and entity readers, so the total work is linear. The recursion stack and the partially built elements are bounded by the nesting depth, giving O(d) auxiliary space.",
        uses: [
            "Reading configuration, SVG, RSS, and SOAP documents",
            "Building a DOM for query tools",
            "Teaching recursive descent on a balanced grammar",
        ],
        references: [
            "Bray, Paoli, Sperberg-McQueen, Maler, and Yergeau, Extensible Markup Language (XML) 1.0, W3C, 2008",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 4",
        ],
        workedExample:
            'For <root id="1"><item>Hello</item><empty/></root>, the root opens with one attribute id=1, then contains an item whose text is Hello and an empty self-closing element. Every open tag is matched by its close tag, so the parser returns the root with two children.',
    },
};

export default module;

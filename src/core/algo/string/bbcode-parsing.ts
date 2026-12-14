import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const TAGS: Record<string, string> = {
    b: "b",
    i: "i",
    u: "u",
    s: "s",
    quote: "blockquote",
    code: "code",
    url: "a",
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "[b]Hello[/b] [i]world[/i]";

    let step = 0;
    let output = "";
    const stack: string[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        index: number,
        end: number,
        stackState: EntityState = "idle",
    ): VisualFrame => {
        const inputEntities: VisualEntity[] = makeCharacters(text, "in").map((entity, position) => ({
            ...entity,
            state:
                position >= index && position <= end
                    ? "comparing"
                    : position < index
                      ? "sorted"
                      : "idle",
        }));
        const outputEntities: VisualEntity[] = makeCharacters(output, "out").map((entity) => ({
            ...entity,
            state: "sorted" as EntityState,
        }));
        return {
            stepNumber: step++,
            entities: [...inputEntities, ...outputEntities],
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { input: text, output, stackDepth: stack.length, stack: stack.join(","), token: stackState },
        };
    };

    yield frame(`Start with an empty output and an empty tag stack for "${text}".`, 0, 0, -1);

    let index = 0;
    while (index < text.length) {
        yield frame(`Scan from index ${index} for the next tag or text run.`, 1, index, index);

        const open = text.indexOf("[", index);
        if (open === -1) {
            const chunk = text.slice(index);
            output += chunk;
            yield frame(`Copy the trailing text "${chunk}" unchanged.`, 4, index, text.length - 1);
            break;
        }
        if (open > index) {
            const chunk = text.slice(index, open);
            output += chunk;
            yield frame(`Copy text "${chunk}" unchanged.`, 4, index, open - 1);
            index = open;
        }

        const close = text.indexOf("]", open + 1);
        if (close === -1) {
            const chunk = text.slice(open);
            output += chunk;
            yield frame(`No closing bracket, so copy "${chunk}" as text.`, 4, open, text.length - 1);
            break;
        }

        const content = text.slice(open + 1, close);
        if (content.startsWith("/")) {
            const name = content.slice(1).toLowerCase();
            const top = stack[stack.length - 1];
            if (top === name) {
                stack.pop();
            }
            const html = TAGS[name] ?? name;
            output += `</${html}>`;
            yield frame(
                top === name
                    ? `Closing [/${name}]: pop the stack and emit </${html}>.`
                    : `Closing [/${name}] without a matching open tag; emit </${html}> anyway.`,
                3,
                open,
                close,
                "swapped",
            );
        } else {
            const equals = content.indexOf("=");
            const name = (equals === -1 ? content : content.slice(0, equals)).toLowerCase();
            const value = equals === -1 ? "" : content.slice(equals + 1);
            stack.push(name);
            const html = TAGS[name] ?? name;
            const attribute = name === "url" ? "href" : "value";
            output += value ? `<${html} ${attribute}="${value}">` : `<${html}>`;
            yield frame(
                value
                    ? `Opening [${name}=${value}]: push it and emit <${html} ${attribute}="${value}">.`
                    : `Opening [${name}]: push it and emit <${html}>.`,
                2,
                open,
                close,
                "active",
            );
        }
        index = close + 1;
    }

    yield frame(
        stack.length === 0
            ? `Done: every tag closed; the output is ${output}.`
            : `Done: ${stack.length} tag(s) left open; the output is ${output}.`,
        5,
        text.length,
        text.length,
        stack.length === 0 ? "sorted" : "error",
    );
}

const module: AlgorithmModule = {
    id: "bbcode-parsing",
    name: "BBCode Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "[b]Hello[/b] [i]world[/i]" },
    visualType: "text",
    run,
    pseudocode: [
        "start with an empty output and an empty tag stack",
        "scan the input for the next tag or text run",
        "on an opening tag, push it and emit the opening element",
        "on a closing tag, pop the stack and emit the closing element",
        "copy plain text through unchanged",
        "done: the stack is empty and the output is complete",
    ],
    education: {
        intuition:
            "BBCode is a lightweight markup in which square-bracket tags such as [b] and [/b] wrap text. A parser walks the input once, keeps the open tags on a stack, and writes the corresponding HTML element whenever a tag starts or ends.",
        invariants: [
            "The stack lists exactly the tags that are open at the current position, innermost last.",
            "The output so far is the HTML translation of the input prefix already consumed.",
            "Text outside tags is copied without modification.",
        ],
        correctness:
            "Each character of the input belongs to exactly one token: a tag or a text run. An opening tag pushes its name and appends the matching start element, a closing tag pops the top when it matches and appends the end element, and text runs are copied verbatim. Processing the tokens left to right therefore produces the HTML translation of the whole input, and a well-formed input leaves the stack empty at the end.",
        complexityRationale:
            "Every character is examined a constant number of times while locating brackets and copying chunks, so time is linear in the input length. The output and the tag stack together need O(n) space in the worst case.",
        uses: [
            "Rendering forum and comment markup safely",
            "Sanitizing user-submitted rich text before display",
            "Teaching stack-based parsing and tag balancing",
        ],
        references: [
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, 2006",
            "BBCode specification, phpBB documentation",
        ],
        workedExample:
            'For "[b]Hello[/b] [i]world[/i]" the parser emits <b>, copies Hello, emits </b>, copies the space, emits <i>, copies world, and emits </i>, giving "<b>Hello</b> <i>world</i>".',
    },
};

export default module;

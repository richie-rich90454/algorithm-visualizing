/**
 * gedcom-parsing.ts - Parse GEDCOM 5.5.1 genealogy records into a forest.
 *
 * Every line has the shape `level [@xref@] TAG [value]`. The level number says
 * how deep the line sits, a leading @identifier@ names the record for cross
 * references, and CONT / CONC lines extend the value of the line above them
 * (a new line or a direct concatenation).
 *
 *   Time:  O(total characters)
 *   Space: O(number of nodes)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GedcomNode {
    level: number;
    xref: string | null;
    tag: string;
    value: string;
    children: GedcomNode[];
}

function cell(
    row: number,
    col: number,
    label: string,
    value: string,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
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
    const task = (input as { text?: string } | null) ?? {};
    const text =
        typeof task.text === "string" && task.text.length > 0
            ? task.text
            : [
                  "0 HEAD",
                  "1 SOUR DEMO",
                  "0 @I1@ INDI",
                  "1 NAME Ada /Lovelace/",
                  "1 BIRT",
                  "2 DATE 10 DEC 1815",
                  "2 PLAC London",
                  "1 NOTE First line",
                  "2 CONT Second line",
                  "0 @F1@ FAM",
                  "1 HUSB @I1@",
                  "0 TRLR",
              ].join("\n");

    const lines = text.split(/\r\n|\r|\n/).filter((line) => line.trim().length > 0);
    const roots: GedcomNode[] = [];
    const stack: GedcomNode[] = [];

    let step = 0;
    let index = -1;
    let level = 0;
    let xref: string | null = null;
    let tag = "";
    let value = "";
    let effective = 0;
    let isContinuation = false;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const tokens: Array<[string, string]> = [
            ["level", `${level}`],
            ["xref", xref ?? "-"],
            ["tag", tag],
            ["value", value],
        ];
        tokens.forEach(([name, content], col) => {
            let state: EntityState = "idle";
            if (codeLineNumber === 1 && name === "level") state = "active";
            if (codeLineNumber === 2 && name === "xref") state = "active";
            if (codeLineNumber === 3 && (name === "tag" || name === "value")) state = "active";
            entities.push(cell(0, col, `${name}:${content}`, content, state));
        });
        stack.forEach((node, depth) => {
            entities.push(
                cell(
                    depth + 1,
                    0,
                    `${depth}: ${node.tag}${node.xref ? ` @${node.xref}@` : ""}`,
                    node.value.slice(0, 12),
                    codeLineNumber === 4 || codeLineNumber === 5 ? "comparing" : "sorted",
                ),
            );
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                line: index,
                level,
                xref,
                tag,
                value,
                continuation: isContinuation,
                stackDepth: stack.length,
                ...meta,
            },
        };
    };

    yield frame(`Parse ${lines.length} GEDCOM line(s) into a record forest.`, 0);
    step += 1;

    for (index = 0; index < lines.length; index += 1) {
        const line = (lines[index] as string).trim();
        const match = /^(\d+)\s*(?:(@[^@\s]+@)\s*)?([A-Za-z0-9_]+)?\s*(.*)$/.exec(line);
        level = match ? Number(match[1]) : 0;
        xref = match?.[2] ? match[2].slice(1, -1) : null;
        tag = (match?.[3] ?? "").toUpperCase();
        value = (match?.[4] ?? "").trim();
        isContinuation = tag === "CONT" || tag === "CONC";

        yield frame(`Line ${index + 1}: the level is ${level}.`, 3);
        step += 1;

        if (xref) {
            yield frame(`The line defines the cross-reference @${xref}@.`, 1);
            step += 1;
        }

        yield frame(`Tag ${tag || "?"} with value "${value}".`, 2);
        step += 1;

        effective = level === 0 ? 0 : Math.min(level, stack.length);
        const popped: GedcomNode[] = [];
        while (stack.length > effective) popped.push(stack.pop() as GedcomNode);
        yield frame(
            popped.length > 0
                ? `Pop ${popped.length} node(s) so the stack ends one level above.`
                : "The stack is already one level above, so nothing is popped.",
            4,
        );
        step += 1;

        if (isContinuation) {
            const parent = effective > 0 ? stack[effective - 1] : undefined;
            if (parent) {
                parent.value += (tag === "CONT" ? "\n" : "") + value;
                yield frame(
                    `Merge into ${parent.tag}: "${parent.value.replace(/\n/g, "\\n").slice(0, 24)}".`,
                    6,
                );
            } else {
                yield frame("A continuation without a parent line is ignored.", 6);
            }
            step += 1;
            continue;
        }

        const node: GedcomNode = { level, xref, tag, value, children: [] };
        const parent = effective > 0 ? stack[effective - 1] : undefined;
        if (parent) parent.children.push(node);
        else roots.push(node);
        stack[effective] = node;
        yield frame(
            parent
                ? `Attach ${tag} under ${parent.tag}; the stack is now ${stack.length} deep.`
                : `Attach ${tag} as a new level-0 record.`,
            5,
        );
        step += 1;
    }

    const flat: Array<[number, GedcomNode]> = [];
    const walk = (node: GedcomNode, depth: number): void => {
        flat.push([depth, node]);
        node.children.forEach((child) => walk(child, depth + 1));
    };
    roots.forEach((node) => walk(node, 0));

    const entities: VisualEntity[] = flat.map(([depth, node], row) =>
        cell(
            row,
            0,
            `${"  ".repeat(depth)}${node.tag}${node.xref ? ` @${node.xref}@` : ""}`,
            node.value,
            depth === 0 ? "highlight" : "sorted",
        ),
    );

    yield {
        stepNumber: step,
        entities,
        edges: [],
        description: `Done: ${roots.length} level-0 record(s) and ${flat.length} node(s) in the forest.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            recordCount: roots.length,
            nodeCount: flat.length,
            forest: roots as unknown as VisualFrame["meta"][string],
        },
    };
}

const module: AlgorithmModule = {
    id: "gedcom-parsing",
    name: "GEDCOM Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(nodes)" },
    defaultInput: {
        text: [
            "0 HEAD",
            "1 SOUR DEMO",
            "0 @I1@ INDI",
            "1 NAME Ada /Lovelace/",
            "1 BIRT",
            "2 DATE 10 DEC 1815",
            "2 PLAC London",
            "1 NOTE First line",
            "2 CONT Second line",
            "0 @F1@ FAM",
            "1 HUSB @I1@",
            "0 TRLR",
        ].join("\n"),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "split the document into lines and keep a stack of open nodes",
        "read an optional @cross-reference@ identifier",
        "read the tag and the rest of the line as its value",
        "read the level number at the front of the line",
        "pop the stack until it holds a node one level above",
        "attach the new node under the top of the stack",
        "if the tag is CONT or CONC, append the value to the previous node instead",
        "done: return the level-0 records as a forest",
    ],
    education: {
        intuition:
            "GEDCOM is a line format whose indentation is written as explicit level numbers instead of spaces. A line at level L is a child of the most recent line at level L-1, so a single stack reproduces the whole tree in one pass. Cross-reference identifiers such as @I1@ let one record point at another, and CONT and CONC lines let long values span several physical lines.",
        invariants: [
            "After each line, stack[d] is the most recent node at level d, for every open level.",
            "Every non-continuation line becomes exactly one node attached to the deepest open level below it.",
            "A CONT or CONC line never creates a node; it only extends the value of the previous node.",
        ],
        correctness:
            "By induction over the lines, the stack always mirrors the open path from a level-0 record to the current line. Popping to the effective level and attaching there is exactly the parent relation that the level numbers encode, so the resulting forest is the intended tree. Continuation lines are folded into their parent before any node is created, preserving the logical value.",
        complexityRationale:
            "Each line is scanned once and each node is pushed and popped at most once, so the work is linear in the input size. The forest holds one object per node and the stack holds at most the maximum depth, giving linear space.",
        uses: [
            "Importing and exporting family-history data",
            "Validating genealogy files before migration",
            "Teaching stack-based parsing of indentation formats",
        ],
        references: [
            "The GEDCOM Standard, Release 5.5.1, Family History Department, The Church of Jesus Christ of Latter-day Saints, 2019",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, on stack-based parsing",
        ],
        workedExample:
            "In the default document, `0 @I1@ INDI` opens an individual record, `1 BIRT` becomes its child, and `2 DATE 10 DEC 1815` becomes a child of BIRT. The line `2 CONT Second line` has no node of its own: it appends a newline and the text to the NOTE value above it. The forest ends with four level-0 records (HEAD, INDI, FAM, TRLR).",
    },
};

export default module;

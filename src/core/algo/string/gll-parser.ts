/**
 * gll-parser.ts – Generalized LL (GLL) Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * GLL is a general context-free parsing algorithm that behaves like a
 * recursive-descent parser with a work list instead of a call stack. Each work
 * item is a descriptor: a graph-structured stack (GSS) node, an input
 * position, and a grammar slot. When a nonterminal is called, a new GSS node
 * records where to return, and an edge links it to the caller. When an
 * alternative finishes, the parser pops the node and resumes every caller.
 * Shared prefixes and left recursion are handled by deduplicating descriptors,
 * so GLL recognizes any context-free grammar without backtracking.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) worst case for input length n
 *   Space: O(n^2) for the descriptors and GSS nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text is shown with the current position highlighted.
 *   - The descriptor's grammar slot and GSS node appear after the arrow.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every descriptor is processed at most once.
 *   - The GSS shares common stack prefixes.
 *   - Acceptance means the start symbol spans the whole input.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One grammar production. */
interface Rule {
    lhs: string;
    rhs: string[];
}

/** A grammar slot: which alternative and how far into it. */
interface Slot {
    alt: number;
    dot: number;
}

/** A node of the graph-structured stack. */
interface GssNode {
    id: number;
    pos: number;
    slot: Slot;
    edges: number[];
}

/** A work item. */
interface Descriptor {
    node: number;
    pos: number;
    slot: Slot;
}

/** The default grammar: S -> a S b | a b. */
const DEFAULT_GRAMMAR: Rule[] = [
    { lhs: "S", rhs: ["a", "S", "b"] },
    { lhs: "S", rhs: ["a", "b"] },
];

/**
 * Build the character entities for the input and a descriptor summary.
 *
 * @param text Input text.
 * @param active Input position to highlight, or -1.
 * @param summary Text shown after the arrow.
 */
function view(text: string, active: number, summary: string): VisualEntity[] {
    const display = `${text} => ${summary}`;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < text.length) {
            state = index === active ? "comparing" : index < active ? "sorted" : "idle";
        } else if (index > text.length + 3) {
            state = "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The GLL recognizer generator.
 *
 * @param input `{ text, grammar? }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; grammar?: Rule[] } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "aaabbb";
    const grammar =
        Array.isArray(task.grammar) && task.grammar.length > 0 ? task.grammar : DEFAULT_GRAMMAR;
    const n = text.length;

    const nonterminals = new Set(grammar.map((rule) => rule.lhs));
    const alternatives = grammar;

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        summary: string,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: view(text, active, summary),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            text,
            grammar: grammar.map((rule) => `${rule.lhs} -> ${rule.rhs.join(" ")}`).join(" ; "),
            ...meta,
        },
    });

    yield frame(
        `Recognize "${text}" with GLL and the grammar ${grammar.map((rule) => `${rule.lhs} -> ${rule.rhs.join(" ")}`).join(" ; ")}.`,
        0,
        -1,
        "start",
    );

    const nodes: GssNode[] = [];
    const nodeIndex = new Map<string, number>();
    const getNode = (pos: number, slot: Slot): number => {
        const key = `${pos}|${slot.alt}|${slot.dot}`;
        const existing = nodeIndex.get(key);
        if (existing !== undefined) return existing;
        const id = nodes.length;
        nodes.push({ id, pos, slot, edges: [] });
        nodeIndex.set(key, id);
        return id;
    };
    const addEdge = (from: number, to: number): boolean => {
        const node = nodes[from] as GssNode;
        if (node.edges.includes(to)) return false;
        node.edges.push(to);
        return true;
    };

    const queue: Descriptor[] = [];
    const seen = new Set<string>();
    const addDescriptor = (node: number, pos: number, slot: Slot): boolean => {
        const key = `${node}|${pos}|${slot.alt}|${slot.dot}`;
        if (seen.has(key)) return false;
        seen.add(key);
        queue.push({ node, pos, slot });
        return true;
    };

    const root = getNode(0, { alt: -1, dot: -1 });
    for (let alt = 0; alt < alternatives.length; alt += 1) {
        if ((alternatives[alt] as Rule).lhs === "S") addDescriptor(root, 0, { alt, dot: 0 });
    }
    yield frame(
        "Seed the work list with every alternative of the start symbol S.",
        1,
        0,
        "seed S",
        { queue: queue.length },
    );

    let accepted = false;
    let head = 0;
    while (head < queue.length) {
        const descriptor = queue[head] as Descriptor;
        head += 1;
        const rule = alternatives[descriptor.slot.alt] as Rule;
        const node = nodes[descriptor.node] as GssNode;
        const summary = `${rule.lhs} -> ${rule.rhs
            .map((symbol, index) => (index === descriptor.slot.dot ? `·${symbol}` : symbol))
            .join(" ")}${descriptor.slot.dot === rule.rhs.length ? "·" : ""} @${descriptor.pos}`;

        yield frame(
            `Process descriptor: ${summary} in GSS node ${node.id}.`,
            5,
            descriptor.pos,
            summary,
            {
                node: node.id,
                pos: descriptor.pos,
                slot: descriptor.slot.dot,
                queue: queue.length - head,
                nodes: nodes.length,
            },
        );

        if (descriptor.slot.dot < rule.rhs.length) {
            const symbol = rule.rhs[descriptor.slot.dot] as string;
            if (nonterminals.has(symbol)) {
                const returnSlot: Slot = { alt: descriptor.slot.alt, dot: descriptor.slot.dot + 1 };
                const returnNode = getNode(descriptor.pos, returnSlot);
                yield frame(
                    `"${symbol}" is a nonterminal, so open or reuse return node ${returnNode}.`,
                    2,
                    descriptor.pos,
                    `call ${symbol}`,
                    { node: returnNode, pos: descriptor.pos },
                );

                const fresh = addEdge(returnNode, descriptor.node);
                yield frame(
                    fresh
                        ? `Add an edge from ${returnNode} back to caller ${descriptor.node}.`
                        : `The edge from ${returnNode} to ${descriptor.node} already exists.`,
                    3,
                    descriptor.pos,
                    `edge ${returnNode}->${descriptor.node}`,
                    { from: returnNode, to: descriptor.node },
                );

                for (let alt = 0; alt < alternatives.length; alt += 1) {
                    if ((alternatives[alt] as Rule).lhs !== symbol) continue;
                    const added = addDescriptor(returnNode, descriptor.pos, { alt, dot: 0 });
                    if (added) {
                        yield frame(
                            `Queue alternative ${alt} of "${symbol}".`,
                            4,
                            descriptor.pos,
                            `${symbol} alt ${alt}`,
                            { alt, node: returnNode, pos: descriptor.pos },
                        );
                    }
                }
            } else if (descriptor.pos < n && text[descriptor.pos] === symbol) {
                addDescriptor(descriptor.node, descriptor.pos + 1, {
                    alt: descriptor.slot.alt,
                    dot: descriptor.slot.dot + 1,
                });
                yield frame(
                    `Match terminal "${symbol}" at ${descriptor.pos}; advance to ${descriptor.pos + 1}.`,
                    6,
                    descriptor.pos,
                    `match ${symbol}`,
                    { node: descriptor.node, pos: descriptor.pos + 1 },
                );
            } else {
                yield frame(
                    `Terminal "${symbol}" does not match ${descriptor.pos < n ? `"${text[descriptor.pos]}"` : "end of input"}; discard.`,
                    6,
                    descriptor.pos,
                    `fail ${symbol}`,
                    { node: descriptor.node, pos: descriptor.pos },
                );
            }
        } else if (descriptor.node === root) {
            if (descriptor.pos === n) {
                accepted = true;
                yield frame("S completed at the end of the input: accepted.", 8, n, "accept", {
                    accepted: true,
                });
            }
        } else {
            let resumptions = 0;
            for (const predecessor of node.edges) {
                if (addDescriptor(predecessor, descriptor.pos, node.slot)) resumptions += 1;
            }
            yield frame(
                `Alternative complete; pop node ${node.id} and resume ${resumptions} caller(s) at ${descriptor.pos}.`,
                7,
                descriptor.pos,
                `pop ${node.id}`,
                { node: node.id, pos: descriptor.pos, resumptions },
            );
        }
    }

    yield frame(
        accepted ? `"${text}" is in the language.` : `"${text}" is not in the language.`,
        9,
        -1,
        accepted ? "accepted" : "rejected",
        { accepted, descriptors: seen.size, nodes: nodes.length },
    );
}

/** The GLL module, registered with the engine. */
const module: AlgorithmModule = {
    id: "gll-parser",
    name: "GLL Parser",
    category: "string",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    // a^n b^n with three of each letter exercises calls, matches, and pops.
    defaultInput: { text: "aaabbb" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the root GSS node and the start symbol",
        "for each alternative of the start symbol, add a descriptor",
        "if the slot points at a nonterminal, create or find its return node",
        "add an edge from the return node to the current node",
        "add a descriptor for every alternative of that nonterminal",
        "take a descriptor: node, input position, and grammar slot",
        "if the slot points at a terminal, match the input and advance",
        "if the alternative is complete, pop the node and resume its callers",
        "accept when the start symbol completes at the end of the input",
        "done: report accepted or rejected",
    ],
    education: {
        intuition:
            "GLL keeps every parse that is still possible alive at once. Instead of recursing, it puts descriptors on a work list, and instead of a separate stack per parse, it shares stack prefixes in a graph. When a nonterminal is called, the parser remembers the return point as a node and links it to the caller. When the call finishes, every caller linked to that node is resumed, so shared work is done once.",
        invariants: [
            "Every queued descriptor is unique for its node, position, slot triple.",
            "Each GSS edge points from a return node to one of its callers.",
            "Popping a node resumes exactly the callers reachable by its edges.",
        ],
        correctness:
            "The descriptors enumerate exactly the configurations reachable by a leftmost derivation of the grammar on the input. A terminal step consumes one matching character, a nonterminal step follows one production and records the return point, and a pop step unwinds one call. Because the GSS merges configurations with the same position and continuation, no derivation is lost, and the descriptor set guarantees termination even with left recursion. Acceptance is reached exactly when S derives the whole input.",
        complexityRationale:
            "There are O(n) positions and O(|G|) grammar slots, so the GSS has O(n|G|) nodes and the descriptor set has O(n|G|) entries. Each descriptor does O(1) work plus edge insertions, and the edges total O(n|G|). The worst-case cubic bound comes from the number of descriptors times the work of building and traversing the shared stack for ambiguous grammars.",
        uses: [
            "Parsing programming languages with ambiguous or left-recursive grammars",
            "IDE and compiler front ends that need all parses, not just one",
            "Natural-language parsing with large context-free grammars",
        ],
        references: [
            "Scott, E. & Johnstone, A. (2010). GLL parsing. Electronic Notes in Theoretical Computer Science 253(7), 177–189",
            "Tomita, M. (1986). Efficient Parsing for Natural Language. Kluwer",
            "Aho, Sethi & Ullman, Compilers: Principles, Techniques, and Tools, 2nd edition, Chapter 4",
        ],
        workedExample:
            'For "aabb" the grammar S -> a S b | a b derives S => a S b => a a b b, and the GLL work list reaches acceptance after the inner S pops back to the outer call.',
    },
};

export default module;

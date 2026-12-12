/**
 * arc-standard-dependency-parser.ts - Arc-standard transition parser
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Arc-standard parsing builds a dependency tree with a stack and a buffer.
 * Each step does one of three transitions: SHIFT moves the next buffer token
 * onto the stack, LEFT-ARC attaches the stack's second token under its top, and
 * RIGHT-ARC attaches the top under the one below it. An oracle driven by the
 * gold heads chooses the transition, so the visualization shows exactly how a
 * projective dependency tree is assembled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) transitions for a sentence of n tokens
 *   Space: O(n) for the stack, buffer, and arc list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tokens on the stack are BLUE (active).
 *   - Tokens already attached are GREEN (sorted).
 *   - Buffer tokens wait as IDLE; completed arcs are drawn as PATH edges.
 */

import type {
    AlgorithmModule,
    EntityState,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface ParseInput {
    tokens: string[];
    /** 1-based head of each token; 0 means the virtual ROOT. */
    heads: number[];
}

/** Build a node per token plus the virtual ROOT node. */
function makeNodes(tokens: string[], stack: number[], attached: Set<number>): VisualEntity[] {
    const nodes: VisualEntity[] = [{
        id: "node-0",
        type: "node" as const,
        label: "ROOT",
        value: 0,
        state: stack.includes(0) ? "active" : "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { token: 0 },
    }];
    tokens.forEach((token, index) => {
        const id = index + 1;
        const state: EntityState = stack.includes(id) ? "active" : attached.has(id) ? "sorted" : "idle";
        nodes.push({
            id: `node-${id}`,
            type: "node" as const,
            label: token,
            value: token,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { token: id },
        });
    });
    return nodes;
}

/** Build one directed edge per completed head-dependent arc. */
function makeEdges(arcs: Array<[number, number]>): VisualEdge[] {
    return arcs.map(([head, dependent], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${head}`,
        targetId: `node-${dependent}`,
        label: "",
        state: "path" as const,
        directed: true,
    }));
}

/**
 * The arc-standard parser generator.
 *
 * @param input `{ tokens, heads }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<ParseInput> | null) ?? {};
    const tokens = Array.isArray(task.tokens) && task.tokens.length > 0
        ? task.tokens
        : ["the", "dog", "saw", "the", "cat"];
    const n = tokens.length;
    const heads = Array.isArray(task.heads) && task.heads.length === n
        ? task.heads
        : [2, 3, 0, 5, 3];

    const head = [ -1, ...heads ];
    const childCount = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i += 1) {
        const h = head[i] ?? 0;
        if (h >= 0 && h <= n) {
            childCount[h] = (childCount[h] ?? 0) + 1;
        }
    }
    const attached = new Array<number>(n + 1).fill(0);
    const stack: number[] = [0];
    const buffer: number[] = Array.from({ length: n }, (_unused, index) => index + 1);
    const arcs: Array<[number, number]> = [];
    const attachedSet = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(tokens, stack, attachedSet),
        edges: [],
        description: `Initialize: stack has ROOT, buffer holds ${n} token(s).`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { stack: stack.slice(), buffer: buffer.slice(), arcs: [], transitions: 0 },
    };
    step += 1;

    let transitions = 0;
    const limit = 5 * n + 5;
    while ((buffer.length > 0 || stack.length > 1) && transitions < limit) {
        const s1 = stack[stack.length - 1] ?? 0;
        const s2 = stack.length >= 2 ? stack[stack.length - 2] ?? 0 : -1;

        yield {
            stepNumber: step,
            entities: makeNodes(tokens, stack, attachedSet),
            edges: makeEdges(arcs),
            description: s2 >= 0 ? `Peek: s1=${s1}, s2=${s2}.` : `Peek: s1=${s1}, stack has only one token.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { stack: stack.slice(), buffer: buffer.slice(), arcs: arcs.map((arc) => arc.slice()), transitions },
        };
        step += 1;

        let line = 5;
        let action = "";
        if (s2 >= 0 && head[s2] === s1 && attached[s2] === childCount[s2]) {
            action = `LEFT-ARC ${s1} -> ${s2}`;
            arcs.push([s1, s2]);
            attached[s1] = (attached[s1] ?? 0) + 1;
            attachedSet.add(s2);
            stack.splice(stack.length - 2, 1);
            line = 2;
        } else if (s2 >= 0 && head[s1] === s2 && attached[s1] === childCount[s1]) {
            action = `RIGHT-ARC ${s2} -> ${s1}`;
            arcs.push([s2, s1]);
            attached[s2] = (attached[s2] ?? 0) + 1;
            attachedSet.add(s1);
            stack.pop();
            line = 3;
        } else if (buffer.length > 0) {
            const next = buffer.shift() ?? 0;
            stack.push(next);
            action = `SHIFT ${next}`;
            line = 4;
        } else {
            break;
        }
        transitions += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(tokens, stack, attachedSet),
            edges: makeEdges(arcs),
            description: `${action}: ${arcs.length} arc(s), transitions ${transitions}.`,
            codeLineNumber: line,
            layout: "graph",
            meta: { stack: stack.slice(), buffer: buffer.slice(), arcs: arcs.map((arc) => arc.slice()), transitions, action },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(tokens, stack, attachedSet),
        edges: makeEdges(arcs),
        description: `Loop finished: buffer empty and only ROOT on the stack after ${transitions} transitions.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { stack: stack.slice(), buffer: buffer.slice(), arcs: arcs.map((arc) => arc.slice()), transitions },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(tokens, stack, attachedSet),
        edges: makeEdges(arcs),
        description: `Done: ${arcs.length} arc(s) form the projective dependency tree.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            stack: stack.slice(),
            buffer: buffer.slice(),
            arcs: arcs.map((arc) => arc.slice()),
            heads: arcs.reduce<number[]>((result, [h, d]) => {
                result[d] = h;
                return result;
            }, new Array<number>(n + 1).fill(-1)),
            transitions,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    id: "arc-standard-dependency-parser",
    name: "Arc-Standard Dependency Parser",
    category: "natural-language-processing",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { tokens: ["the", "dog", "saw", "the", "cat"], heads: [2, 3, 0, 5, 3] },
    visualType: "graph",
    run,
    pseudocode: [
        "push ROOT onto the stack and queue the sentence tokens in the buffer",
        "read the stack top s1 and the token below it s2",
        "if s2 still needs children and its head is s1, attach s2 under s1 (LEFT-ARC)",
        "else if s1 has all children and its head is s2, attach s1 under s2 (RIGHT-ARC)",
        "else shift the next buffer token onto the stack",
        "repeat until the buffer is empty and only ROOT remains",
        "done: every token has exactly one head and the arcs form a projective tree",
    ],
    education: {
        intuition:
            "Dependency parsing is about deciding, token by token, which word governs which. Arc-standard keeps the words whose role is still undecided on a stack; the top two are always the pair whose relationship can be settled next, and the buffer feeds new words in. Three transitions cover every projective tree.",
        invariants: [
            "Every token that leaves the stack has exactly one head already assigned.",
            "The stack always holds a right-to-left chain of tokens whose heads are not yet finalized.",
            "Each token is pushed once and popped at most once, so there are at most 2n transitions.",
        ],
        correctness:
            "For a projective tree the oracle's condition is exactly the standard arc-standard correctness condition: a token can be reduced only when all of its dependents have been attached. LEFT-ARC pops the second token under the top, RIGHT-ARC pops the top under the second, and SHIFT exposes the next buffer token. Since each transition finalizes one token and never revisits it, the emitted arcs are precisely the gold heads.",
        complexityRationale:
            "There are n tokens, each pushed once and popped once, so the loop performs O(n) transitions and each transition is constant work apart from copying the arc list for the frame. The stack, buffer, and arc list each hold O(n) entries.",
        uses: [
            "Fast syntactic parsing in NLP pipelines",
            "Grammar checking and relation extraction",
            "Teaching the transition-based parsing framework",
        ],
        references: [
            "Nivre, Algorithms for Deterministic Incremental Dependency Parsing, Computational Linguistics, 2008",
            "Chen and Manning, A Fast and Accurate Dependency Parser using Neural Networks, EMNLP, 2014",
        ],
        workedExample:
            "For \"the dog saw the cat\" with dog under saw and the first the under dog, the parser shifts the and dog, attaches the under dog, attaches dog under saw, shifts the and cat, attaches the second the under cat, attaches cat under saw, and finally attaches saw under ROOT.",
    },
};

export default module;

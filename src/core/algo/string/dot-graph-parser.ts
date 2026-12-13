/**
 * dot-graph-parser.ts - Parse the Graphviz DOT graph language.
 *
 * DOT describes a graph as a brace-delimited list of statements:
 *
 *   digraph G {
 *     rankdir=LR;
 *     a [label="start"];
 *     a -> b [weight=2];
 *     subgraph cluster_0 { c; d; }
 *   }
 *
 * Statements are attribute assignments, default attribute blocks
 * (graph/node/edge), node statements, edge chains joined by -> or --, and
 * nested subgraphs. Attribute lists are bracketed key/value pairs. Comments
 * come in three forms: // line, slash-star block, and # line.
 *
 *   Time:  O(n) in the length of the source
 *   Space: O(n) for the tokens and the parsed graph
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Token {
    kind: "id" | "string" | "punct" | "eof";
    value: string;
    start: number;
    end: number;
}

interface DotEdge {
    source: string;
    target: string;
    attrs: Record<string, string>;
}

interface DotGraph {
    directed: boolean;
    id: string;
    graphAttrs: Record<string, string>;
    nodeDefaults: Record<string, string>;
    edgeDefaults: Record<string, string>;
    nodes: Map<string, Record<string, string>>;
    edges: DotEdge[];
    subgraphs: number;
}

function tokenize(source: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    while (i < source.length) {
        const char = source[i] as string;
        if (/\s/.test(char)) {
            i += 1;
            continue;
        }
        if (char === "#" || (char === "/" && source[i + 1] === "/")) {
            while (i < source.length && source[i] !== "\n") i += 1;
            continue;
        }
        if (char === "/" && source[i + 1] === "*") {
            i += 2;
            while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
            i = Math.min(i + 2, source.length);
            continue;
        }
        if (char === "-" && (source[i + 1] === ">" || source[i + 1] === "-")) {
            tokens.push({ kind: "punct", value: source.slice(i, i + 2), start: i, end: i + 2 });
            i += 2;
            continue;
        }
        if ("{}[];,=:".includes(char)) {
            tokens.push({ kind: "punct", value: char, start: i, end: i + 1 });
            i += 1;
            continue;
        }
        if (char === '"') {
            const start = i;
            i += 1;
            let value = "";
            while (i < source.length && source[i] !== '"') {
                if (source[i] === "\\" && source[i + 1] === '"') {
                    value += '"';
                    i += 2;
                } else {
                    value += source[i];
                    i += 1;
                }
            }
            i = Math.min(i + 1, source.length);
            tokens.push({ kind: "string", value, start, end: i });
            continue;
        }
        const start = i;
        while (i < source.length && /[A-Za-z0-9_.\u0080-\uffff-]/.test(source[i] as string)) {
            if (source[i] === "-" && !/[A-Za-z0-9_.\u0080-\uffff-]/.test(source[i + 1] ?? "")) break;
            i += 1;
        }
        if (i === start) {
            tokens.push({ kind: "id", value: char, start, end: i + 1 });
            i += 1;
        } else {
            tokens.push({ kind: "id", value: source.slice(start, i), start, end: i });
        }
    }
    tokens.push({ kind: "eof", value: "", start: source.length, end: source.length });
    return tokens;
}

class DotError extends Error {}

function makeText(source: string, from: number, to: number, parsedUntil: number): VisualEntity[] {
    return makeCharacters(source).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= from && index < to) state = "comparing";
        else if (index < parsedUntil) state = "sorted";
        return { ...char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { source?: string } | null) ?? {};
    const source =
        typeof task.source === "string"
            ? task.source
            : 'digraph G {\n  rankdir=LR;\n  a [label="start", shape=box];\n  b [label="finish"];\n  a -> b [weight=2];\n  subgraph cluster_0 { c; d; }\n  c -> d;\n}';

    const tokens = tokenize(source);
    let position = 0;
    let step = 0;

    const frame = (
        from: number,
        to: number,
        parsedUntil: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeText(source, from, to, parsedUntil),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { length: source.length, tokens: tokens.length - 1, ...meta },
    });

    const peek = (): Token => tokens[position] ?? { kind: "eof", value: "", start: source.length, end: source.length };
    const next = (): Token => {
        const token = peek();
        position += 1;
        return token;
    };
    const isPunct = (value: string): boolean => peek().kind === "punct" && peek().value === value;
    const isKeyword = (value: string): boolean => peek().kind === "id" && peek().value.toLowerCase() === value;

    const graph: DotGraph = {
        directed: false,
        id: "",
        graphAttrs: {},
        nodeDefaults: {},
        edgeDefaults: {},
        nodes: new Map(),
        edges: [],
        subgraphs: 0,
    };

    const parseAttrList = function* (attrs: Record<string, string>): Generator<VisualFrame, void, unknown> {
        while (isPunct("[")) {
            const open = next();
            yield frame(open.start, open.end, open.end, "Opened an attribute list.", 5);
            while (!isPunct("]")) {
                if (peek().kind === "eof") throw new DotError("unterminated attribute list");
                const key = next();
                let value = "true";
                if (isPunct("=")) {
                    next();
                    const token = next();
                    value = token.value;
                }
                attrs[key.value] = value;
                yield frame(key.start, key.end, key.end, `Attribute ${key.value} = ${value}.`, 5);
                if (isPunct(",") || isPunct(";")) next();
            }
            const close = next();
            yield frame(close.start, close.end, close.end, "Closed the attribute list.", 5);
        }
    };

    const parseNodeId = function* (): Generator<VisualFrame, string, unknown> {
        const token = peek();
        if (token.kind !== "id" && token.kind !== "string") {
            throw new DotError(`expected a node id near character ${token.start}`);
        }
        next();
        yield frame(token.start, token.end, token.end, `Read node id "${token.value}".`, 4);
        return token.value;
    };

    const parseStmt = function* (): Generator<VisualFrame, void, unknown> {
        if (isPunct(";") || isPunct(",")) {
            const token = next();
            yield frame(token.start, token.end, token.end, "Skipped a separator.", 2);
            return;
        }
        if (isKeyword("graph") || isKeyword("node") || isKeyword("edge")) {
            const keyword = next();
            if (isPunct("[")) {
                const target =
                    keyword.value.toLowerCase() === "graph"
                        ? graph.graphAttrs
                        : keyword.value.toLowerCase() === "node"
                          ? graph.nodeDefaults
                          : graph.edgeDefaults;
                yield frame(keyword.start, keyword.end, keyword.end, `Default attributes for ${keyword.value}.`, 3);
                yield* parseAttrList(target);
                return;
            }
            position -= 1;
        }
        if (isKeyword("subgraph") || isPunct("{")) {
            if (isKeyword("subgraph")) {
                const token = next();
                yield frame(token.start, token.end, token.end, "Started a subgraph.", 1);
                if (peek().kind === "id" || peek().kind === "string") next();
            }
            const open = next();
            if (open.value !== "{") throw new DotError("expected an opening brace for the subgraph");
            graph.subgraphs += 1;
            while (!isPunct("}")) {
                if (peek().kind === "eof") throw new DotError("unterminated subgraph");
                yield* parseStmt();
            }
            const close = next();
            yield frame(close.start, close.end, close.end, "Closed the subgraph.", 1);
            return;
        }

        const first = yield* parseNodeId();
        if (isPunct("=")) {
            next();
            const value = next();
            graph.graphAttrs[first] = value.value;
            yield frame(value.start, value.end, value.end, `Graph attribute ${first} = ${value.value}.`, 3);
            return;
        }
        if (!graph.nodes.has(first)) graph.nodes.set(first, {});
        if (isPunct("[")) yield* parseAttrList(graph.nodes.get(first) as Record<string, string>);
        let previous = first;
        while (isPunct("->") || isPunct("--")) {
            const arrow = next();
            graph.directed = graph.directed || arrow.value === "->";
            yield frame(arrow.start, arrow.end, arrow.end, `Edge operator ${arrow.value}.`, 4);
            const target = yield* parseNodeId();
            if (!graph.nodes.has(target)) graph.nodes.set(target, {});
            const attrs: Record<string, string> = {};
            if (isPunct("[")) yield* parseAttrList(attrs);
            graph.edges.push({ source: previous, target, attrs });
            yield frame(arrow.start, arrow.end, arrow.end, `Recorded edge ${previous} ${arrow.value} ${target}.`, 4);
            previous = target;
        }
    };

    try {
        if (isKeyword("strict")) {
            const strict = next();
            yield frame(strict.start, strict.end, strict.end, "Strict graph: duplicate edges are merged.", 0);
        }
        if (!isKeyword("graph") && !isKeyword("digraph")) {
            throw new DotError("expected graph or digraph");
        }
        const kind = next();
        graph.directed = kind.value.toLowerCase() === "digraph";
        yield frame(kind.start, kind.end, kind.end, `Reading a ${kind.value}.`, 0);
        if (peek().kind === "id" || peek().kind === "string") {
            const id = next();
            graph.id = id.value;
            yield frame(id.start, id.end, id.end, `Graph name is "${id.value}".`, 0);
        }
        if (!isPunct("{")) throw new DotError("expected an opening brace");
        const open = next();
        yield frame(open.start, open.end, open.end, "Opened the statement list.", 1);
        while (!isPunct("}")) {
            if (peek().kind === "eof") throw new DotError("unterminated graph");
            yield* parseStmt();
        }
        const close = next();
        yield frame(
            close.start,
            close.end,
            close.end,
            `Done: ${graph.nodes.size} node(s), ${graph.edges.length} edge(s), ${graph.subgraphs} subgraph(s).`,
            6,
            {
                valid: true,
                directed: graph.directed,
                nodes: [...graph.nodes.keys()],
                edges: graph.edges.map((edge) => `${edge.source}${graph.directed ? "->" : "--"}${edge.target}`),
                graphAttrs: Object.keys(graph.graphAttrs),
                nodeDefaults: Object.keys(graph.nodeDefaults),
                edgeDefaults: Object.keys(graph.edgeDefaults),
            },
        );
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const at = Math.min(peek().start, Math.max(0, source.length - 1));
        yield frame(at, Math.min(at + 1, source.length), at, `Stopped: ${message}.`, 6, { valid: false });
    }
}

const module: AlgorithmModule = {
    id: "dot-graph-parser",
    name: "DOT Graph Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        source:
            'digraph G {\n  rankdir=LR;\n  a [label="start", shape=box];\n  b [label="finish"];\n  a -> b [weight=2];\n  subgraph cluster_0 { c; d; }\n  c -> d;\n}',
    },
    visualType: "text",
    run,
    pseudocode: [
        "read strict, graph or digraph, and the optional graph name",
        "consume the opening brace and start an empty statement list",
        "skip separators and comments between statements",
        "parse an attribute statement for graph, node, or edge defaults",
        "parse a node identifier, or an edge chain joined by -> or --",
        "collect the optional bracket attribute lists for each statement",
        "done: at the closing brace return the graph",
    ],
    education: {
        intuition:
            "DOT is a small declarative language: a header says whether the graph is directed, then statements add nodes, edges, and attributes. Because edges and nodes can be introduced implicitly by naming them, the parser only needs to remember the current node or edge chain while scanning tokens. Attribute lists in brackets attach key/value pairs to whatever statement precedes them.",
        invariants: [
            "The token cursor only moves forward, so the parse is linear in the source length.",
            "Every identifier mentioned in an edge exists in the node table afterward.",
            "An attribute list is fully consumed before the next statement starts.",
            "Comments are removed during tokenization and never reach the parser.",
        ],
        correctness:
            "The recursive-descent procedures follow the DOT grammar production by production: header, brace, statement list, and the statement alternatives for assignments, attribute blocks, subgraphs, nodes, and edge chains. Each consumed token advances exactly one grammar symbol, and the loop ends only at the matching closing brace. Therefore an accepting run has consumed a complete graph and the accumulated tables describe exactly the statements read.",
        complexityRationale:
            "Tokenization and parsing each visit every character or token a constant number of times. The node table and edge list store one entry per parsed element, so both time and space are O(n) in the source length.",
        uses: [
            "Reading Graphviz diagrams in documentation pipelines",
            "Importing dependency and call graphs into a visualizer",
            "Static analysis tools that emit DOT for state machines",
            "Round-tripping graph layouts between editors",
        ],
        references: [
            "Gansner, Koutsofios, and North, Drawing Graphs with dot, Graphviz documentation",
            "Graphviz DOT language grammar, https://graphviz.org/doc/info/lang.html",
        ],
        workedExample:
            'For digraph G { a -> b [weight=2]; }, the header marks the graph directed, the node statement a -> b registers both nodes, the bracketed list stores weight = 2 on the edge, and the closing brace returns one edge from a to b.',
    },
};

export default module;

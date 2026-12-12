/**
 * jsonpath-query.ts – JSONPath Query Evaluation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A JSONPath expression is a short query language over a JSON document. Each
 * segment narrows or expands the current candidate set: a child name keeps
 * matching properties, [*] expands every child, [index] picks one element,
 * and ..name descends recursively. Evaluating a path is therefore a fold of
 * set-to-set functions over the document.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(segments * nodes) worst case for recursive descent
 *   Space: O(nodes) for the candidate sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The path text is drawn as character boxes.
 *   - The segment being evaluated is YELLOW (comparing).
 *   - Earlier segments are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The candidate set is replaced, never mutated in place, after each
 *     segment.
 *   - A missing key simply yields the empty candidate set.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One parsed path segment. */
interface Segment {
    kind: "child" | "index" | "wildcard" | "recursive";
    name?: string;
    index?: number;
    text: string;
    start: number;
    end: number;
}

/** Parse a JSONPath expression such as $.store.book[*].title into segments. */
function parsePath(path: string): Segment[] {
    const segments: Segment[] = [];
    let i = path.startsWith("$") ? 1 : 0;
    while (i < path.length) {
        const start = i;
        if (path[i] === ".") {
            if (path[i + 1] === ".") {
                i += 2;
                const nameStart = i;
                while (i < path.length && /[A-Za-z0-9_$-]/.test(path[i] ?? "")) i += 1;
                segments.push({
                    kind: "recursive",
                    name: path.slice(nameStart, i),
                    text: path.slice(start, i),
                    start,
                    end: i,
                });
            } else {
                i += 1;
                if (path[i] === "*") {
                    i += 1;
                    segments.push({ kind: "wildcard", text: "[*]", start, end: i });
                } else {
                    const nameStart = i;
                    while (i < path.length && /[A-Za-z0-9_$-]/.test(path[i] ?? "")) i += 1;
                    segments.push({
                        kind: "child",
                        name: path.slice(nameStart, i),
                        text: path.slice(start, i),
                        start,
                        end: i,
                    });
                }
            }
        } else if (path[i] === "[") {
            const close = path.indexOf("]", i);
            const end = close === -1 ? path.length : close + 1;
            const inner = path.slice(i + 1, close === -1 ? path.length : close).trim();
            if (inner === "*") segments.push({ kind: "wildcard", text: "[*]", start, end });
            else if (/^\d+$/.test(inner))
                segments.push({
                    kind: "index",
                    index: Number(inner),
                    text: `[${inner}]`,
                    start,
                    end,
                });
            else
                segments.push({
                    kind: "child",
                    name: inner.replace(/^['"]|['"]$/g, ""),
                    text: path.slice(start, end),
                    start,
                    end,
                });
            i = end;
        } else {
            i += 1;
        }
    }
    return segments;
}

/** Enumerate the children of an array or object. */
function children(value: unknown): Array<[string | number, unknown]> {
    if (Array.isArray(value)) return value.map((item, index) => [index, item]);
    if (value !== null && typeof value === "object")
        return Object.entries(value as Record<string, unknown>);
    return [];
}

/** Collect every property named `name` in the subtree rooted at `value`. */
function collect(value: unknown, name: string, out: unknown[]): void {
    if (Array.isArray(value)) {
        for (const item of value) collect(item, name, out);
    } else if (value !== null && typeof value === "object") {
        for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
            if (key === name) out.push(child);
            collect(child, name, out);
        }
    }
}

/** Stable, short display form for a candidate value. */
function display(value: unknown): string {
    const text = typeof value === "string" ? value : (JSON.stringify(value) ?? String(value));
    return text.length > 40 ? `${text.slice(0, 37)}...` : text;
}

/**
 * Build the character entities for the current segment.
 *
 * @param path The full path expression.
 * @param from First character of the active segment.
 * @param to One past the last character of the active segment.
 * @param done When true every character is painted as consumed.
 */
function makeView(path: string, from: number, to: number, done: boolean): VisualEntity[] {
    return makeCharacters(path).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (done || index < from) state = "sorted";
        else if (index >= from && index < to) state = "comparing";
        return { ...char, state };
    });
}

/**
 * The JSONPath evaluator generator.
 *
 * @param input `{ document, path }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { document?: unknown; path?: string } | null) ?? {};
    const document = task.document ?? {
        store: {
            book: [
                { title: "A", price: 8 },
                { title: "B", price: 12 },
            ],
            bicycle: { price: 19 },
        },
    };
    const path = typeof task.path === "string" ? task.path : "$..book[*].title";

    const segments = parsePath(path);
    let candidates: unknown[] = [document];
    let step = 0;

    const frame = (
        segment: Segment | null,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(
            path,
            segment ? segment.start : path.length,
            segment ? segment.end : path.length,
            done,
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { path, matches: candidates.map(display), count: candidates.length },
    });

    yield frame(null, "Start with the root document as the only candidate.", 0);

    for (const segment of segments) {
        yield frame(segment, `Read the segment "${segment.text}".`, 1);

        if (segment.kind === "child") {
            const name = segment.name ?? "";
            const next: unknown[] = [];
            for (const value of candidates) {
                if (
                    value !== null &&
                    typeof value === "object" &&
                    !Array.isArray(value) &&
                    name in (value as Record<string, unknown>)
                ) {
                    next.push((value as Record<string, unknown>)[name]);
                }
            }
            candidates = next;
            yield frame(segment, `Keep the "${name}" child of each candidate.`, 2);
        } else if (segment.kind === "wildcard") {
            const next: unknown[] = [];
            for (const value of candidates)
                for (const [, child] of children(value)) next.push(child);
            candidates = next;
            yield frame(segment, "Expand every child of every candidate.", 3);
        } else if (segment.kind === "index") {
            const index = segment.index ?? 0;
            const next: unknown[] = [];
            for (const value of candidates) {
                if (Array.isArray(value) && index < value.length) next.push(value[index]);
            }
            candidates = next;
            yield frame(segment, `Keep element ${index} of each array candidate.`, 4);
        } else {
            const name = segment.name ?? "";
            const next: unknown[] = [];
            for (const value of candidates) collect(value, name, next);
            candidates = next;
            yield frame(segment, `Descend recursively collecting every "${name}".`, 5);
        }

        yield frame(segment, `Candidates are now ${candidates.length} value(s).`, 6);
        yield frame(segment, "Move to the next segment.", 7);
    }

    yield frame(
        null,
        `Done: ${candidates.length} match(es): ${candidates.map(display).join(", ") || "none"}.`,
        8,
        true,
    );
}

/** The JSONPath module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A JSONPath query is applied one segment at a time to a set of candidate values. A named segment filters, a wildcard expands, an index selects, and a recursive segment searches the whole subtree. Each step replaces the candidate set with its image under that operation.",
        invariants: [
            "The candidate set always holds values reachable from the root by the segments already applied.",
            "A segment never mutates the document; it only builds a new candidate list.",
            "The empty candidate set stays empty because every operation maps it to itself.",
        ],
        correctness:
            "Each segment implements exactly its defined set operation: child selects matching properties, wildcard selects all children, index selects one element, and recursive descent collects all matching names. Composing these operations in path order therefore yields exactly the values reachable by the path, and the fold ends after the final segment.",
        complexityRationale:
            "Non-recursive segments visit each candidate and its children once, so a whole path costs O(segments * nodes) in the worst case. Recursive descent may revisit nested subtrees for each candidate, which is why it dominates the bound. The candidate list stores at most the number of document nodes.",
        uses: [
            "Extracting values from configuration and API responses",
            "Testing and asserting on nested JSON fixtures",
            "Implementing query features in editors and data tools",
        ],
        references: ["Goessner, JSONPath – XPath for JSON, 2007", "IETF JSONPath draft (jsonpath)"],
        workedExample:
            "On { store: { book: [{ title: A }, { title: B }] } }, the path $..book[*].title first descends to the book array, expands both elements, and keeps each title, returning A and B.",
    },
    id: "jsonpath-query",
    name: "JSONPath Query",
    category: "string",
    complexity: { time: "O(segments * nodes)", space: "O(nodes)" },
    defaultInput: {
        document: {
            store: {
                book: [
                    { title: "A", price: 8 },
                    { title: "B", price: 12 },
                ],
                bicycle: { price: 19 },
            },
        },
        path: "$..book[*].title",
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with the root document as the only candidate",
        "read the next path segment",
        "for '.name', keep children with that key",
        "for '[*]', expand every child",
        "for '[index]', keep that element",
        "for '..name', descend recursively collecting matches",
        "replace the candidates with the results",
        "repeat until the path is exhausted",
        "done: return the matched values",
    ],
};

export default module;

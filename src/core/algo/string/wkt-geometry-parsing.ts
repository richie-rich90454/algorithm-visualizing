/**
 * wkt-geometry-parsing.ts – Well-Known Text geometry parsing.
 *
 * WKT is the plain-text notation used by spatial databases and GIS files to
 * describe points, lines, and polygons. A geometry is a type keyword followed
 * by parenthesized coordinate tuples; polygons nest each ring in its own
 * parentheses and repeat the first point at the end of every ring.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const DEFAULT_WKT = "POLYGON ((30 10, 40 40, 20 40, 10 20, 30 10))";

interface Token {
    kind: "word" | "number" | "punct";
    text: string;
    start: number;
    end: number;
}

interface Event {
    line: number;
    description: string;
    start?: number;
    end?: number;
    meta?: VisualFrame["meta"];
}

function tx(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((c) => {
        const index = Number(c.metadata["index"]);
        return { ...c, state: states.get(index) ?? "idle" };
    });
}

function span(start: number, end: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = start; i < end; i += 1) states.set(i, state);
    return states;
}

function tokenize(text: string): Token[] {
    const tokens: Token[] = [];
    const pattern = /[A-Za-z]+|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|[(),]/g;
    for (const match of text.matchAll(pattern)) {
        const value = match[0];
        const start = match.index ?? 0;
        const kind: Token["kind"] = /^[A-Za-z]/.test(value)
            ? "word"
            : /^[(),]$/.test(value)
              ? "punct"
              : "number";
        tokens.push({ kind, text: value, start, end: start + value.length });
    }
    return tokens;
}

interface Parsed {
    type: string;
    rings: Array<Array<[number, number]>>;
    error: string | null;
}

function parse(tokens: Token[]): { parsed: Parsed; events: Event[] } {
    const events: Event[] = [];
    const rings: Array<Array<[number, number]>> = [];
    const first = tokens[0];
    const type = first && first.kind === "word" ? first.text.toUpperCase() : "";
    const parsed: Parsed = { type, rings, error: null };

    if (!first) {
        events.push({ line: 0, description: "No geometry tokens were found." });
        parsed.error = "empty input";
        return { parsed, events };
    }

    events.push({
        line: 0,
        description: `Geometry type ${type}.`,
        start: first.start,
        end: first.end,
        meta: { type },
    });

    let index = 1;
    let points: Array<[number, number]> = [];
    const fail = (message: string): void => {
        parsed.error = message;
    };
    const punctuation = (char: string, line: number, description: string): boolean => {
        const token = tokens[index];
        if (token && token.kind === "punct" && token.text === char) {
            events.push({ line, description, start: token.start, end: token.end });
            index += 1;
            return true;
        }
        fail(`expected '${char}'`);
        return false;
    };
    const pair = (line: number): boolean => {
        const a = tokens[index];
        const b = tokens[index + 1];
        if (a && b && a.kind === "number" && b.kind === "number") {
            const point: [number, number] = [Number(a.text), Number(b.text)];
            points.push(point);
            events.push({
                line,
                description: `Coordinate (${point[0]}, ${point[1]}).`,
                start: a.start,
                end: b.end,
                meta: { x: point[0], y: point[1] },
            });
            index += 2;
            return true;
        }
        fail("expected two numbers");
        return false;
    };
    const comma = (): boolean => {
        const token = tokens[index];
        if (token && token.text === ",") {
            events.push({
                line: 3,
                description: "Comma separates coordinates.",
                start: token.start,
                end: token.end,
            });
            index += 1;
            return true;
        }
        return false;
    };

    if (type === "POINT") {
        if (punctuation("(", 1, "Open the coordinate list.")) pair(2);
        punctuation(")", 5, "Close the geometry.");
        rings.push(points);
    } else if (type === "LINESTRING") {
        if (punctuation("(", 1, "Open the coordinate list.")) {
            while (pair(2)) {
                if (!comma()) break;
            }
        }
        punctuation(")", 5, "Close the geometry.");
        rings.push(points);
    } else if (type === "POLYGON") {
        if (punctuation("(", 1, "Open the geometry.")) {
            while (tokens[index]?.text === "(") {
                const open = tokens[index] as Token;
                events.push({
                    line: 4,
                    description: "Open a ring.",
                    start: open.start,
                    end: open.end,
                });
                index += 1;
                points = [];
                while (pair(2)) {
                    if (!comma()) break;
                }
                punctuation(")", 5, "Close the ring.");
                rings.push(points);
                if (!comma()) break;
            }
            punctuation(")", 5, "Close the geometry.");
        }
    } else if (type === "MULTIPOINT") {
        // Both WKT forms are legal: (10 40, 40 30) and ((10 40), (40 30)).
        if (punctuation("(", 1, "Open the geometry.")) {
            if (tokens[index]?.text === "(") {
                while (tokens[index]?.text === "(") {
                    const open = tokens[index] as Token;
                    events.push({
                        line: 4,
                        description: "Open a point group.",
                        start: open.start,
                        end: open.end,
                    });
                    index += 1;
                    points = [];
                    while (pair(2)) {
                        if (!comma()) break;
                    }
                    punctuation(")", 5, "Close the point group.");
                    rings.push(points);
                    if (!comma()) break;
                }
            } else {
                while (pair(2)) {
                    rings.push(points);
                    points = [];
                    if (!comma()) break;
                }
            }
            punctuation(")", 5, "Close the geometry.");
        }
    } else {
        fail(`unsupported geometry type '${type}'`);
    }

    const ringsClosed =
        rings.length > 0 &&
        rings.every((ring) => {
            if (ring.length < 2) return true;
            const head = ring[0] as [number, number];
            const tail = ring[ring.length - 1] as [number, number];
            return head[0] === tail[0] && head[1] === tail[1];
        });
    // Ring closure is a polygon requirement; lines and multipoints need not close.
    const valid =
        parsed.error === null &&
        (type !== "POLYGON" || (ringsClosed && rings.every((ring) => ring.length >= 4)));
    const pointCount = rings.reduce((total, ring) => total + ring.length, 0);
    events.push({
        line: 6,
        description: valid
            ? "The geometry is well formed."
            : "The geometry is malformed or a ring is open.",
        meta: { closed: ringsClosed, valid, rings: rings.length, points: pointCount },
    });
    events.push({
        line: 7,
        description: `Done: ${type || "unknown"} with ${rings.length} ring(s) and ${pointCount} point(s).`,
        meta: {
            type,
            closed: ringsClosed,
            valid,
            ringSizes: rings.map((ring) => ring.length),
            error: parsed.error,
        },
    });
    return { parsed, events };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { wkt?: string } | null) ?? {};
    const text = (typeof task.wkt === "string" ? task.wkt : DEFAULT_WKT).trim();
    const { parsed, events } = parse(tokenize(text));

    let step = 0;
    for (const event of events) {
        yield {
            stepNumber: step,
            entities: tx(
                text,
                event.start === undefined || event.end === undefined
                    ? new Map()
                    : span(event.start, event.end, "comparing"),
            ),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "text",
            meta: { wkt: text, type: parsed.type, ...(event.meta ?? {}) },
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "wkt-geometry-parsing",
    name: "Well-Known Text Geometry Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { wkt: DEFAULT_WKT },
    visualType: "text",
    run,
    pseudocode: [
        "read the geometry type keyword: POINT, LINESTRING, POLYGON, or MULTIPOINT",
        "skip whitespace and expect an opening parenthesis",
        "read a coordinate pair: two numbers separated by whitespace",
        "separate coordinate pairs with commas",
        "for POLYGON, wrap each ring in its own parentheses",
        "consume each closing parenthesis",
        "validate that every ring is closed and has enough points",
        "done: emit the geometry type, rings, and point count",
    ],
    education: {
        intuition:
            "Well-Known Text is a compact grammar for geometry: a type word, then nested parentheses holding numbers. Points are pairs, lines are comma-separated pairs, and polygons are lists of rings where each ring repeats its first point. A tokenizer that recognizes words, numbers, and punctuation is enough to drive a small recursive-descent parser.",
        invariants: [
            "Every number token belongs to exactly one coordinate pair, in reading order.",
            "Parentheses are balanced and nest only one level deeper for polygon rings.",
            "A closed ring begins and ends with the same coordinate pair.",
        ],
        correctness:
            "The scanner emits tokens in source order, so consuming them left to right reconstructs the nested structure. Each successful pair consumes exactly two number tokens, each comma consumes one punctuation token, and each ring consumes a balanced pair of parentheses. When the final parenthesis is consumed, the accumulated rings are exactly the coordinate lists written in the text; the closure check then verifies the geometric convention that a ring's last point equals its first.",
        complexityRationale:
            "Tokenizing scans each character once. Parsing advances through the token list without backtracking, so time is linear in the input length, and the token and ring arrays use linear space.",
        uses: [
            "Exchanging spatial data with PostGIS, GeoServer, and OGC services",
            "Reading geometry columns from relational databases",
            "Validating map features before converting to GeoJSON",
        ],
        references: [
            "Open Geospatial Consortium, Simple Feature Access, Part 1: Common Architecture, 2011",
            "Open Geospatial Consortium, Well-Known Text Representation of Coordinate Reference Systems, 2019",
        ],
        workedExample:
            "For POLYGON ((30 10, 40 40, 20 40, 10 20, 30 10)) the parser reads the type, opens the outer parenthesis, opens one ring, reads five coordinate pairs, and sees that the fifth pair (30, 10) repeats the first. The ring is closed and holds five points.",
    },
};

export default module;

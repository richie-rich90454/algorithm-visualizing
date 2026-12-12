/**
 * graphql-query-parser.test.ts – Oracle and invariants for the GraphQL parser.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import graphql from "./graphql-query-parser";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/**
 * Independent oracle: walk the token stream, track brace depth, and record
 * every name that is not an operation keyword, an argument name, or a value.
 */
function oracleFields(query: string): string[] {
    const source = query.replace(/#[^\n]*/g, "");
    const tokens =
        source.match(/[A-Za-z_][A-Za-z0-9_]*|-?\d+(?:\.\d+)?|"[^"]*"|[{}():!$\[\]@]/g) ?? [];
    const fields: string[] = [];
    let depth = 0;
    let skipValue = false;
    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i] ?? "";
        if (token === "{") {
            depth += 1;
            continue;
        }
        if (token === "}") {
            depth -= 1;
            continue;
        }
        if (token === ":") {
            skipValue = true;
            continue;
        }
        if ("()[]!@$".includes(token)) continue;
        if (skipValue) {
            skipValue = false;
            continue;
        }
        if (/^[A-Za-z_]/.test(token) && !["query", "mutation", "subscription"].includes(token)) {
            if (tokens[i + 1] === ":") continue;
            fields.push(`${"  ".repeat(Math.max(depth - 1, 0))}${token}`);
        }
    }
    return fields;
}

describe("GraphQLQueryParser", () => {
    it("matches the independent field oracle", () => {
        const cases = [
            "query { user(id: 4) { name posts { title } } }",
            "{ a { b { c } } }",
            "mutation { create(input: 1) { id } }",
            "query { one two three }",
            "query # comment\n { field }",
        ];
        for (const query of cases) {
            const frames = collect(graphql.run({ query }));
            const last = frames[frames.length - 1];
            expect(last?.meta["fields"]).toEqual(oracleFields(query));
        }
    });

    it("never throws on malformed input", () => {
        for (const query of ["{{{{", "query {", "}", "((((", "query { a( } }"]) {
            const frames = collect(graphql.run({ query }));
            expect(frames.length).toBeGreaterThan(0);
            expect(Array.isArray(frames[frames.length - 1]?.meta["fields"])).toBe(true);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(graphql.run(graphql.defaultInput));
        const lineCount = graphql.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("text");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic", () => {
        const first = collect(graphql.run(graphql.defaultInput));
        const second = collect(graphql.run(graphql.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

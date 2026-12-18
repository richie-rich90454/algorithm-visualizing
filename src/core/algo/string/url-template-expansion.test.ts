/**
 * url-template-expansion.test.ts – Hand-computed RFC 6570 oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import template from "./url-template-expansion";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function expand(source: string, vars: Record<string, unknown>): string {
    const frames = collect(template.run({ template: source, vars }));
    return String(frames[frames.length - 1]?.meta["output"] ?? "");
}

describe("URITemplateExpansion", () => {
    it("matches the RFC 6570 examples", () => {
        const cases: Array<[string, Record<string, unknown>, string]> = [
            ["{var}", { var: "value" }, "value"],
            ["{hello}", { hello: "Hello World!" }, "Hello%20World%21"],
            ["{+path}/here", { path: "/foo/bar" }, "/foo/bar/here"],
            ["{#var}", { var: "value" }, "#value"],
            ["{.list}", { list: ["red", "green", "blue"] }, ".red,green,blue"],
            ["{/list}", { list: ["red", "green", "blue"] }, "/red,green,blue"],
            ["{/list*}", { list: ["red", "green", "blue"] }, "/red/green/blue"],
            ["{;x,y}", { x: 1024, y: 768 }, ";x=1024;y=768"],
            ["{?x,y}", { x: 1024, y: 768 }, "?x=1024&y=768"],
            ["{&x}", { x: 1024 }, "&x=1024"],
            ["{?list}", { list: ["red", "green"] }, "?list=red,green"],
            ["{?list*}", { list: ["red", "green"] }, "?list=red&list=green"],
            ["{/id}", { id: 42 }, "/42"],
            ["{x,y}", { x: 1024, y: 768 }, "1024,768"],
            ["{;empty}", { empty: "" }, ";empty"],
            ["{?empty}", { empty: "" }, "?empty="],
            [
                "{base}index",
                { base: "http://example.com/home/" },
                "http%3A%2F%2Fexample.com%2Fhome%2Findex",
            ],
            ["{+base}index", { base: "http://example.com/home/" }, "http://example.com/home/index"],
            ["{keys*}", { keys: { semi: ";", dot: ".", comma: "," } }, "semi=%3B,dot=.,comma=%2C"],
            [
                "{?keys*}",
                { keys: { semi: ";", dot: ".", comma: "," } },
                "?semi=%3B&dot=.&comma=%2C",
            ],
            [
                "{?keys}",
                { keys: { semi: ";", dot: ".", comma: "," } },
                "?keys=semi,%3B,dot,.,comma,%2C",
            ],
            [
                "{;keys*}",
                { keys: { semi: ";", dot: ".", comma: "," } },
                ";semi=%3B;dot=.;comma=%2C",
            ],
        ];
        for (const [source, vars, expected] of cases) expect(expand(source, vars)).toBe(expected);
    });

    it("never throws on malformed templates", () => {
        const cases: Array<[string, Record<string, unknown>]> = [
            ["{{", {}],
            ["{?}", {}],
            ["{/missing}", {}],
            ["{?x", { x: 1 }],
            ["}", {}],
            ["{#a,b*:3}", { a: "x", b: ["y", "z"] }],
        ];
        for (const [source, vars] of cases) {
            const frames = collect(template.run({ template: source, vars }));
            expect(frames.length).toBeGreaterThan(0);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(template.run(template.defaultInput));
        const lineCount = template.pseudocode?.length ?? 0;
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
        const first = collect(template.run(template.defaultInput));
        const second = collect(template.run(template.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

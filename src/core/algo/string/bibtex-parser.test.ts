/**
 * bibtex-parser.test.ts – Hand-computed oracle and invariants for BibTeX parsing.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import bibtex from "./bibtex-parser";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Read back the entries from the last frame's meta. */
function entriesOf(frames: VisualFrame[]): string[] {
    return (frames[frames.length - 1]?.meta["entries"] as string[]) ?? [];
}

describe("BibTeXParser", () => {
    it("parses simple entries", () => {
        const cases: Array<[string, string[]]> = [
            ["@article{a, title = {Hi}, year = 2020}", ["article:a"]],
            ['@book{b, author = "Ada", note = {x {y} z}}', ["book:b"]],
            ["@misc(c, key = value)", ["misc:c"]],
            [
                "@inproceedings{d,\n  title = {Multi\n  line},\n  pages = {1--10}\n}",
                ["inproceedings:d"],
            ],
        ];
        for (const [source, expected] of cases) {
            expect(entriesOf(collect(bibtex.run({ bibtex: source })))).toEqual(expected);
        }
    });

    it("stores field values, lowercasing names", () => {
        const frames = collect(
            bibtex.run({ bibtex: '@book{b, Author = {Ada}, NOTE = "hi {there}"}' }),
        );
        const seen = frames.map((frame) => (frame.meta["fields"] as string[]).join(","));
        expect(seen).toContain("author");
        expect(seen).toContain("author,note");
        expect(entriesOf(frames)).toEqual(["book:b"]);
    });

    it("never throws on malformed input", () => {
        for (const source of [
            "",
            "@",
            "@article{",
            "@article{a, b = }",
            "@x(y",
            "text @a{b, c = {d}",
        ]) {
            const frames = collect(bibtex.run({ bibtex: source }));
            expect(frames.length).toBeGreaterThan(0);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(bibtex.run(bibtex.defaultInput));
        const lineCount = bibtex.pseudocode?.length ?? 0;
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
        const first = collect(bibtex.run(bibtex.defaultInput));
        const second = collect(bibtex.run(bibtex.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/**
 * html-tokenizer.test.ts – Oracle and invariants for HTML tokenization.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import htmlTokenizer from "./html-tokenizer";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/** Independent regex-based summary of an HTML fragment. */
function oracle(html: string): {
    starts: string[];
    ends: string[];
    text: string;
    comments: number;
} {
    const comments = html.match(/<!--[\s\S]*?-->/g) ?? [];
    const body = html.replace(/<!--[\s\S]*?-->/g, "");
    const starts = [...body.matchAll(/<([A-Za-z][A-Za-z0-9-]*)(?:"[^"]*"|'[^']*'|[^>])*>/g)].map(
        (match) => (match[1] ?? "").toLowerCase(),
    );
    const ends = [...body.matchAll(/<\/([A-Za-z][A-Za-z0-9-]*)>/g)].map((match) =>
        (match[1] ?? "").toLowerCase(),
    );
    const text = body
        .replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, "")
        .replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, name: string) => {
            if (name.startsWith("#x") || name.startsWith("#X"))
                return String.fromCodePoint(parseInt(name.slice(2), 16));
            if (name.startsWith("#")) return String.fromCodePoint(parseInt(name.slice(1), 10));
            const named: Record<string, string> = {
                amp: "&",
                lt: "<",
                gt: ">",
                quot: '"',
                apos: "'",
                nbsp: " ",
            };
            return named[name.toLowerCase()] ?? whole;
        });
    return { starts, ends, text, comments: comments.length };
}

function summarize(frames: VisualFrame[]): {
    starts: string[];
    ends: string[];
    text: string;
    comments: number;
} {
    const tokens = (frames[frames.length - 1]?.meta["tokens"] as string[]) ?? [];
    const starts: string[] = [];
    const ends: string[] = [];
    let text = "";
    let comments = 0;
    for (const token of tokens) {
        const separator = token.indexOf(":");
        const kind = token.slice(0, separator);
        const rest = token.slice(separator + 1);
        if (kind === "start") starts.push(rest.split("[")[0] ?? "");
        else if (kind === "end") ends.push(rest.split("[")[0] ?? "");
        else if (kind === "text") text += rest;
        else if (kind === "comment") comments += 1;
    }
    return { starts, ends, text, comments };
}

describe("HTMLTokenizer", () => {
    it("matches the independent summary oracle", () => {
        const cases = [
            '<p class="lead">Hi &amp; <b>there</b></p><!-- note -->',
            "<div id=x><span>a &lt; b</span></div>",
            "<ul><li>one</li><li>two</li></ul>",
            '<br/><img src="a>b.png">',
            "plain text only",
            "<P>Upper</P>",
        ];
        for (const html of cases) {
            const frames = collect(htmlTokenizer.run({ html }));
            expect(summarize(frames)).toEqual(oracle(html));
        }
    });

    it("never throws on unusual input", () => {
        for (const html of [
            "",
            "<",
            "<!--",
            "<a href='x",
            "</>",
            "<!DOCTYPE html>",
            "&unknown; &#xZZ;",
            "&#99999999; &#x110000;",
        ]) {
            const frames = collect(htmlTokenizer.run({ html }));
            expect(frames.length).toBeGreaterThan(0);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(htmlTokenizer.run(htmlTokenizer.defaultInput));
        const lineCount = htmlTokenizer.pseudocode?.length ?? 0;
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
        const first = collect(htmlTokenizer.run(htmlTokenizer.defaultInput));
        const second = collect(htmlTokenizer.run(htmlTokenizer.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});

/**
 * css-tokenizer.test.ts – Token reconstruction, specific tokens, frame shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import css from "./css-tokenizer";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

interface FlatToken {
    type: string;
    value: string;
    unit?: string;
    text: string;
}

function tokensOf(text: string): FlatToken[] {
    const frames = collect(css.run({ text }));
    const raw = frames[frames.length - 1]?.meta["tokens"] as Array<Record<string, unknown>> | undefined;
    return (raw ?? []).map((token) => ({
        type: String(token["type"]),
        value: String(token["value"]),
        unit: token["unit"] === undefined ? undefined : String(token["unit"]),
        text: String(token["text"]),
    }));
}

describe("CSS Tokenizer", () => {
    for (const source of [
        "a{color:red}",
        '@media (min-width: 600px) { .card { color: #ff8800; content: "hi"; } }',
        "url( x.png ) 50% 10px #fff",
    ]) {
        it(`reconstructs ${JSON.stringify(source)}`, () => {
            expect(tokensOf(source).map((token) => token.text).join("")).toBe(source);
        });
    }

    it("classifies the basic constructs", () => {
        expect(tokensOf("a{color:red}").map((token) => token.type)).toEqual([
            "ident",
            "{",
            "ident",
            ":",
            "ident",
            "}",
        ]);
        expect(tokensOf("10px")[0]).toMatchObject({ type: "dimension", value: "10", unit: "px" });
        expect(tokensOf("50%")[0]).toMatchObject({ type: "percentage", value: "50" });
        expect(tokensOf("#fff")[0]).toMatchObject({ type: "hash", value: "fff" });
        expect(tokensOf("@media")[0]).toMatchObject({ type: "at-keyword", value: "media" });
        expect(tokensOf("rgb(")[0]).toMatchObject({ type: "function", value: "rgb" });
        expect(tokensOf("url( x.png )")[0]).toMatchObject({ type: "url", value: "x.png" });
    });

    it("decodes escapes and drops comments", () => {
        expect(tokensOf('"a\\"b"')[0]?.value).toBe('a"b');
        expect(tokensOf("\\31 23")[0]).toMatchObject({ type: "ident", value: "123" });
        expect(tokensOf("/* hi */a").map((token) => token.type)).toEqual(["ident"]);
    });

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(css.run(css.defaultInput));
        const lineCount = css.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = css.run(css.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(css.run(css.defaultInput)))).toBe(
            JSON.stringify(collect(css.run(css.defaultInput))),
        );
    });
});

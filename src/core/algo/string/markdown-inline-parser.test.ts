/**
 * markdown-inline-parser.test.ts
 * Correctness uses a generative oracle: random well-formed inline documents are
 * built from known segments, and the parser's tokens must match those segments.
 * Frame shape, determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./markdown-inline-parser";

interface Token {
    type: string;
    text: string;
    url?: string;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalTokens(text: string): Token[] {
    const all = frames({ text });
    return all[all.length - 1]!.meta["tokenList"] as unknown as Token[];
}

function normalize(tokens: Token[]): Token[] {
    const out: Token[] = [];
    for (const token of tokens) {
        const last = out[out.length - 1];
        if (token.type === "text" && last && last.type === "text") last.text += token.text;
        else out.push({ ...token });
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) expect(entity.type).toBe("character");
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Markdown Inline Parser", () => {
    it("tokenizes hand-picked inputs", () => {
        expect(normalize(finalTokens("plain"))).toEqual([{ type: "text", text: "plain" }]);
        expect(normalize(finalTokens("**hi**"))).toEqual([{ type: "strong", text: "hi" }]);
        expect(normalize(finalTokens("*hi*"))).toEqual([{ type: "emphasis", text: "hi" }]);
        expect(normalize(finalTokens("`x + y`"))).toEqual([{ type: "code", text: "x + y" }]);
        expect(normalize(finalTokens("[go](https://go.dev)"))).toEqual([
            { type: "link", text: "go", url: "https://go.dev" },
        ]);
        expect(normalize(finalTokens("\\*not em\\*"))).toEqual([{ type: "text", text: "*not em*" }]);
        expect(normalize(finalTokens("a **b** c"))).toEqual([
            { type: "text", text: "a " },
            { type: "strong", text: "b" },
            { type: "text", text: " c" },
        ]);
    });

    it("keeps unmatched delimiters as literal text", () => {
        expect(normalize(finalTokens("**open"))).toEqual([{ type: "text", text: "**open" }]);
        expect(normalize(finalTokens("[not a link"))).toEqual([{ type: "text", text: "[not a link" }]);
    });

    it("matches generated documents built from known segments", () => {
        let seed = 20240607;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const letters = "abcdefghijklmnopqrstuvwxyz";
        const word = (): string => {
            const length = 1 + (rand() % 5);
            let out = "";
            for (let i = 0; i < length; i += 1) out += letters[rand() % letters.length];
            return out;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const segments: Token[] = [];
            let text = "";
            const count = 1 + (rand() % 7);
            for (let i = 0; i < count; i += 1) {
                const kind = rand() % 6;
                const w = word();
                if (kind === 0) {
                    segments.push({ type: "text", text: w });
                    text += w;
                } else if (kind === 1) {
                    segments.push({ type: "strong", text: w });
                    text += `**${w}**`;
                } else if (kind === 2) {
                    segments.push({ type: "emphasis", text: w });
                    text += `*${w}*`;
                } else if (kind === 3) {
                    segments.push({ type: "code", text: w });
                    text += `\`${w}\``;
                } else if (kind === 4) {
                    segments.push({ type: "link", text: w, url: `https://${w}.dev` });
                    text += `[${w}](https://${w}.dev)`;
                } else {
                    const ch = w[0] as string;
                    segments.push({ type: "text", text: ch });
                    text += `\\${ch}`;
                }
            }
            expect(normalize(finalTokens(text)), text).toEqual(normalize(segments));
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(400);
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { text: 42 }, { text: "" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});

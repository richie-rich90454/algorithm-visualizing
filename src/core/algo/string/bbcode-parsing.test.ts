import { describe, expect, it } from "vitest";
import mod from "./bbcode-parsing";
import type { VisualFrame } from "@/types";

const TAGS: Record<string, string> = {
    b: "b",
    i: "i",
    u: "u",
    s: "s",
    quote: "blockquote",
    code: "code",
    url: "a",
};

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function outputOf(list: VisualFrame[]): string {
    const last = list[list.length - 1];
    return String(last?.meta.output ?? "");
}

/** Independent tokenizer-based oracle for well-formed BBCode. */
function oracle(text: string): string {
    const parts = text.split(/(\[[^\]]*\])/);
    let out = "";
    for (const part of parts) {
        if (part.startsWith("[") && part.endsWith("]")) {
            const body = part.slice(1, -1);
            if (body.startsWith("/")) {
                const name = body.slice(1);
                out += `</${TAGS[name] ?? name}>`;
            } else {
                const equals = body.indexOf("=");
                const name = equals === -1 ? body : body.slice(0, equals);
                const value = equals === -1 ? "" : body.slice(equals + 1);
                const html = TAGS[name] ?? name;
                const attribute = name === "url" ? "href" : "value";
                out += value ? `<${html} ${attribute}="${value}">` : `<${html}>`;
            }
        } else {
            out += part;
        }
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("BBCode Parsing", () => {
    it("matches the oracle on well-formed markup", () => {
        const cases = [
            "[b]Hello[/b] [i]world[/i]",
            "[b]bold[/b]",
            "[url=https://example.com]link[/url]",
            "[quote]hi[/quote]",
            "plain text only",
            "[u][i]nested[/i][/u]",
            "[code]x = 1[/code]",
        ];
        for (const text of cases) expect(outputOf(frames({ text }))).toBe(oracle(text));
    });

    it("does not throw on unbalanced markup", () => {
        for (const text of ["[/b]x", "[b]unclosed", "[unknown]y[/unknown]", "open [ alone"]) {
            expect(() => frames({ text })).not.toThrow();
        }
        expect(outputOf(frames({ text: "[b]unclosed" }))).toBe("<b>unclosed");
        expect(outputOf(frames({ text: "[/b]x" }))).toBe("</b>x");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames());
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});

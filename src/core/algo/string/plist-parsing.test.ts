/** ASCII plist values checked against an independent regex-tokenizing parser. */
import { describe, expect, it } from "vitest";
import mod from "./plist-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle: regex tokenizer plus a compact recursive parser. */
function reference(text: string): unknown {
    const stripped = text.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const tokens = stripped.match(/"[^"]*"|<[^>]*>|[{}()=;,]|[^\s{}()=;,"<>]+/g) ?? [];
    let index = 0;
    const unquote = (token: string): string => (token.startsWith('"') ? token.slice(1, -1) : token);

    const value = (): unknown => {
        const token = tokens[index];
        index += 1;
        if (token === "{") {
            const dict: Record<string, unknown> = {};
            while (index < tokens.length && tokens[index] !== "}") {
                const key = unquote(tokens[index] as string);
                index += 1;
                if (tokens[index] === "=") index += 1;
                dict[key] = value();
                if (tokens[index] === ";") index += 1;
            }
            index += 1;
            return dict;
        }
        if (token === "(") {
            const array: unknown[] = [];
            while (index < tokens.length && tokens[index] !== ")") {
                array.push(value());
                if (tokens[index] === ",") index += 1;
            }
            index += 1;
            return array;
        }
        if (token && token.startsWith("<")) return { data: token.slice(1, -1) };
        return unquote(token ?? "");
    };

    const values: unknown[] = [];
    while (index < tokens.length) values.push(value());
    return values.length === 1 ? values[0] : values;
}

describe("ASCII Property List Parsing", () => {
    const samples = [
        (mod.defaultInput as { text: string }).text,
        "( a, b, ( c, d ) )",
        "{ x = 1; y = ( 2, <deadbeef> ); nested = { z = YES; }; }",
        "simple",
    ];

    for (const [index, text] of samples.entries()) {
        it(`matches the reference parser for sample ${index}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, index === 0);
            const result = frames[frames.length - 1]?.meta.result;
            expect(result).toEqual(reference(text));
        });
    }

    it("does not throw on unbalanced input", () => {
        const frames = [...mod.run({ text: '{ a = ( b, c; d = <12' })];
        checkFrames(frames, false);
        const final = frames[frames.length - 1];
        expect(final?.meta.error).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(JSON.stringify(second[second.length - 1]?.meta)).toBe(JSON.stringify(first[first.length - 1]?.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

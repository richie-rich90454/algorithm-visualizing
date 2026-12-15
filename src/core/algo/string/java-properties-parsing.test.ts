/** Java properties parsing: independent line-folding oracle, escapes, duplicates, frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./java-properties-parsing";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

// Independent oracle: fold physical lines, then split and unescape each logical line.
function unescape(text: string): string {
    let out = "";
    for (let i = 0; i < text.length; i += 1) {
        if (text[i] !== "\\") { out += text[i]; continue; }
        i += 1;
        const next = text[i] ?? "\\";
        if (next === "u") {
            const hex = text.slice(i + 1, i + 5);
            if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += String.fromCharCode(Number.parseInt(hex, 16)); i += 4; }
            else out += "u";
        } else out += ({ t: "\t", n: "\n", r: "\r", f: "\f" } as Record<string, string>)[next] ?? next;
    }
    return out;
}

function reference(text: string): Record<string, string> {
    const logicals: string[] = [];
    let current = "";
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.replace(/^\s+/, "");
        if (current === "") {
            if (line === "" || line.startsWith("#") || line.startsWith("!")) continue;
            current = line;
        } else current += line;
        let trailing = 0;
        for (let i = current.length - 1; i >= 0 && current[i] === "\\"; i -= 1) trailing += 1;
        if (trailing % 2 === 1) { current = current.slice(0, -1); continue; }
        logicals.push(current);
        current = "";
    }
    if (current !== "") logicals.push(current);

    const map: Record<string, string> = {};
    for (const line of logicals) {
        let sep = -1;
        for (let i = 0; i < line.length; i += 1) {
            if (line[i] === "\\") { i += 1; continue; }
            if ("=: \t\f".includes(line[i] ?? "")) { sep = i; break; }
        }
        if (sep < 0) sep = line.length;
        const key = line.slice(0, sep);
        let j = sep;
        while (j < line.length && " \t\f".includes(line[j] ?? "")) j += 1;
        if (line[j] === "=" || line[j] === ":") j += 1;
        while (j < line.length && " \t\f".includes(line[j] ?? "")) j += 1;
        map[unescape(key)] = unescape(line.slice(j));
    }
    return map;
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1]!;
}

describe("Java Properties Parsing", () => {
    it("agrees with an independent parser on the default file", () => {
        const expected = reference(String((mod.defaultInput as Record<string, unknown>).properties));
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(JSON.parse(String(last(frames).meta["serialized"]))).toEqual(expected);
        expect(last(frames).meta["entries"]).toBe(Object.keys(expected).length);
    });

    it("handles separators, escapes, continuations, and duplicates", () => {
        const cases = [
            "a=b",
            "a: b",
            "a b",
            "a\\ b = c",
            "a=\\u0041",
            "a=one\\\n   two",
            "#x\na=1\n!y\nb=2",
            "a=1\na=2",
            "a=",
            "a",
            "trail=1\\",
        ];
        for (const properties of cases) {
            const frames = [...mod.run({ properties })];
            checkFrames(frames);
            expect(JSON.parse(String(last(frames).meta["serialized"]))).toEqual(reference(properties));
        }
    });

    it("handles an input with no entries", () => {
        const frames = [...mod.run({ properties: "\n" })];
        expect(last(frames).meta["entries"]).toBe(0);
        expect(last(frames).meta["serialized"]).toBe("{}");
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

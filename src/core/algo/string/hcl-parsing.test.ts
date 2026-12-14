/** Independent HCL attribute oracle, frame shape, line coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./hcl-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

type OracleValue = string | number | boolean | OracleValue[];

function splitElements(body: string): string[] {
    const out: string[] = [];
    let quoted = false;
    let buffer = "";
    for (const char of body) {
        if (char === '"') quoted = !quoted;
        if (char === "," && !quoted) {
            out.push(buffer.trim());
            buffer = "";
        } else {
            buffer += char;
        }
    }
    if (buffer.trim().length > 0) out.push(buffer.trim());
    return out;
}

function oracleValue(raw: string): OracleValue {
    const text = raw.trim();
    if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) return text.substring(1, text.length - 1);
    if (text === "true") return true;
    if (text === "false") return false;
    if (text.startsWith("[") && text.endsWith("]")) return splitElements(text.substring(1, text.length - 1)).map(oracleValue);
    const numeric = Number(text);
    return text.length > 0 && !Number.isNaN(numeric) ? numeric : text;
}

function oracle(source: string): Record<string, OracleValue> {
    const result: Record<string, OracleValue> = {};
    for (const line of source.split("\n")) {
        const text = line.trim();
        if (text.length === 0 || text.startsWith("#") || text.startsWith("//")) continue;
        const eq = text.indexOf("=");
        if (eq < 0) continue;
        const key = text.substring(0, eq).trim();
        result[key] = oracleValue(text.substring(eq + 1));
    }
    return result;
}

describe("HCL Parsing", () => {
    const defaultSource = (mod.defaultInput as { source: string }).source;
    const cases = [
        defaultSource,
        "# only a comment\n",
        "a = 1\nb = false\n",
        'x = "hello world"\n',
        "list = [1, 2, 3]\n",
        "neg = -5\n",
        "empty = []\n",
    ];

    for (const source of cases) {
        it(`matches the oracle for ${JSON.stringify(source.slice(0, 24))}`, () => {
            const frames = [...mod.run({ source })];
            checkFrames(frames, source.includes("="));
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["result"]).toEqual(oracle(source));
            expect(final?.["attributes"]).toBe(Object.keys(oracle(source)).length);
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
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

/** Brute-force decode, frame shape, termination, and determinism for Bencode. */
import { describe, expect, it } from "vitest";
import mod from "./bencode-parser";
import type { VisualFrame } from "@/types";

type StackEntry =
    | { kind: "list"; value: unknown[] }
    | { kind: "dict"; value: Record<string, unknown>; key: string | null };

/** Independent iterative decoder: containers live on an explicit stack. */
function decode(text: string): unknown {
    const stack: StackEntry[] = [];
    let result: unknown;
    let i = 0;
    const attach = (value: unknown): void => {
        const top = stack[stack.length - 1];
        if (!top) {
            result = value;
        } else if (top.kind === "list") {
            top.value.push(value);
        } else if (top.key === null) {
            top.key = String(value);
        } else {
            top.value[top.key] = value;
            top.key = null;
        }
    };
    while (i < text.length) {
        const ch = text[i] as string;
        if (ch >= "0" && ch <= "9") {
            let j = i;
            while (j < text.length && (text[j] as string) >= "0" && (text[j] as string) <= "9") j += 1;
            const length = Number(text.slice(i, j));
            const value = text.slice(j + 1, j + 1 + length);
            i = j + 1 + length;
            attach(value);
        } else if (ch === "i") {
            const end = text.indexOf("e", i);
            const value = Number(text.slice(i + 1, end));
            i = end + 1;
            attach(value);
        } else if (ch === "l") {
            stack.push({ kind: "list", value: [] });
            i += 1;
        } else if (ch === "d") {
            stack.push({ kind: "dict", value: {}, key: null });
            i += 1;
        } else if (ch === "e") {
            const done = stack.pop();
            i += 1;
            if (done) attach(done.value);
        } else {
            throw new Error(`unexpected character ${ch}`);
        }
    }
    return result;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(input: unknown): VisualFrame["meta"] {
    const list = frames(input);
    return list[list.length - 1]?.meta ?? {};
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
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
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Bencode Parser", () => {
    const valid = [
        "i42e",
        "0:",
        "4:spam",
        "le",
        "de",
        "l4:spami42ee",
        "d3:agei30e4:tagsl1:a1:bee",
        "d1:ad1:bi2eee",
    ];

    for (const text of valid) {
        it(`decodes ${JSON.stringify(text)} like the reference decoder`, () => {
            const list = frames({ text });
            checkShape(list, text === (mod.defaultInput as { text: string }).text);
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["valid"]).toBe(true);
            expect(meta?.["value"]).toEqual(decode(text));
        });
    }

    const invalid = ["i12", "4:abc", "d1:ae", "x", "l", ""];

    for (const text of invalid) {
        it(`rejects ${JSON.stringify(text)} without throwing`, () => {
            const list = frames({ text });
            checkShape(list, false);
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["valid"]).toBe(false);
            expect(meta?.["errorAt"]).toBeGreaterThanOrEqual(0);
        });
    }

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});

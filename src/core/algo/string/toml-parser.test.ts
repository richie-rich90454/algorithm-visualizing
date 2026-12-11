/**
 * toml-parser.test.ts
 * Correctness is checked against hand-computed documents and against a
 * round-trip oracle that serializes a known object to TOML and parses it back.
 * Frame shape, determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./toml-parser";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(text: string): VisualFrame["meta"] {
    const all = frames({ text });
    return all[all.length - 1]!.meta;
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

describe("TOML Parser", () => {
    it("parses a document with a table, an array, and typed values", () => {
        const text = 'title = "demo"\nnums = [1, 2, 3]\n[server]\nport = 8080\nenabled = true';
        const meta = finalMeta(text);
        expect(meta["valid"]).toBe(true);
        expect(meta["errorAt"]).toBe(-1);
        expect(meta["result"]).toEqual({
            title: "demo",
            nums: [1, 2, 3],
            server: { port: 8080, enabled: true },
        });
        expect(meta["pairs"]).toBe(4);
    });

    it("handles comments, dotted tables, escapes, and nested arrays", () => {
        const text = [
            "# leading comment",
            'a = 1 # trailing comment',
            's = "line\\nbreak"',
            "nested = [1, [2, 3]]",
            "[x.y]",
            "z = false",
        ].join("\n");
        const meta = finalMeta(text);
        expect(meta["valid"]).toBe(true);
        expect(meta["result"]).toEqual({
            a: 1,
            s: "line\nbreak",
            nested: [1, [2, 3]],
            x: { y: { z: false } },
        });
    });

    it("rejects malformed documents without throwing", () => {
        const bad = ["a = ", "a = @", 'a = "unterminated', "a 1", "[ok]\nb = "];
        for (const text of bad) {
            const meta = finalMeta(text);
            expect(meta["valid"], text).toBe(false);
            expect(meta["errorAt"] as number, text).toBeGreaterThanOrEqual(0);
        }
    });

    it("round-trips generated documents", () => {
        let seed = 424242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const words = ["alpha", "beta", "gamma", "delta", "omega"];
        for (let trial = 0; trial < 60; trial += 1) {
            const pairs: Array<[string, unknown]> = [];
            const expected: Record<string, unknown> = {};
            const count = 1 + (rand() % 6);
            for (let i = 0; i < count; i += 1) {
                const key = `k${i}`;
                const kind = rand() % 4;
                let value: unknown;
                if (kind === 0) value = rand() % 1000;
                else if (kind === 1) value = rand() % 2 === 0;
                else if (kind === 2) value = words[rand() % words.length];
                else value = [rand() % 10, rand() % 10, rand() % 10];
                pairs.push([key, value]);
                expected[key] = value;
            }
            const lines = pairs.map(([key, value]) => {
                if (Array.isArray(value)) return `${key} = [${value.join(", ")}]`;
                if (typeof value === "string") return `${key} = "${value}"`;
                return `${key} = ${String(value)}`;
            });
            const text = lines.join("\n");
            const meta = finalMeta(text);
            expect(meta["valid"], text).toBe(true);
            expect(meta["result"], text).toEqual(expected);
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

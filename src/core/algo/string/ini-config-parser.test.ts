/** Independent INI reader, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./ini-config-parser";
import type { VisualFrame } from "@/types";

/** Independent reducer: regex per line, no shared code with the module. */
function reference(text: string): Record<string, Record<string, string>> {
    const out: Record<string, Record<string, string>> = {};
    let section = "global";
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line.length === 0 || line.startsWith(";") || line.startsWith("#")) continue;
        const header = /^\[([^\]]+)\]$/.exec(line);
        if (header) {
            section = (header[1] as string).trim();
            out[section] = out[section] ?? {};
            continue;
        }
        const equals = line.indexOf("=");
        if (equals < 0) continue;
        const key = line.slice(0, equals).trim();
        let value = line.slice(equals + 1).trim();
        value = value.replace(/\s[;#].*$/, "").trim();
        if (
            value.length >= 2 &&
            (value[0] === '"' || value[0] === "'") &&
            value[0] === value[value.length - 1]
        ) {
            value = value.slice(1, -1);
        }
        out[section] = out[section] ?? {};
        out[section][key] = value;
    }
    return out;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

describe("INI Configuration Parser", () => {
    const cases = [
        (mod.defaultInput as { text: string }).text,
        "[a]\r\nk=1\r\nk=2",
        "; only a comment",
        '[s]\nquoted = "hello world"\ninline = value ; trailing\n# hash\nempty =',
        "top = 1\n[s]\nx = 'y'",
    ];

    for (const text of cases) {
        it(`matches the reference reader for ${JSON.stringify(text.slice(0, 24))}`, () => {
            const list = frames({ text });
            checkShape(list, text === (mod.defaultInput as { text: string }).text);
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["config"]).toEqual(reference(text));
        });
    }

    it("replaces duplicate keys with the last value", () => {
        const list = frames({ text: "[a]\nk=1\nk=2" });
        const config = list[list.length - 1]?.meta["config"] as Record<
            string,
            Record<string, string>
        >;
        expect(config["a"]?.["k"]).toBe("2");
    });

    it("does not pollute object prototypes from section names", () => {
        const list = frames({ text: "[constructor]\nx = 1\n[__proto__]\ny = 2" });
        const config = list[list.length - 1]?.meta["config"] as Record<
            string,
            Record<string, string>
        >;
        expect(config["constructor"]?.["x"]).toBe("1");
        expect(Object.prototype.hasOwnProperty.call(config, "__proto__")).toBe(true);
        expect(({} as Record<string, unknown>)["y"]).toBeUndefined();
    });

    it("reports malformed lines", () => {
        const list = frames({ text: "[a]\nnot an assignment" });
        const meta = list[list.length - 1]?.meta;
        expect(meta?.["invalid"]).toEqual([2]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});

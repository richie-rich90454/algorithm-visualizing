/** JSON Schema verdicts checked against an independent mini-validator. */
import { describe, expect, it } from "vitest";
import mod from "./json-schema-validation";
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

type AnySchema = { [key: string]: unknown };

/** Independent oracle: a compact recursive validator for the same subset. */
function oracle(instance: unknown, schema: AnySchema): boolean {
    const kind = (value: unknown): string =>
        value === null ? "null" : Array.isArray(value) ? "array" : typeof value === "object" ? "object" : typeof value;
    const isType = (value: unknown, type: string): boolean => {
        if (type === "integer") return typeof value === "number" && Number.isInteger(value);
        if (type === "number") return typeof value === "number";
        if (type === "object") return kind(value) === "object";
        return kind(value) === type;
    };
    const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

    if (schema.type !== undefined) {
        const types = Array.isArray(schema.type) ? schema.type : [schema.type];
        if (!types.some((type) => isType(instance, String(type)))) return false;
    }
    if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => equal(candidate, instance))) return false;
    if (typeof instance === "number") {
        if (typeof schema.minimum === "number" && instance < schema.minimum) return false;
        if (typeof schema.maximum === "number" && instance > schema.maximum) return false;
    }
    if (typeof instance === "string") {
        if (typeof schema.minLength === "number" && instance.length < schema.minLength) return false;
        if (typeof schema.maxLength === "number" && instance.length > schema.maxLength) return false;
        if (typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(instance)) return false;
    }
    if (Array.isArray(instance)) {
        if (typeof schema.minItems === "number" && instance.length < schema.minItems) return false;
        if (typeof schema.maxItems === "number" && instance.length > schema.maxItems) return false;
        if (schema.items !== undefined && !instance.every((item) => oracle(item, schema.items as AnySchema))) return false;
    }
    if (instance !== null && typeof instance === "object" && !Array.isArray(instance)) {
        const record = instance as Record<string, unknown>;
        if (Array.isArray(schema.required) && schema.required.some((key) => !(String(key) in record))) return false;
        const properties = (schema.properties ?? {}) as Record<string, AnySchema>;
        for (const [key, child] of Object.entries(properties)) {
            if (key in record && !oracle(record[key], child)) return false;
        }
        if (schema.additionalProperties === false) {
            const extra = Object.keys(record).filter((key) => !(key in properties));
            if (extra.length > 0) return false;
        }
    }
    if (Array.isArray(schema.anyOf) && !schema.anyOf.some((branch) => oracle(instance, branch as AnySchema))) return false;
    return true;
}

describe("JSON Schema Validation", () => {
    const cases: Array<[string, unknown, AnySchema]> = [
        ["default", (mod.defaultInput as { instance: unknown }).instance, (mod.defaultInput as { schema: AnySchema }).schema],
        ["integer accepts 4", 4, { type: "integer" }],
        ["integer rejects 4.5", 4.5, { type: "integer" }],
        ["array of strings", ["a", "b"], { type: "array", items: { type: "string" } }],
        ["array rejects a number", ["a", 2], { type: "array", items: { type: "string" } }],
        ["anyOf accepts boolean", true, { anyOf: [{ type: "string" }, { type: "boolean" }] }],
        ["anyOf rejects null", null, { anyOf: [{ type: "string" }, { type: "boolean" }] }],
        ["enum hit", "admin", { enum: ["admin", "user"] }],
        ["enum miss", "guest", { enum: ["admin", "user"] }],
        ["additionalProperties rejects", { a: 1, b: 2 }, { properties: { a: { type: "number" } }, additionalProperties: false }],
        ["range rejects", 12, { type: "number", minimum: 0, maximum: 10 }],
        ["pattern rejects", "ada", { type: "string", pattern: "^[A-Z]" }],
    ];

    for (const [name, instance, schema] of cases) {
        it(`agrees with the oracle: ${name}`, () => {
            const frames = [...mod.run({ schema, instance })];
            checkFrames(frames, name === "default");
            const final = frames[frames.length - 1];
            expect(final?.meta.valid).toBe(oracle(instance, schema));
        });
    }

    it("reports the failing nickname in the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1];
        expect(final?.meta.valid).toBe(false);
        expect((final?.meta.errors as string[]).some((message) => message.includes("nickname"))).toBe(true);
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

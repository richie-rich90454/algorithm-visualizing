/** Independent expected results, frame shape, and termination for JSON Patch. */
import { describe, expect, it } from "vitest";
import mod from "./json-patch-application";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function lastDocument(list: VisualFrame[]): unknown {
    const last = list[list.length - 1];
    return JSON.parse(String(last?.meta["document"] ?? "null"));
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("JSON Patch application", () => {
    it("applies the default patch to the expected document", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        expect(lastDocument(list)).toEqual({
            user: {
                name: "Grace",
                roles: ["editor", "owner"],
                active: true,
                displayName: "Grace",
                version: 1,
            },
        });
    });

    it("handles the root pointer and object members", () => {
        const list = frames({
            document: { a: 1 },
            patch: [
                { op: "add", path: "/b", value: 2 },
                { op: "replace", path: "/a", value: 3 },
            ],
        });
        expect(lastDocument(list)).toEqual({ a: 3, b: 2 });

        const root = frames({ document: { a: 1 }, patch: [{ op: "replace", path: "", value: [1, 2] }] });
        expect(lastDocument(root)).toEqual([1, 2]);
    });

    it("supports copy and move between containers", () => {
        const list = frames({
            document: { xs: [10, 20], ys: [] },
            patch: [
                { op: "copy", from: "/xs/1", path: "/ys/-" },
                { op: "move", from: "/xs/0", path: "/ys/0" },
            ],
        });
        expect(lastDocument(list)).toEqual({ xs: [20], ys: [10, 20] });
    });

    it("undoes an add with the matching remove", () => {
        const base = { k: [1, 2] };
        const list = frames({
            document: base,
            patch: [
                { op: "add", path: "/k/1", value: 9 },
                { op: "remove", path: "/k/1" },
            ],
        });
        expect(lastDocument(list)).toEqual(base);
    });

    it("stops cleanly when a test fails", () => {
        const list = frames({
            document: { a: 1 },
            patch: [
                { op: "replace", path: "/a", value: 2 },
                { op: "test", path: "/a", value: 1 },
            ],
        });
        const last = list[list.length - 1];
        expect(last?.meta["ok"]).toBe(false);
        expect(lastDocument(list)).toEqual({ a: 2 });
    });

    it("reports bad pointers without throwing", () => {
        for (const patch of [
            [{ op: "remove", path: "/missing" }],
            [{ op: "add", path: "/arr/5", value: 1 }],
            [{ op: "move", from: "/a", path: "/a/b" }],
            [{ op: "nope", path: "/a" }],
        ]) {
            const list = frames({ document: { a: { b: 1 }, arr: [1] }, patch });
            expect(list.length).toBeGreaterThan(0);
            expect(list[list.length - 1]?.meta["ok"]).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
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

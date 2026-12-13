/** Independent class-file header reader, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./java-class-file-parsing";
import type { VisualFrame } from "@/types";

/** Minimal independent reader built directly on DataView. */
function oracle(hex: string): { cpCount: number; className: string; superName: string } {
    const bytes = Uint8Array.from((hex.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0)).toBe(0xcafebabe);
    const cpCount = view.getUint16(8);
    let pos = 10;
    const utf8: string[] = [];
    const classes: number[] = [];
    for (let index = 1; index < cpCount; index += 1) {
        const tag = view.getUint8(pos);
        pos += 1;
        if (tag === 1) {
            const length = view.getUint16(pos);
            pos += 2;
            utf8[index] = new TextDecoder().decode(bytes.slice(pos, pos + length));
            pos += length;
        } else if (tag === 7) {
            classes[index] = view.getUint16(pos);
            pos += 2;
        } else if (tag === 5 || tag === 6) {
            pos += 8;
            index += 1;
        } else if (tag === 3 || tag === 4 || tag === 9 || tag === 10 || tag === 11 || tag === 12 || tag === 17 || tag === 18) {
            pos += 4;
        } else if (tag === 8 || tag === 16 || tag === 19 || tag === 20) {
            pos += 2;
        } else if (tag === 15) {
            pos += 3;
        } else {
            throw new Error(`unexpected tag ${tag}`);
        }
    }
    const thisClass = view.getUint16(pos);
    const superClass = view.getUint16(pos + 2);
    return {
        cpCount,
        className: utf8[classes[thisClass] ?? 0] ?? "",
        superName: utf8[classes[superClass] ?? 0] ?? "",
    };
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

describe("Java Class File Parsing", () => {
    it("matches the independent reader on the default class", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        const final = list[list.length - 1]?.meta;
        const expected = oracle((mod.defaultInput as { hex: string }).hex);
        expect(final?.["magicOk"]).toBe(true);
        expect(final?.["errorAt"]).toBe(-1);
        expect(final?.["result"]).toBe("accepted");
        expect(final?.["cpCount"]).toBe(expected.cpCount);
        expect(final?.["className"]).toBe(expected.className);
        expect(final?.["superName"]).toBe(expected.superName);
        expect(final?.["methods"]).toBe(0);
    });

    it("rejects a bad magic number without throwing", () => {
        const list = frames({ hex: "0000000000000000" });
        checkShape(list, false);
        const final = list[list.length - 1]?.meta;
        expect(final?.["magicOk"]).toBe(false);
        expect(final?.["errorAt"]).toBe(0);
        expect(final?.["result"]).toBe("rejected");
    });

    it("rejects a truncated file without throwing", () => {
        const list = frames({ hex: "cafebabe0000" });
        checkShape(list, false);
        expect(list[list.length - 1]?.meta["errorAt"]).toBeGreaterThanOrEqual(0);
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

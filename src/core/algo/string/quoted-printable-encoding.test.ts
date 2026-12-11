/**
 * quoted-printable-encoding.test.ts
 * Round-trips through an independent quoted-printable decoder written here,
 * plus line-length, frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./quoted-printable-encoding";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function encoded(text: string): string {
    const all = frames({ text });
    const last = all[all.length - 1]!;
    const id = last.entities.map((entity) => entity.label).join("");
    return id.replace(/↵/g, "\n");
}

/** Independent decoder: strip soft breaks, then expand =XX escapes. */
function decode(qp: string): string {
    const bytes: number[] = [];
    let i = 0;
    while (i < qp.length) {
        const ch = qp[i] as string;
        if (ch === "=") {
            if (qp[i + 1] === "\n") {
                i += 2;
                continue;
            }
            if (qp[i + 1] === "\r" && qp[i + 2] === "\n") {
                i += 3;
                continue;
            }
            const pair = qp.slice(i + 1, i + 3);
            expect(pair, qp).toMatch(/^[0-9A-Fa-f]{2}$/);
            bytes.push(parseInt(pair, 16));
            i += 3;
            continue;
        }
        if (ch === "\n") {
            bytes.push(0x0a);
            i += 1;
            continue;
        }
        bytes.push(ch.charCodeAt(0));
        i += 1;
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
}

function checkShape(list: VisualFrame[], coverAll = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) expect(entity.type).toBe("character");
    });
    for (let i = 0; coverAll && i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Quoted-Printable Encoding", () => {
    it("encodes the documented small examples", () => {
        expect(encoded("=")).toBe("=3D");
        expect(encoded("é")).toBe("=C3=A9");
        expect(encoded("A B")).toBe("A B");
        expect(encoded("A ")).toBe("A=20");
        expect(encoded("A\nB")).toBe("A\nB");
        expect(encoded("\t")).toBe("=09");
        expect(encoded("\u0000")).toBe("=00");
    });

    it("round-trips seeded random text through an independent decoder", () => {
        let seed = 1234567;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = ['a', 'Z', '0', ' ', '\t', '\n', '=', 'é', '😀', '\u0001', '%', '~'];
        for (let trial = 0; trial < 120; trial += 1) {
            const length = rand() % 60;
            let text = "";
            for (let i = 0; i < length; i += 1) text += alphabet[rand() % alphabet.length];
            const qp = encoded(text);
            expect(decode(qp), JSON.stringify(text)).toBe(text);
        }
    });

    it("keeps every line within 76 columns and never ends one with whitespace", () => {
        for (const text of [
            "A=é: The quick brown fox jumps over the lazy dog while 100% of the crowd watches! ",
            "one long line ".repeat(20),
            "tab\tand\ttabs\t".repeat(10),
        ]) {
            for (const line of encoded(text).split("\n")) {
                expect(line.length).toBeLessThanOrEqual(76);
                expect(/[ \t]$/.test(line), line).toBe(false);
            }
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
        checkShape(frames({ text: "" }), false);
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(60);
        }
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { text: 42 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});

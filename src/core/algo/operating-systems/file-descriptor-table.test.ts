/**
 * file-descriptor-table.test.ts - Independent slot simulation, allocation
 * properties, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./file-descriptor-table";
import type { VisualFrame } from "@/types";

type Op =
    | { op: "open"; file: string }
    | { op: "close"; fd: number }
    | { op: "dup"; fd: number };

interface Case {
    slots: number;
    operations: Op[];
}

/** Re-simulate the table with plain strings and the lowest-free rule. */
function reference(testCase: Case): { table: string[]; peak: number; openCount: number } {
    const table: Array<string | null> = Array.from({ length: testCase.slots }, () => null);
    let nextId = 1;
    let openCount = 0;
    let peak = 0;
    for (const operation of testCase.operations) {
        if (operation.op === "open") {
            const slot = table.indexOf(null);
            if (slot >= 0) {
                table[slot] = `${operation.file}#${nextId}`;
                nextId += 1;
                openCount += 1;
            }
        } else if (operation.op === "close") {
            if (operation.fd >= 0 && operation.fd < table.length && table[operation.fd] !== null) {
                table[operation.fd] = null;
                openCount -= 1;
            }
        } else if (operation.fd >= 0 && operation.fd < table.length && table[operation.fd] !== null) {
            const slot = table.indexOf(null);
            if (slot >= 0) {
                table[slot] = table[operation.fd] ?? null;
                openCount += 1;
            }
        }
        peak = Math.max(peak, openCount);
    }
    return { table: table.map((entry) => entry ?? "-"), peak, openCount };
}

function checkFrames(frames: VisualFrame[], slots: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(slots);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(1);
        expect(frame.meta["cols"]).toBe(slots);
        const table = frame.meta["table"] as string[];
        expect(table.length).toBe(slots);
        expect(table.filter((entry) => entry !== "-").length).toBe(Number(frame.meta["openCount"]));
    });
}

describe("File Descriptor Table", () => {
    const cases: Case[] = [
        {
            slots: 8,
            operations: [
                { op: "open", file: "log.txt" },
                { op: "open", file: "data.bin" },
                { op: "close", fd: 1 },
                { op: "open", file: "net.sock" },
                { op: "dup", fd: 0 },
                { op: "close", fd: 3 },
                { op: "open", file: "tmp.cache" },
            ],
        },
        {
            slots: 3,
            operations: [
                { op: "open", file: "a" },
                { op: "open", file: "b" },
                { op: "open", file: "c" },
                { op: "open", file: "d" },
                { op: "close", fd: 0 },
                { op: "dup", fd: 1 },
            ],
        },
    ];

    it("matches an independent slot simulation", () => {
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.slots);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase);
            expect(final?.["table"]).toEqual(expected.table);
            expect(final?.["peak"]).toBe(expected.peak);
            expect(final?.["openCount"]).toBe(expected.openCount);
        }
    });

    it("always allocates the lowest free slot", () => {
        const frames = [...mod.run(cases[0]!)];
        for (const frame of frames.filter((item) => item.codeLineNumber === 3 || item.codeLineNumber === 5)) {
            const changed = frame.entities.findIndex((entity) => entity.state === "comparing");
            expect(changed).toBeGreaterThanOrEqual(0);
            const table = frame.meta["table"] as string[];
            expect(table.slice(0, changed).every((entry) => entry !== "-")).toBe(true);
        }
    });

    it("shares one object id between a descriptor and its duplicate", () => {
        const frames = [...mod.run(cases[0]!)];
        const dup = frames.find((frame) => frame.codeLineNumber === 5);
        const table = dup?.meta["table"] as string[];
        const source = table[0];
        expect(source).toBeDefined();
        expect(table.filter((entry) => entry === source).length).toBeGreaterThanOrEqual(2);
    });

    it("references every pseudocode line at least once", () => {
        const frames = [...mod.run(cases[0]!)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(cases[1]!)];
        const second = [...mod.run(cases[1]!)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});

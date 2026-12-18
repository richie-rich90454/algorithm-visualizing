/**
 * signal-delivery.test.ts - Independent state-machine oracle, mask and
 * priority behavior, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./signal-delivery";
import type { VisualFrame } from "@/types";

interface Input {
    blocked: string[];
    events: string[];
}

const NUMBER: Record<string, number> = { SIGINT: 2, SIGUSR1: 10, SIGUSR2: 12, SIGTERM: 15 };

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent replay of the pending / blocked / handling state machine. */
function oracle({ blocked: initial, events }: Input): {
    delivered: string[];
    pending: string[];
    blocked: string[];
    handling: string | null;
} {
    const blocked = new Set(initial);
    const pending = new Set<string>();
    const delivered: string[] = [];
    let handling: string | null = null;
    const lowest = (): string | null => {
        const ready = [...pending].filter((name) => !blocked.has(name));
        ready.sort((a, b) => (NUMBER[a] as number) - (NUMBER[b] as number));
        return ready[0] ?? null;
    };
    const start = (name: string): void => {
        pending.delete(name);
        handling = name;
        delivered.push(name);
    };
    for (const event of events) {
        const [verb, name] = event.split(/\s+/);
        if (verb === "raise" && name !== undefined && NUMBER[name] !== undefined) {
            if (blocked.has(name) || handling !== null) pending.add(name);
            else start(name);
        } else if (verb === "block" && name !== undefined && NUMBER[name] !== undefined) {
            blocked.add(name);
        } else if (verb === "unblock" && name !== undefined && NUMBER[name] !== undefined) {
            blocked.delete(name);
            if (handling === null) {
                const next = lowest();
                if (next) start(next);
            }
        } else if (verb === "return") {
            handling = null;
            const next = lowest();
            if (next) start(next);
        }
    }
    const order = (a: string, b: string): number => (NUMBER[a] as number) - (NUMBER[b] as number);
    return {
        delivered,
        pending: [...pending].sort(order),
        blocked: [...blocked].sort(order),
        handling,
    };
}

describe("Signal delivery", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent state-machine oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["delivered"]).toEqual(expected.delivered);
        expect(last.meta["pending"]).toEqual(expected.pending);
        expect(last.meta["blocked"]).toEqual(expected.blocked);
        expect(last.meta["handling"]).toBe(expected.handling);
    });

    it("withholds a blocked signal until it is unblocked", () => {
        const events = ["raise SIGINT", "unblock SIGINT"];
        const frames = collect({ blocked: ["SIGINT"], events });
        const raised = frames.find((frame) =>
            String(frame.description).startsWith("SIGINT is blocked"),
        )!;
        expect(raised.meta["delivered"]).toEqual([]);
        expect(raised.meta["pending"]).toEqual(["SIGINT"]);
        expect(frames.at(-1)!.meta["delivered"]).toEqual(["SIGINT"]);
    });

    it("delivers the lowest-numbered pending signal first", () => {
        const events = [
            "block SIGINT",
            "block SIGUSR1",
            "raise SIGUSR1",
            "raise SIGINT",
            "unblock SIGINT",
            "unblock SIGUSR1",
            "return",
        ];
        const last = collect({ blocked: [], events }).at(-1)!;
        const delivered = last.meta["delivered"] as string[];
        expect(delivered.indexOf("SIGINT")).toBeLessThan(delivered.indexOf("SIGUSR1"));
    });

    it("never delivers a signal while its handler runs", () => {
        const frames = collect(input);
        for (const frame of frames) {
            const handling = frame.meta["handling"] as string | null;
            const delivered = frame.meta["delivered"] as string[];
            if (handling !== null) expect(delivered.at(-1)).toBe(handling);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
            expect(frame.entities).toHaveLength(5);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

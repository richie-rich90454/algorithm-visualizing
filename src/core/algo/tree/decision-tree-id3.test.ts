import { describe, expect, it } from "vitest";
import decisionTreeId3 from "./decision-tree-id3";

type Row = Record<string, string>;

function entropy(rows: Row[], target: string): number {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row[target]!, (counts.get(row[target]!) ?? 0) + 1);
    let h = 0;
    for (const count of counts.values()) {
        const p = count / rows.length;
        h -= p * (Math.log(p) / Math.LN2);
    }
    return h;
}

function gain(rows: Row[], attr: string, target: string): number {
    const groups = new Map<string, Row[]>();
    for (const row of rows) {
        const value = row[attr]!;
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value)!.push(row);
    }
    let rest = 0;
    for (const group of groups.values()) {
        rest += (group.length / rows.length) * entropy(group, target);
    }
    return entropy(rows, target) - rest;
}

describe("DecisionTreeId3", () => {
    it("yields at least one frame", () => {
        const generator = decisionTreeId3.run(decisionTreeId3.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = decisionTreeId3.run(decisionTreeId3.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("splits on the maximum-gain attribute", () => {
        const input = decisionTreeId3.defaultInput as { rows: Row[]; target: string };
        const frames = [...decisionTreeId3.run(input)];
        const final = frames[frames.length - 1]!;
        const attrs = Object.keys(input.rows[0]!).filter((attr) => attr !== input.target);
        const best = attrs.reduce((a, b) =>
            gain(input.rows, b, input.target) > gain(input.rows, a, input.target) ? b : a,
        );
        expect(final.meta["rootSplit"]).toBe(best);
        expect(best).toBe("Humidity");
    });

    it("labels an impure branch by the majority class, not the alphabetically first", () => {
        const rows: Row[] = [
            { A: "x", T: "N" },
            { A: "x", T: "Y" },
            { A: "x", T: "Y" },
        ];
        const frames = [...decisionTreeId3.run({ rows, target: "T" })];
        const labels = frames[frames.length - 1]!.entities.map((entity) => entity.label);
        expect(labels).toContain("x→Y");
    });
});

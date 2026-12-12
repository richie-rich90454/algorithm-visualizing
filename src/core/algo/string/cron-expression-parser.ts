/**
 * cron-expression-parser.ts - Expand a five-field cron expression.
 *
 * A cron expression has five whitespace-separated fields: minute, hour, day
 * of month, month, and day of week. Each field is a comma list of items, where
 * an item is a value, a range a-b, or either of those with a step /s, and '*'
 * stands for the field's full range. Expanding a field means collecting every
 * allowed value into a set, after which the number of matching schedules is
 * the product of the five set sizes.
 *
 *   Time:  O(fields · values) for the maximum value ranges
 *   Space: O(values) for the five sets
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface FieldSpec {
    name: string;
    min: number;
    max: number;
}

interface Event {
    codeLine: number;
    field: number;
    description: string;
}

interface CronOutcome {
    events: Event[];
    sets: number[][];
    combinations: number;
    errorAt: number;
}

const FIELDS: FieldSpec[] = [
    { name: "minute", min: 0, max: 59 },
    { name: "hour", min: 0, max: 23 },
    { name: "day of month", min: 1, max: 31 },
    { name: "month", min: 1, max: 12 },
    { name: "day of week", min: 0, max: 6 },
];
const DEFAULT_EXPRESSION = "0,30 9-17 */2 * 1-5";

function fieldSpans(expr: string): Array<[number, number]> {
    const spans: Array<[number, number]> = [];
    let i = 0;
    while (i < expr.length) {
        while (i < expr.length && /\s/.test(expr[i] as string)) i += 1;
        const start = i;
        while (i < expr.length && !/\s/.test(expr[i] as string)) i += 1;
        if (i > start) spans.push([start, i]);
    }
    return spans;
}

function parseCron(expr: string): CronOutcome {
    const events: Event[] = [];
    const sets: number[][] = [];
    let errorAt = -1;

    const record = (codeLine: number, field: number, description: string): void => {
        events.push({ codeLine, field, description });
    };

    record(0, -1, "Split the expression into five fields.");
    const raw = expr.trim().length > 0 ? expr.trim().split(/\s+/) : [];
    const fields = FIELDS.map((_, index) => raw[index] ?? "*");
    if (raw.length !== 5) errorAt = 0;

    for (let index = 0; index < FIELDS.length; index += 1) {
        const { name, min, max } = FIELDS[index] as FieldSpec;
        const text = fields[index] as string;
        record(1, index, `Begin the ${name} field "${text}" with an empty set.`);
        const set = new Set<number>();
        const items = text.split(",");
        record(2, index, `Split into ${items.length} comma item(s).`);
        for (const item of items) {
            let base = item;
            let step = 1;
            const slash = item.indexOf("/");
            if (slash >= 0) {
                base = item.slice(0, slash);
                const parsed = Number(item.slice(slash + 1));
                if (Number.isFinite(parsed) && parsed > 0) step = Math.trunc(parsed);
                record(4, index, `Read the step /${step} for "${base}".`);
            }
            let lo: number;
            let hi: number;
            if (base === "*") {
                lo = min;
                hi = max;
                record(3, index, `"*" covers the whole range ${lo}..${hi}.`);
            } else if (base.includes("-")) {
                const parts = base.split("-");
                lo = Number(parts[0]);
                hi = Number(parts[1]);
                record(3, index, `Read the range ${lo}..${hi}.`);
            } else {
                lo = Number(base);
                hi = lo;
                record(3, index, `Read the single value ${lo}.`);
            }
            if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
                if (errorAt < 0) errorAt = 0;
                continue;
            }
            const added: number[] = [];
            for (let value = lo; value <= hi; value += step) {
                if (value >= min && value <= max) {
                    set.add(value);
                    added.push(value);
                }
            }
            record(
                5,
                index,
                `Add ${added.length > 0 ? added.join(", ") : "nothing"} from ${lo} to ${hi} step ${step}.`,
            );
        }
        const sorted = [...set].sort((a, b) => a - b);
        if (sorted.some((value) => value < min || value > max)) {
            if (errorAt < 0) errorAt = 0;
            record(6, index, `Some ${name} values fall outside [${min}, ${max}].`);
        } else {
            record(6, index, `Every ${name} value lies in [${min}, ${max}].`);
        }
        sets.push(sorted);
        record(7, index, `Field ${index + 1} of 5 is expanded.`);
    }

    const combinations = sets.reduce((acc, values) => acc * values.length, 1);
    record(8, -1, `Done: ${combinations} schedule combination(s).`);
    return { events, sets, combinations, errorAt };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { expression?: string } | null) ?? {};
    const expression = typeof task.expression === "string" ? task.expression : DEFAULT_EXPRESSION;
    const outcome = parseCron(expression);
    const spans = fieldSpans(expression);

    let step = 0;
    const frame = (states: Map<number, EntityState>, description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(expression, "cron").map((entity) => {
            const index = Number(entity.metadata["index"]);
            return { ...entity, state: states.get(index) ?? "idle" };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { combinations: outcome.combinations, valid: outcome.errorAt < 0, errorAt: outcome.errorAt, ...meta },
        };
    };

    yield frame(new Map(), `Expand the cron expression "${expression}".`, 0);
    step += 1;

    for (const event of outcome.events) {
        const states = new Map<number, EntityState>();
        const span = event.field >= 0 ? spans[event.field] : undefined;
        if (span) {
            for (let i = 0; i < span[0]; i += 1) states.set(i, "sorted");
            for (let i = span[0]; i < span[1]; i += 1) states.set(i, "comparing");
        } else if (event.codeLine === 8) {
            for (let i = 0; i < expression.length; i += 1) states.set(i, "sorted");
        }
        yield frame(states, event.description, event.codeLine, {
            field: event.field,
            ...(event.codeLine === 8 ? { sets: outcome.sets } : {}),
        });
        step += 1;
    }
}

const module: AlgorithmModule = {
    id: "cron-expression-parser",
    name: "Cron Expression Parser",
    category: "string",
    complexity: { time: "O(fields · values)", space: "O(values)" },
    defaultInput: { expression: DEFAULT_EXPRESSION },
    visualType: "text",
    run,
    pseudocode: [
        "split the expression into 5 fields",
        "for each field, begin with an empty set",
        "split the field on ',' into items",
        "read an optional range a-b, or '*' for the full range",
        "read an optional step /s",
        "add every value from a to b that matches the step",
        "reject values outside the field's minimum and maximum",
        "repeat for all five fields",
        "done: return the five sets and the product of their sizes",
    ],
    education: {
        intuition:
            "A cron expression is five small languages stacked side by side. Each field describes a set of allowed numbers using the same three ingredients: a range, a wildcard for the whole range, and a step that keeps every s-th value. Expanding a field is just turning that description into an explicit set, and multiplying the set sizes counts the schedules.",
        invariants: [
            "Every value in a set lies between that field's minimum and maximum.",
            "A step only filters a range; it never introduces values outside it.",
            "The combination count equals the product of the five set sizes.",
        ],
        correctness:
            "For each comma item the parser resolves a lower bound, an upper bound, and a step, then enumerates exactly the arithmetic progression between them. Wildcards set the bounds to the field limits and single values make them equal, so all three item forms share one enumeration. Values outside the field limits are discarded, and the union over items is the field's set. Multiplying the sizes counts every independent choice of minute, hour, day, month, and weekday once.",
        complexityRationale:
            "Each field touches at most its range size values, and the five ranges are fixed constants, so the work is bounded by the sum of the ranges. The sets hold at most one entry per allowed value, which is the dominant storage.",
        uses: [
            "Previewing when a scheduled job will fire",
            "Validating a cron expression before saving it",
            "Teaching set expansion from a compact notation",
        ],
        references: [
            "Vixie, crontab(5) manual page, Vixie Cron",
            "IEEE Std 1003.1, POSIX crontab specification",
        ],
        workedExample:
            'For "*/2" in the day-of-month field, the bounds are 1..31 and the step is 2, so the set is 1, 3, 5, ..., 31. The single value "30" in the minute field becomes the set {30}.',
    },
};

export default module;

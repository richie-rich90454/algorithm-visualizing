/**
 * doomsday-rule.ts - John Conway's Doomsday Rule for weekdays.
 *
 * Every year has a "doomsday", a weekday shared by a set of easy dates such as
 * 4/4, 6/6, 8/8, 10/10, 12/12, 5/9, 9/5, 7/11, 11/7, and the last day of
 * February. The doomsday of a year is found from a century anchor plus the
 * last two digits y, using anchor + y + floor(y/4). Shifting from the month's
 * doomsday by the day of the month gives the weekday of any date.
 *
 *   Time:  O(1)
 *   Space: O(1)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function isLeap(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function monthDoomsday(month: number, leap: boolean): number {
    if (month === 1) return leap ? 4 : 3;
    if (month === 2) return leap ? 29 : 28;
    if (month % 2 === 0) return month;
    if (month === 3) return 0;
    if (month === 5) return 9;
    if (month === 7) return 11;
    if (month === 9) return 5;
    return 7;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { year?: number; month?: number; day?: number } | null) ?? {};
    const year = typeof task.year === "number" && Number.isFinite(task.year) ? Math.trunc(task.year) : 2024;
    const monthRaw = typeof task.month === "number" && Number.isFinite(task.month) ? Math.trunc(task.month) : 7;
    const dayRaw = typeof task.day === "number" && Number.isFinite(task.day) ? Math.trunc(task.day) : 4;
    const month = Math.min(12, Math.max(1, monthRaw));
    const day = Math.min(31, Math.max(1, dayRaw));

    let step = 0;
    const leap = isLeap(year);
    const century = Math.floor(year / 100);
    const anchor = (5 * (((century % 4) + 4) % 4) + 2) % 7;
    const y = ((year % 100) + 100) % 100;
    const doomsday = (anchor + y + Math.floor(y / 4)) % 7;
    const monthAnchor = monthDoomsday(month, leap);
    const offset = day - monthAnchor;
    const weekday = ((doomsday + offset) % 7 + 7) % 7;

    const values: Array<[string, string]> = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, string | number | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = values.map(([label, value], index) => ({
            id: `value-${index}`,
            type: "cell",
            label: `${label} = ${value}`,
            value,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(index / 3), col: index % 3 },
        }));
        WEEKDAYS.forEach((name, index) => {
            entities.push({
                id: `weekday-${index}`,
                type: "cell",
                label: name.slice(0, 3),
                value: name,
                state: (index === weekday ? "highlight" : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 4, col: index },
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                year,
                month,
                day,
                leap,
                anchor,
                doomsday,
                monthDoomsday: monthAnchor,
                offset,
                weekday,
                weekdayName: WEEKDAYS[weekday] ?? "",
                ...extra,
            },
        };
    };

    yield frame(`Find the weekday of ${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}.`, 0);
    step += 1;

    values.push(["century", String(century)], ["anchor", WEEKDAYS[anchor] ?? ""]);
    yield frame(`The ${century}00s anchor is ${WEEKDAYS[anchor]}: 1900 is Wednesday and 2000 is Tuesday.`, 1);
    step += 1;

    values.push(["y", String(y)]);
    yield frame(`The last two digits of the year give y = ${y}.`, 2);
    step += 1;

    values.push(["doomsday", WEEKDAYS[doomsday] ?? ""]);
    yield frame(`Doomsday = (${anchor} + ${y} + floor(${y}/4)) mod 7 = ${doomsday}, a ${WEEKDAYS[doomsday]}.`, 3);
    step += 1;

    values.push(["month anchor", `${month}/${monthAnchor}`]);
    yield frame(
        `In ${month === 2 && leap ? "leap " : ""}${year}, month ${month} has doomsday date ${month}/${monthAnchor}.`,
        4,
    );
    step += 1;

    values.push(["offset", String(offset)]);
    yield frame(`The target is ${offset} day(s) from ${month}/${monthAnchor}.`, 5);
    step += 1;

    yield frame(
        `(${doomsday} + ${offset}) mod 7 = ${weekday}, so ${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")} is a ${WEEKDAYS[weekday]}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "doomsday-rule",
    name: "Doomsday Rule",
    category: "math",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { year: 2024, month: 7, day: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "take the year, month, and day",
        "find the century anchor: 1900 is Wednesday, 2000 is Tuesday",
        "let y be the last two digits of the year",
        "doomsday = (anchor + y + floor(y/4)) mod 7",
        "look up the month's doomsday from the standard table",
        "shift by day minus the month doomsday",
        "done: the weekday is the doomsday shifted by that offset",
    ],
    education: {
        intuition:
            "A handful of dates in every year share one weekday, and that weekday is called the year's doomsday. The century gives a starting anchor, and the year's last two digits adjust it with one extra day per leap year. Each month contributes a memorable doomsday date, so any date is just a short hop from that month's anchor.",
        invariants: [
            "The century anchor repeats with period four centuries: 1900 Wednesday, 2000 Tuesday, 1800 Friday, 2100 Sunday.",
            "Adding y + floor(y/4) counts ordinary years plus leap days since the start of the century.",
            "The weekday of any date depends only on its distance from the month's doomsday date.",
        ],
        correctness:
            "The Gregorian calendar repeats every 400 years and the anchor formula (5 times century mod 4 plus 2) mod 7 reproduces the known anchors for all centuries. Within a century the day count from January 1 grows by one per year plus one per leap year, which is exactly y + floor(y/4). The month table lists dates that fall on the doomsday, so shifting by day minus the month anchor moves along the weekday cycle to the requested date.",
        complexityRationale:
            "Only a fixed number of integer operations and a constant-size lookup table are used, independent of the date, so both time and space are O(1).",
        uses: [
            "Mental calendar arithmetic",
            "Teaching modular arithmetic and leap-year rules",
            "Date libraries as a quick sanity check",
        ],
        references: [
            "Conway, Guy, and Berlekamp, Winning Ways for Your Mathematical Plays, calendar chapter",
            "Dershowitz and Reingold, Calendrical Calculations",
        ],
        workedExample:
            "For 2024-07-04: the 2000s anchor is Tuesday (2), y = 24, so doomsday = (2 + 24 + 6) mod 7 = 4, Thursday. July's doomsday is 7/11, and 7/4 is seven days earlier, so it is also a Thursday.",
    },
};

export default module;

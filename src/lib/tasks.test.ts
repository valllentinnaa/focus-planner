import { placementColumns, postponeColumns, unscheduleColumns } from "./tasks";

describe("placementColumns", () => {
  it("sets week_start to the Monday of a day task", () => {
    expect(placementColumns({ kind: "day", date: "2026-10-29" }, "2026-10-26")).toEqual({
      area: null,
      task_date: "2026-10-29",
      week_start: "2026-10-26",
    });
  });
  it("keeps the given week for area and loose tasks", () => {
    expect(placementColumns({ kind: "area", area: "personal" }, "2026-10-26")).toEqual({
      area: "personal",
      task_date: null,
      week_start: "2026-10-26",
    });
    expect(placementColumns({ kind: "loose" }, "2026-10-26")).toEqual({ area: null, task_date: null, week_start: "2026-10-26" });
  });
  it("dropping an area task on a day keeps its area (shows in both)", () => {
    expect(placementColumns({ kind: "day", date: "2026-10-29" }, "2026-10-26", { area: "work", task_date: null })).toEqual({
      area: "work",
      task_date: "2026-10-29",
      week_start: "2026-10-26",
    });
  });
  it("dropping a day task on an area keeps its day; moving between days keeps its area", () => {
    expect(placementColumns({ kind: "area", area: "personal" }, "2026-10-26", { area: null, task_date: "2026-10-29" })).toEqual({
      area: "personal",
      task_date: "2026-10-29",
      week_start: "2026-10-26",
    });
    expect(placementColumns({ kind: "day", date: "2026-11-03" }, "2026-10-26", { area: "work", task_date: "2026-10-29" })).toEqual({
      area: "work",
      task_date: "2026-11-03",
      week_start: "2026-11-02",
    });
  });
  it("unscheduling clears the day (and its time)", () => expect(unscheduleColumns()).toEqual({ task_date: null, task_time: null }));
});

describe("postponeColumns", () => {
  it("moves back a week too", () => {
    expect(postponeColumns({ area: "work", task_date: "2026-12-08", week_start: "2026-12-07" }, -1)).toEqual({ task_date: "2026-12-01", week_start: "2026-11-30", task_time: null });
  });
  it("moves a dated task forward 7 days and recomputes its week", () => {
    expect(postponeColumns({ area: null, task_date: "2026-10-29", week_start: "2026-10-26" })).toEqual({
      task_date: "2026-11-05",
      week_start: "2026-11-02",
      task_time: null,
    });
  });
  it("moves an area task to the next week", () => {
    expect(postponeColumns({ area: "work", task_date: null, week_start: "2026-10-26" })).toEqual({
      task_date: null,
      week_start: "2026-11-02",
      task_time: null,
    });
  });
});

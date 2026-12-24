import { describe, it, expect } from "vitest";
import {
  crewNamesFromWorkPackages,
  openWorkPackagesForCrew,
  evidenceSummary,
  WorkPackage,
  FieldEvidence,
} from "@/lib/workPackages";

function wp(id: string, crew: string, status: WorkPackage["status"]): WorkPackage {
  return {
    id,
    reference: `WP-${id}`,
    title: `Package ${id}`,
    project: "P",
    area: "A",
    type: "Civils",
    contractor: "",
    crew,
    status,
    planned_thp: 1,
    start_date: "",
    target_date: "",
    linked_permit_refs: [],
    linked_blockage_refs: [],
    notes: "",
    created_at: "",
  };
}

function ev(id: string, kind: FieldEvidence["kind"]): FieldEvidence {
  return { id, kind, file_name: `${id}.${kind === "photo" ? "jpg" : "sor"}` };
}

describe("field helpers", () => {
  it("crewNamesFromWorkPackages dedupes and trims", () => {
    const wps = [wp("1", "Crew A", "Planned"), wp("2", " Crew A ", "In progress"), wp("3", "Crew B", "Planned"), wp("4", "", "Planned")];
    expect(crewNamesFromWorkPackages(wps)).toEqual(["Crew A", "Crew B"]);
  });

  it("openWorkPackagesForCrew filters by status and crew", () => {
    const wps = [
      wp("1", "Crew A", "In progress"),
      wp("2", "Crew B", "Planned"),
      wp("3", "Crew A", "Complete"),
      wp("4", "", "Blocked"),
    ];
    expect(openWorkPackagesForCrew(wps, "Crew A").map((w) => w.id).sort()).toEqual(["1", "4"]);
    expect(openWorkPackagesForCrew(wps, "Crew B").map((w) => w.id).sort()).toEqual(["2", "4"]);
    expect(openWorkPackagesForCrew(wps, "").map((w) => w.id).sort()).toEqual(["1", "2", "4"]);
  });

  it("evidenceSummary counts photos and sor", () => {
    expect(evidenceSummary([ev("1", "photo"), ev("2", "sor"), ev("3", "photo")])).toEqual({ photos: 2, sor: 1 });
    expect(evidenceSummary(undefined)).toEqual({ photos: 0, sor: 0 });
  });
});
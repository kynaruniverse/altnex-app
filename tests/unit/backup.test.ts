import { describe, it, expect } from "vitest";
import { validateBackupPayload } from "@/lib/backup";

function validBackup() {
  return {
    version: 3,
    exported_at: "2026-12-28T12:00:00.000Z",
    workspace_id: "main",
    note: "Test backup",
    snapshots: {
      thp: null,
      otdr: null,
      permits: null,
    },
    history: [],
    aux: {
      tasks: [],
      workpackages: [],
      dailyprogress: [],
      workspace: {
        projectName: "Test",
        areaName: "Test",
        projectTargetThp: 100,
        sectorTargetThp: 50,
        otdrThresholds: {
          splice_max_db: 0.3,
          connector_max_db: 0.5,
          splitter_max_db: 11,
          cable_loss_max_db_km: 0.25,
          budget_max_db: 23,
        },
        teams: [],
        stages: {},
        last_updated: "",
      },
      map: {
        version: 1,
        source: "",
        imported_at: "",
        layers: [],
        points: [],
        lines: [],
        polygons: [],
      },
    },
  };
}

describe("validateBackupPayload", () => {
  it("accepts a valid version 3 backup for the current workspace", () => {
    const result = validateBackupPayload(validBackup(), "main");

    expect(result.ok).toBe(true);
  });

  it("rejects a backup belonging to another workspace", () => {
    const result = validateBackupPayload(validBackup(), "another-workspace");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("Workspace mismatch");
    }
  });

  it("rejects unsupported backup versions", () => {
    const backup = { ...validBackup(), version: 2 };
    const result = validateBackupPayload(backup, "main");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("Unsupported backup version");
    }
  });

  it("rejects a missing workspace ID", () => {
    const backup = { ...validBackup(), workspace_id: "" };
    const result = validateBackupPayload(backup, "main");

    expect(result.ok).toBe(false);
  });

  it("rejects malformed core snapshots", () => {
    const backup = validBackup();
    backup.snapshots.thp = "invalid" as never;

    const result = validateBackupPayload(backup, "main");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("THP snapshot");
    }
  });

  it("rejects malformed auxiliary data", () => {
    const backup = validBackup();
    backup.aux.tasks = "invalid" as never;

    const result = validateBackupPayload(backup, "main");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("tasks data");
    }
  });

  it("rejects a missing map structure", () => {
    const backup = validBackup();
    backup.aux.map = null as never;

    const result = validateBackupPayload(backup, "main");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("map data");
    }
  });

  it("rejects invalid export dates", () => {
    const backup = { ...validBackup(), exported_at: "not-a-date" };
    const result = validateBackupPayload(backup, "main");

    expect(result.ok).toBe(false);
  });
});
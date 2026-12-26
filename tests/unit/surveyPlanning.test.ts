import { describe, it, expect } from "vitest";
import { summariseSurveyPlanning, EMPTY_MAP_DATA, MapData, MapPoint } from "@/lib/mapData";

function point(kind: MapPoint["kind"], layer: string): MapPoint {
  return { layer, kind, lat: 52, lon: 0 };
}

function makeMapData(points: MapPoint[], lines: unknown[] = [], polygons: unknown[] = []): MapData {
  return {
    ...EMPTY_MAP_DATA,
    source: "data.gpkg",
    imported_at: "2026-12-26T00:00:00.000Z",
    points,
    lines: lines as MapData["lines"],
    polygons: polygons as MapData["polygons"],
  };
}

describe("summariseSurveyPlanning", () => {
  it("returns hasData false when no survey/wayleave/pia data", () => {
    const summary = summariseSurveyPlanning(EMPTY_MAP_DATA);
    expect(summary.hasData).toBe(false);
    expect(summary.survey_total).toBe(0);
    expect(summary.wayleave_total).toBe(0);
    expect(summary.pia_total).toBe(0);
    expect(summary.utility_risks).toBe(0);
    expect(summary.by_layer).toEqual([]);
  });

  it("counts survey points across multiple layers", () => {
    const mapData = makeMapData([
      point("survey", "SURVEY_NEW_CHAMBERS"),
      point("survey", "SURVEY_NEW_CHAMBERS"),
      point("survey", "UTILITIES_RISKS"),
      point("survey", "BH_BREAK_OUT"),
    ]);
    const summary = summariseSurveyPlanning(mapData);
    expect(summary.hasData).toBe(true);
    expect(summary.survey_total).toBe(4);
    expect(summary.utility_risks).toBe(1);
  });

  it("counts wayleave polygons separately from points", () => {
    const mapData = makeMapData(
      [point("wayleave", "AREA_WAYLEAVE_BOUNDARIES")],
      [],
      [
        { layer: "AREA_WAYLEAVE_BOUNDARIES", kind: "wayleave", rings: [] },
        { layer: "DFE_BOUNDARIES", kind: "wayleave", rings: [] },
      ]
    );
    const summary = summariseSurveyPlanning(mapData);
    expect(summary.wayleave_total).toBe(3);
  });

  it("counts PIA points and lines together", () => {
    const mapData = makeMapData(
      [point("pia", "PIA_CHAMBERS_BACKUP"), point("pia", "PIA_POLES_BACKUP")],
      [{ layer: "PIA_DUCTS_BACKUP", kind: "pia", coords: [] }],
      []
    );
    const summary = summariseSurveyPlanning(mapData);
    expect(summary.pia_total).toBe(3);
  });

  it("by_layer aggregates by layer prefix and sorts by count", () => {
    const mapData = makeMapData([
      point("survey", "SURVEY_NEW_CHAMBERS"),
      point("survey", "SURVEY_NEW_CHAMBERS"),
      point("survey", "SURVEY_NEW_CHAMBERS"),
      point("survey", "UTILITIES_RISKS"),
      point("pia", "PIA_CHAMBERS_BACKUP"),
    ]);
    const summary = summariseSurveyPlanning(mapData);
    expect(summary.by_layer[0]).toEqual({
      layer: "SURVEY_NEW_CHAMBERS",
      kind: "survey",
      count: 3,
    });
    expect(summary.by_layer.length).toBe(3);
  });

  it("ignores unrelated kinds (premise, chamber, blockage)", () => {
    const mapData = makeMapData([
      point("premise", "DISTRIBUTION_POINTS_TELECOM_PREMISE"),
      point("blockage", "BLOCKAGES"),
      point("survey", "UTILITIES_RISKS"),
    ]);
    const summary = summariseSurveyPlanning(mapData);
    expect(summary.survey_total).toBe(1);
    expect(summary.wayleave_total).toBe(0);
    expect(summary.pia_total).toBe(0);
  });

  it("utility_risks counts only survey points from UTILITIES_RISKS layer", () => {
    const mapData = makeMapData([
      point("survey", "UTILITIES_RISKS"),
      point("survey", "UTILITIES_RISKS"),
      point("survey", "SURVEY_NEW_CHAMBERS"),
    ]);
    const summary = summariseSurveyPlanning(mapData);
    expect(summary.utility_risks).toBe(2);
    expect(summary.survey_total).toBe(3);
  });
});
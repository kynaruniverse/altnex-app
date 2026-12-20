import { describe, it, expect } from "vitest";
import { parseGeoJSON, parseCSV, parseFile, isRFS, samplePremises } from "@/lib/geojsonParser";
import { PremiseFeature } from "@/types";

describe("parseGeoJSON", () => {
  it("parses valid GeoJSON with all fields", () => {
    const content = JSON.stringify({
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        properties: {
          premise_id: "PRM-001",
          postcode: "CB1 2JD",
          street_name: "High Street",
          polygon_id: "POLYGON-B2",
          status: "Ready For Service",
          completion_date: "2026-12-16",
        },
        geometry: { type: "Point", coordinates: [545200, 258300] },
      }],
    });
    const result = parseGeoJSON(content);
    expect(result).toHaveLength(1);
    expect(result[0].premise_id).toBe("PRM-001");
    expect(result[0].street_name).toBe("High Street");
  });

  it("throws on invalid JSON", () => {
    expect(() => parseGeoJSON("not json")).toThrow();
  });

  it("handles empty features", () => {
    const result = parseGeoJSON(JSON.stringify({ type: "FeatureCollection", features: [] }));
    expect(result).toHaveLength(0);
  });
});

describe("parseCSV", () => {
  it("parses CSV rows into PremiseFeature objects", () => {
    const csv = "premise_id,postcode,street_name,polygon_id,status,completion_date\nPRM-1,CB1 2JD,High Street,B2,Ready For Service,2026-12-16";
    const result = parseCSV(csv);
    expect(result).toHaveLength(1);
    expect(result[0].premise_id).toBe("PRM-1");
  });

  it("handles quoted fields with commas", () => {
    const csv = 'premise_id,postcode,street_name\nPRM-1,CB1,"High Street, Cambridge"';
    const result = parseCSV(csv);
    expect(result[0].street_name).toBe("High Street, Cambridge");
  });

  it("returns empty array for single-line input", () => {
    expect(parseCSV("just headers")).toEqual([]);
  });
});

describe("parseFile content sniffing", () => {
  const geojson = JSON.stringify({ type: "FeatureCollection", features: [] });

  it("parses GeoJSON content even with .txt extension", () => {
    expect(() => parseFile("Thp test.txt", geojson)).not.toThrow();
  });

  it("strips UTF-8 BOM before sniffing", () => {
    expect(() => parseFile("bom.txt", "\uFEFF" + geojson)).not.toThrow();
  });

  it("parses .csv by extension", () => {
    const csv = "premise_id,street_name\nP1,High Street";
    expect(parseFile("layer.csv", csv)).toHaveLength(1);
  });

  it("throws for unrecognizable content", () => {
    expect(() => parseFile("random.txt", "hello world")).toThrow(/Unsupported format/);
  });
});

describe("isRFS", () => {
  const mk = (status: string): PremiseFeature => ({
    premise_id: "x", postcode: "", street_name: "", polygon_id: "", status, completion_date: "",
  });
  it("true for 'Ready For Service'", () => expect(isRFS(mk("Ready For Service"))).toBe(true));
  it("true for 'RFS'", () => expect(isRFS(mk("RFS"))).toBe(true));
  it("true for 'RFS Complete'", () => expect(isRFS(mk("RFS Complete"))).toBe(true));
  it("false for 'Design'", () => expect(isRFS(mk("Design"))).toBe(false));
  it("false for empty", () => expect(isRFS(mk(""))).toBe(false));
  it("false for 'Not Ready For Service'", () => expect(isRFS(mk("Not Ready For Service"))).toBe(false));
  it("false for 'Not RFS'", () => expect(isRFS(mk("Not RFS"))).toBe(false));
  it("false for 'Pre-RFS'", () => expect(isRFS(mk("Pre-RFS"))).toBe(false));
  it("false for 'Awaiting RFS'", () => expect(isRFS(mk("Awaiting RFS"))).toBe(false));
  it("false for 'Pending RFS'", () => expect(isRFS(mk("Pending RFS"))).toBe(false));
  it("false for 'Ready for survey'", () => expect(isRFS(mk("Ready for survey"))).toBe(false));
});

describe("samplePremises", () => {
  it("returns 3 premises", () => {
    expect(samplePremises()).toHaveLength(3);
  });

  it("all sample premises are RFS", () => {
    expect(samplePremises().every(isRFS)).toBe(true);
  });

  it("all sample premises have Point geometry with OS Grid coords", () => {
    const all = samplePremises();
    expect(all.every((p) => p.geometry?.type === "Point")).toBe(true);
    expect(all.every((p) => p.geometry?.coordinates.length === 2)).toBe(true);
    expect(all.every((p) => p.geometry!.coordinates[0] > 500000)).toBe(true); // Easting sanity
    expect(all.every((p) => p.geometry!.coordinates[1] > 200000)).toBe(true); // Northing sanity
  });
});
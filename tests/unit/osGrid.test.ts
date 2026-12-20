import { describe, it, expect } from "vitest";
import { detectAndConvertCoords } from "@/lib/osGrid";

describe("detectAndConvertCoords", () => {
  it("treats small coords as WGS84 lon/lat and returns [lat, lon]", () => {
    const [lat, lon] = detectAndConvertCoords(0.1218, 52.2053);
    expect(lat).toBeCloseTo(52.2053, 4);
    expect(lon).toBeCloseTo(0.1218, 4);
  });

  it("treats negative longitude as WGS84 (western hemisphere)", () => {
    const [lat, lon] = detectAndConvertCoords(-0.123456, 51.794701);
    expect(lat).toBeCloseTo(51.794701, 4);
    expect(lon).toBeCloseTo(-0.123456, 4);
  });

  it("treats large coords as OS Grid easting/northing and converts to UK lat/lon", () => {
    const [lat, lon] = detectAndConvertCoords(545200, 258300);
    // Cambridge area
    expect(lat).toBeGreaterThan(52.0);
    expect(lat).toBeLessThan(52.4);
    expect(lon).toBeGreaterThan(0.0);
    expect(lon).toBeLessThan(0.3);
  });
});
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");

function loadTs(relativePath) {
  const filename = path.resolve(__dirname, relativePath);
  const source = require("node:fs").readFileSync(filename, "utf8");
  const compiled = require("typescript").transpileModule(source, {
    compilerOptions: { module: require("typescript").ModuleKind.CommonJS, target: require("typescript").ScriptTarget.ES2020 },
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled.outputText, filename);
  return loaded.exports;
}

const { isPointInsideGeoJsonBoundary } = loadTs("../orders/delivery-geofence.ts");

const square = {
  type: "Polygon",
  coordinates: [[
    [31.0, 27.0], [32.0, 27.0], [32.0, 28.0],
    [31.0, 28.0], [31.0, 27.0],
  ]],
};

test("GeoJSON Polygon includes interior and boundary points", () => {
  assert.equal(isPointInsideGeoJsonBoundary(square, 27.5, 31.5), true);
  assert.equal(isPointInsideGeoJsonBoundary(square, 27.0, 31.5), true);
});

test("GeoJSON Polygon excludes points outside the delivery boundary", () => {
  assert.equal(isPointInsideGeoJsonBoundary(square, 28.1, 31.5), false);
  assert.equal(isPointInsideGeoJsonBoundary(square, 27.5, 32.1), false);
});

test("GeoJSON holes exclude their interior but preserve the hole boundary", () => {
  const withHole = {
    type: "Polygon",
    coordinates: [
      square.coordinates[0],
      [[31.4, 27.4], [31.6, 27.4], [31.6, 27.6], [31.4, 27.6], [31.4, 27.4]],
    ],
  };
  assert.equal(isPointInsideGeoJsonBoundary(withHole, 27.5, 31.5), false);
  assert.equal(isPointInsideGeoJsonBoundary(withHole, 27.4, 31.5), true);
});

test("GeoJSON MultiPolygon accepts a point in any component", () => {
  const multi = {
    type: "MultiPolygon",
    coordinates: [
      square.coordinates,
      [[[32.0, 27.0], [33.0, 27.0], [33.0, 28.0], [32.0, 28.0], [32.0, 27.0]]],
    ],
  };
  assert.equal(isPointInsideGeoJsonBoundary(multi, 27.5, 32.5), true);
  assert.equal(isPointInsideGeoJsonBoundary(multi, 27.5, 31.5), true);
});

test("malformed geometry and invalid coordinates fail closed", () => {
  assert.equal(isPointInsideGeoJsonBoundary({ type: "LineString", coordinates: [] }, 27.5, 31.5), false);
  assert.equal(isPointInsideGeoJsonBoundary({ type: "Polygon", coordinates: [[[0, 0], [1, 1]]] }, 0.5, 0.5), false);
  assert.equal(isPointInsideGeoJsonBoundary(square, Number.NaN, 31.5), false);
  assert.equal(isPointInsideGeoJsonBoundary(square, 27.5, 181), false);
});

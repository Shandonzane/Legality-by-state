/* Minimal TopoJSON → GeoJSON decoder (polygons and multipolygons only).
   Enough to draw the us-atlas "states" layer without an extra library. */
(function (global) {
  function decodeArcs(topology) {
    var t = topology.transform;
    return topology.arcs.map(function (arc) {
      if (!t) return arc.map(function (p) { return p.slice(); });
      var x = 0, y = 0;
      return arc.map(function (p) {
        x += p[0]; y += p[1];
        return [x * t.scale[0] + t.translate[0], y * t.scale[1] + t.translate[1]];
      });
    });
  }

  function ring(arcs, indexes) {
    var points = [];
    indexes.forEach(function (i, k) {
      var a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
      // drop the first point of every arc after the first (it repeats the previous end)
      for (var j = k ? 1 : 0; j < a.length; j++) points.push(a[j]);
    });
    return points;
  }

  function geometry(arcs, o) {
    if (o.type === "Polygon") {
      return { type: "Polygon", coordinates: o.arcs.map(function (r) { return ring(arcs, r); }) };
    }
    if (o.type === "MultiPolygon") {
      return { type: "MultiPolygon", coordinates: o.arcs.map(function (p) {
        return p.map(function (r) { return ring(arcs, r); });
      }) };
    }
    return null;
  }

  global.topoFeatures = function (topology, objectName) {
    var arcs = decodeArcs(topology);
    var obj = topology.objects[objectName];
    return obj.geometries.map(function (g) {
      return { type: "Feature", id: g.id, properties: g.properties || {}, geometry: geometry(arcs, g) };
    }).filter(function (f) { return f.geometry; });
  };
})(window);

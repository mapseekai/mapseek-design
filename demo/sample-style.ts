import type { Feature, Position } from 'geojson';
import type { FilterSpecification, StyleSpecification } from 'maplibre-gl';

type Point = [east: number, north: number];

const CENTER: Point = [121.47, 31.23];
const features: Feature[] = [];

function localPointToLngLat([x, y]: Point): Position {
  return [CENTER[0] + Math.round(x * 40) / 1e6, CENTER[1] + Math.round(y * 34) / 1e6];
}

function area(kind: string, ring: Point[]) {
  features.push({
    type: 'Feature', properties: { kind },
    geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]].map(localPointToLngLat)] },
  });
}

function path(kind: string, points: Point[]) {
  features.push({
    type: 'Feature', properties: { kind },
    geometry: { type: 'LineString', coordinates: points.map(localPointToLngLat) },
  });
}

function marker(kind: string, point: Point, name: string) {
  features.push({
    type: 'Feature', properties: { kind, name },
    geometry: { type: 'Point', coordinates: localPointToLngLat(point) },
  });
}

function channel(y: number) {
  return 0.45 * y + 53 * Math.sin(y / 100) - 25 * Math.sin(y / 210);
}

function bank(side: number, y: number): Point {
  return [channel(y) + side * (49 + 8 * Math.cos(y / 80)), y];
}

const heights = Array.from({ length: 81 }, (_, i) => (i - 40) * 20);
area('water', [...heights.map(y => bank(-1, y)), ...heights.map(y => bank(1, y)).reverse()]);

const rows = [-800, -590, -497, -430, -360, -303, -225, -176, -120, -37, 13, 76, 145, 228, 286, 357, 435, 500, 569, 690, 800];
for (const side of [-1, 1]) {
  const streets = side < 0 ? [24, 97, 154, 243, 295, 365, 430, 520, 600, 730, 900]
    : [19, 89, 175, 226, 298, 391, 460, 515, 615, 745, 900];
  const blockPoint = (offset: number, y: number): Point => {
    const bend = Math.max(0, 1 - offset / 550);
    return [side * (offset + 57) + y * 0.36 + (channel(y) - y * 0.36) * bend,
      y - side * offset * (side < 0 ? 0.27 : 0.16)];
  };
  const shore = heights.map(y => blockPoint(streets[0], y));
  area('park', [...heights.map(y => bank(side, y)), ...shore.reverse()]);
  path('trail', heights.map(y => blockPoint(9, y)));
  for (const [col, offset] of streets.entries()) {
    path(col === 2 || col === 5 ? 'avenue' : 'street', heights.map(y => blockPoint(offset, y)));
  }
  for (const [row, y] of rows.entries()) {
    path(row % 4 === 1 ? 'avenue' : 'street', streets.map(x => blockPoint(x, y)));
    if (row === 0) continue;
    for (let col = 1; col < streets.length; col++) {
      const x0 = streets[col - 1];
      const x1 = streets[col];
      const y0 = rows[row - 1];
      const block = (left: number, bottom: number, right: number, top: number) =>
        [blockPoint(left, bottom), blockPoint(right, bottom), blockPoint(right, top), blockPoint(left, top)];
      const pattern = (row * 7 + col * 11 + side) % 17;
      if (pattern === 0 || (col === 1 && (side < 0 ? row === 11 : row === 8))) {
        area('park', block(x0, y0, x1, y));
      } else if (pattern % 4 === 0) {
        area('square', block(x0, y0, x1, y));
      } else if (col < 7 && Math.abs(y) < 500) {
        const middle = x0 + (x1 - x0) * (0.38 + (pattern % 4) * 0.06);
        const gap = y0 + (y - y0) * 0.55;
        area('building', block(x0 + 9, y0 + 9, middle - 2, y - 9));
        area('building', block(middle + 3, y0 + 9, x1 - 10, gap - 3));
        if (pattern % 3) area('building', block(middle + 3, gap + 3, x1 - 10, y - 9));
      }
    }
  }
  for (const y of [-303, -37, 228]) {
    path('bridge', [blockPoint(streets[0], y), [channel(y), y]]);
  }
}

const route: Point[] = [[-620, -315], [-338, -230], [-241, -202], [-176, -146], [-146, -55],
  [-96, 40], [-74, 65], [26, 99], [147, 126], [214, 182], [275, 306], [325, 427], [453, 562]];
path('tram', route);
for (const [index, name] of ['大学城', '西园', '广场', '滨江公园', '东港', '科技馆'].entries()) {
  marker('station', route[index * 2], name);
}
marker('district', [-238, 142], '栖霞里');
marker('district', [196, -122], '东岸新区');
marker('district', [-220, -262], '南市');
marker('district', [-33, 299], '北湾');
marker('district', [316, 13], '锦林');
marker('district', [-365, -73], '云津坊');
marker('river-name', [channel(27), 27], '青\n澜\n江');

function kind(value: string): FilterSpecification {
  return ['==', ['get', 'kind'], value];
}

export const sampleStyle: StyleSpecification = {
  version: 8,
  name: '滨江街区',
  center: CENTER,
  zoom: 14.3,
  sources: { blocks: { type: 'geojson', data: { type: 'FeatureCollection', features } } },
  layers: [
    { id: '背景', type: 'background', paint: { 'background-color': '#f3f2ed' } },
    { id: '街区填充', type: 'fill', source: 'blocks', filter: kind('square'), paint: { 'fill-color': '#f1e5d9' } },
    { id: '建筑', type: 'fill', source: 'blocks', filter: kind('building'), paint: { 'fill-color': '#e5e4de' } },
    { id: '公园绿地', type: 'fill', source: 'blocks', filter: kind('park'), paint: { 'fill-color': '#b6dfc5' } },
    { id: '河流', type: 'fill', source: 'blocks', filter: kind('water'), paint: { 'fill-color': '#9bd3ed' } },
    { id: '滨江步道', type: 'line', source: 'blocks', filter: kind('trail'), paint: { 'line-color': '#69b893', 'line-width': 1.5, 'line-dasharray': [3, 2] } },
    { id: '街道', type: 'line', source: 'blocks', filter: kind('street'), paint: { 'line-color': '#ffffff', 'line-width': 5 } },
    { id: '主干道', type: 'line', source: 'blocks', filter: kind('avenue'), paint: { 'line-color': '#ffffff', 'line-width': 11 } },
    { id: '跨江大桥', type: 'line', source: 'blocks', filter: kind('bridge'), paint: { 'line-color': '#ffffff', 'line-width': 11 } },
    { id: '滨江电车', type: 'line', source: 'blocks', filter: kind('tram'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ea7353', 'line-width': 5, 'line-opacity': 0.95 } },
    { id: '电车站点', type: 'circle', source: 'blocks', filter: kind('station'),
      paint: { 'circle-color': '#ffffff', 'circle-radius': 5, 'circle-stroke-width': 3, 'circle-stroke-color': '#d96046' } },
    { id: '河名', type: 'symbol', source: 'blocks', filter: kind('river-name'),
      layout: { 'text-field': '{name}', 'text-size': 14, 'text-line-height': 1.4 },
      paint: { 'text-color': '#347fa6' } },
    { id: '街区名称', type: 'symbol', source: 'blocks', filter: kind('district'),
      layout: { 'text-field': '{name}', 'text-size': 16, 'text-letter-spacing': 0.15 },
      paint: { 'text-color': '#5a6971', 'text-halo-color': '#ffffff', 'text-halo-width': 2 } },
    { id: '车站名称', type: 'symbol', source: 'blocks', filter: kind('station'),
      layout: { 'text-field': '{name}', 'text-size': 13, 'text-anchor': 'left', 'text-offset': [1, 0] },
      paint: { 'text-color': '#843c32', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 } },
  ],
};

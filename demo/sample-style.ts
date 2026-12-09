import type { StyleSpecification } from 'maplibre-gl'

export const sampleStyle: StyleSpecification = {
  version: 8,
  name: '街区样例',
  center: [121.47, 31.23],
  zoom: 13.2,
  sources: {
    blocks: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [121.451, 31.234], [121.467, 31.219], [121.486, 31.221],
              [121.49, 31.236], [121.475, 31.243], [121.451, 31.234],
            ]],
          },
        }, {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [[121.454, 31.218], [121.462, 31.214], [121.481, 31.215]],
          },
        }],
      },
    },
  },
  layers: [
    { id: '背景', type: 'background', paint: { 'background-color': '#edf2f4' } },
    { id: '街区填充', type: 'fill', source: 'blocks', paint: { 'fill-color': '#78b0a0' } },
    { id: '街道', type: 'line', source: 'blocks', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#1e514a', 'line-width': 7 } },
  ],
}

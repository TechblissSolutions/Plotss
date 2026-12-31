import { expect, it } from 'vitest';
import { pointInside, previewLocations, readCataloguePolygon, readCatalogueRadius } from '@/modules/catalogue/map-preview';
import { coordsFor, distanceKm } from '@/lib/geo';

const square=[{lat:25,lng:55},{lat:25,lng:56},{lat:26,lng:56},{lat:26,lng:55}];
it('includes polygon boundaries and applies radius and viewport to public approximations only',()=>{
  expect(pointInside(square[0],square)).toBe(true);
  expect(pointInside({lat:25.5,lng:55.5},square)).toBe(true);
  expect(pointInside({lat:24,lng:55.5},square)).toBe(false);
  expect(pointInside(square[0],[])).toBe(false);
  const sample=[{id:'bound',publicPoint:square[0],precisePoint:{lat:25.005,lng:55.121}},
    {id:'other',publicPoint:{lat:25.7,lng:55.7}}, {id:'private-only',publicPoint:null,precisePoint:{lat:25.5,lng:55.5}}];
  const output=previewLocations(sample,{polygon:square,viewport:{south:25,west:55,north:25.1,east:55.1}});
  expect(output).toEqual({catalogueTotal:3,locatedTotal:2,viewportTotal:1,points:[{id:'bound',point:square[0]}]});
  expect(JSON.stringify(output)).not.toContain('55.121');
  expect(previewLocations(sample,{radius:{center:square[0],km:0}}).locatedTotal).toBe(1);
  expect(coordsFor('plot-noida')).toEqual([28.5355,77.391]);
  expect(distanceKm(square[0],square[0])).toBe(0);
});

it('rejects complex, self-crossing, duplicate and invalid catalogue selections', () => {
  expect(readCataloguePolygon(square)).toEqual(square);
  expect(readCataloguePolygon([square[0], square[2], square[1], square[3]])).toBeNull();
  expect(readCataloguePolygon([...square, square[0]])).toBeNull();
  expect(readCataloguePolygon(Array.from({ length: 121 }, (_, i) => ({ lat: i / 10, lng: i / 10 })))).toBeNull();
  expect(readCataloguePolygon([{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }, { lat: 2, lng: 2 }])).toBeNull();
  expect(readCatalogueRadius({ ...square[0], km: 2 })).toEqual({ ...square[0], km: 2 });
  expect(readCatalogueRadius({ ...square[0], km: 501 })).toBeNull();
});

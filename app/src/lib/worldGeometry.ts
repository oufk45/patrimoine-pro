import { geoNaturalEarth1, geoPath } from 'd3-geo'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import isoCodes from 'i18n-iso-countries/codes.json'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import atlas from 'world-atlas/countries-110m.json'
import { countryName } from '../data/exposure'

/** Tracés Natural Earth (world-atlas 110m), projetés une seule fois au chargement du module */
export interface CountryShape {
  /** Code ISO alpha-2, ou numéro/nom de l'atlas pour les territoires sans code */
  code: string
  name: string
  d: string
  /** Centre du plus grand polygone : évite que la Guyane décentre la France */
  center: [number, number]
}

const ANTARCTICA = '010'
export const MAP_WIDTH = 360

const alpha2 = new Map((isoCodes as string[][]).map(([a2, , numeric]) => [numeric, a2]))
const topology = atlas as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>
const all = feature(topology, topology.objects.countries) as FeatureCollection<Polygon | MultiPolygon, { name: string }>
const world = { ...all, features: all.features.filter((f) => f.id !== ANTARCTICA) }

const projection = geoNaturalEarth1().fitWidth(MAP_WIDTH, world)
const MARGIN = 5
const [tx, ty] = projection.translate()
projection.translate([tx, ty + MARGIN])
const path = geoPath(projection).digits(1)
export const MAP_HEIGHT = Math.ceil(path.bounds(world)[1][1]) + MARGIN

function mainland(f: Feature<Polygon | MultiPolygon>): Polygon {
  if (f.geometry.type === 'Polygon') return f.geometry
  const parts = f.geometry.coordinates.map((coordinates): Polygon => ({ type: 'Polygon', coordinates }))
  return parts.reduce((a, b) => (path.area(b) > path.area(a) ? b : a))
}

export const COUNTRIES: CountryShape[] = world.features.map((f) => {
  const code = alpha2.get(String(f.id))
  return {
    code: code ?? f.properties.name,
    name: code ? countryName(code) : f.properties.name,
    d: path(f) ?? '',
    center: path.centroid(mainland(f)),
  }
})

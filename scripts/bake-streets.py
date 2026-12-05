"""Bake planar unions from the project's local metre coordinates. Requires GDAL/GEOS."""
import json
from pathlib import Path
from osgeo import ogr

data = Path(__file__).resolve().parents[1] / 'src/data'
raw = json.loads((data / 'merkatoMapData.json').read_text())

def line(points):
    result = ogr.Geometry(ogr.wkbLineString)
    for x, z in points:
        result.AddPoint_2D(x, z)
    return result

def merged(parts):
    collection = ogr.Geometry(ogr.wkbMultiPolygon)
    for part in parts:
        collection.AddGeometry(part)
    return collection.UnionCascaded()

def rings(geometry):
    if geometry.GetGeometryName() == 'POLYGON':
        return [[[[round(x, 3), round(y, 3)] for x,y,*_ in ring.GetPoints()[:-1]] for ring in geometry]]
    return [polygon for part in geometry for polygon in rings(part)]

drive = merged([line(r['pts']).Buffer(r['width']/2, 4) for r in raw['roads'] if not r['isPedestrian']])
walk = merged([line(r['pts']).Buffer(r['width']/2, 4) for r in raw['roads'] if r['isPedestrian']])
major = merged([line(r['pts']).Buffer(r['width']/2+0.95, 4) for r in raw['roads'] if r['width'] >= 7 and not r['isPedestrian']])
# Pedestrian entrances interrupt the raised verge. Driving and walking surfaces share edges.
surfaces = {'asphalt': rings(drive), 'paving': rings(walk.Difference(drive)),
            'verge': rings(major.Difference(drive.Union(walk)))}
(data/'streetSurfaces.json').write_text(json.dumps(surfaces,separators=(',',':')))

# Retain mapped outlines. Clip building edges where approximate road widths overlap them.
def polygon(points):
    ring = ogr.Geometry(ogr.wkbLinearRing)
    for x,y in [*points, points[0]]:
        ring.AddPoint_2D(x,y)
    poly = ogr.Geometry(ogr.wkbPolygon)
    poly.AddGeometry(ring)
    return poly.Buffer(0)

path = line([(p['x'],p['z']) for p in raw['routePts']])
assert path.Difference(drive).Length() < 0.01
clear = drive.Union(walk).Buffer(0.45)
buildings = []
occupied = []
for b in raw['buildings']:
    footprint = polygon(b['poly'])
    occupied.append(footprint)
    if b['kind'] in ('mosque','church'):
        buildings.append(b)
        continue
    for fragment in rings(footprint.Difference(clear)):
        outline = fragment[0]
        if len(outline) >= 3 and polygon(outline).Area() >= 8:
            buildings.append({**b,'poly':outline})
# Illustrative stalls fill gaps in mapped frontage along the mission. Keep entrances and bays open.
import math, random
rng = random.Random(4881)
obstacles = clear.Buffer(1.15).Union(merged(occupied).Buffer(1.2))
for r in raw['roads']:
    if r['isPedestrian']: continue
    for a,b in zip(r['pts'],r['pts'][1:]):
        dx,dz = b[0]-a[0],b[1]-a[1]
        length = math.hypot(dx,dz)
        if length < 13: continue
        ux,uz = dx/length,dz/length
        for side in (-1,1):
            s = rng.uniform(4,9)
            while s < length-5:
                w,d = rng.uniform(3.4,6.5),rng.uniform(2.8,4.2)
                gap = side*(r['width']/2+2.5+d/2)
                x,z = a[0]+ux*s-uz*gap,a[1]+uz*s+ux*gap
                outline = [[round(x+u*ux-v*uz,2),round(z+u*uz+v*ux,2)] for u,v in [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]]
                footprint = polygon(outline)
                if footprint.Distance(path)<37 and not footprint.Intersects(obstacles):
                    buildings.append(dict(id=-len(buildings)-1,name='',nameAm='',kind='shop',levels=1,poly=outline))
                    obstacles = obstacles.Union(footprint.Buffer(0.5))
                s += w + rng.uniform(1.3,6)
(data/'marketFootprints.json').write_text(json.dumps(buildings,separators=(',',':'),ensure_ascii=False))

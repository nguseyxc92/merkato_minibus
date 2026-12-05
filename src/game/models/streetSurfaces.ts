import type {RoadSegment} from '../../data/merkatoRoutes';
import * as THREE from 'three';
import surfaces from '../../data/streetSurfaces.json';
import type { TextureBundle } from '../textures';

// Rings include holes, so traffic islands and market blocks remain open.
export function buildStreetSurfaces(textures: TextureBundle, disposables: {dispose(): void}[], roads:RoadSegment[]=[]) {
  const street = new THREE.Group();
  for (const key of ['asphalt', 'paving', 'verge'] as const) {
    const positions: number[] = [];
    const uvs: number[] = [];
    const triangles: number[] = [];
    const height = key === 'verge' ? 0.15 : 0.045;
    for (const polygon of surfaces[key]) {
      const rings = polygon.map(ring => ring.map(([x,z]) => new THREE.Vector2(x,z)));
      const offset = positions.length / 3;
      const faces = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1));
      for (const ring of rings) {
        for (const p of ring) {
          positions.push(p.x, height, p.y);
          uvs.push(p.x / 6, p.y / 6);
        }
      }
      for (const [a,b,c] of faces) triangles.push(offset+a, offset+c, offset+b);
      if (key === 'verge') {
        for (const ring of rings) ring.forEach((p,i) => {
          const q = ring[(i+1)%ring.length];
          const start = positions.length/3;
          positions.push(p.x,0,p.y,q.x,0,q.y,q.x,height,q.y,p.x,height,p.y);
          uvs.push(0,0,p.distanceTo(q),0,p.distanceTo(q),height,0,height);
          triangles.push(start,start+1,start+2,start,start+2,start+3);
        });
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
    geo.setIndex(triangles);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: key === 'asphalt' ? textures.asphalt : key === 'verge' ? textures.sidewalk : textures.pedestrianLane,
      side: THREE.DoubleSide, roughness: 0.96,
    });
    const mesh = new THREE.Mesh(geo,mat);
    mesh.receiveShadow = true;
    street.add(mesh);
    disposables.push(mat,geo);
  }
  // Keep the top coat local to each mapped segment. Long, narrow city-wide
  // polygon triangles can disappear on graphics drivers with small index buffers.
  const positions:number[]=[],uvs:number[]=[],colors:number[]=[];
  for(const road of roads){
    for(let i=1;i<road.pts.length;i++){
      const [ax,az]=road.pts[i-1],[bx,bz]=road.pts[i],dx=bx-ax,dz=bz-az;
      const len=Math.hypot(dx,dz);if(len<.001)continue;
      const nx=-dz/len*road.width*.494,nz=dx/len*road.width*.494;
      // Grade each cross-section from dusty shoulders into darker wheel paths.
      const strips=[[-1,.66,.53,.40],[-.88,.50,.45,.39],[-.66,.41,.40,.39],[-.37,.51,.49,.46],[0,.55,.53,.50],[.37,.51,.49,.46],[.66,.41,.40,.39],[.88,.50,.45,.39],[1,.66,.53,.40]];
      for(let j=1;j<strips.length;j++){
        for(const [far,k] of [[0,j-1],[1,j],[1,j-1],[0,j-1],[0,j],[1,j]]){
          const [side,r,g,b]=strips[k],x=(far?bx:ax)+nx*side,z=(far?bz:az)+nz*side;
          positions.push(x,.052,z);uvs.push(x/6,z/6);colors.push(r,g,b);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const surface=new THREE.MeshStandardMaterial({map:textures.asphalt,vertexColors:true,roughness:.98});
  const top=new THREE.Mesh(geo,surface);top.receiveShadow=true;street.add(top);disposables.push(geo,surface);
  return street;
}

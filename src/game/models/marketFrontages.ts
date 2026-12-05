import textile from '../../assets/market/textile-bay.webp';
import timber from '../../assets/market/timber-bay.webp';
import doors from '../../assets/market/green-doors.webp';
import roofPhoto from '../../assets/market/roof.webp';
import stone from '../../assets/market/masonry.webp';
import {createShopTrade,type Counter} from './shopTrade';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingFootprint, RoadSegment } from '../../data/merkatoRoutes';
import type { TextureBundle } from '../textures';
import crateImage from '../../assets/crate.webp';

export function buildMarketFrontages(buildings: BuildingFootprint[], roads: RoadSegment[], t: TextureBundle, dispose: {dispose(): void}[]) {
  const group = new THREE.Group();
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const material = (map: THREE.Texture, color = 0xffffff) => {
    const m = new THREE.MeshStandardMaterial({map,color,roughness:0.88,side:THREE.DoubleSide});
    dispose.push(m);
    return m;
  };
  function photo(url:string){
    const texture=new THREE.TextureLoader().load(url);texture.colorSpace=THREE.SRGBColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;dispose.push(texture);return texture;
  }
  const shops = [textile,timber,doors].map(url=>material(photo(url)));
  const roofTexture=photo(roofPhoto);
  const upper = t.commercialFacade.map(tex => material(tex));
  const walls = [material(photo(stone)),...t.stuccoWalls.map(tex=>material(tex))];
  const ledge=new THREE.MeshStandardMaterial({color:0xaca197,roughness:.95});
  const iron=new THREE.MeshStandardMaterial({color:0x514e47,roughness:.72});
  dispose.push(ledge,iron);
  const signs = t.shopSigns.map(tex => material(tex));
  const tin = [0xb3aba0,0x918774,0xa19a8c,0x98786a].map(c => material(roofTexture,c));
  const crates = new THREE.TextureLoader().load(crateImage);
  crates.colorSpace = THREE.SRGBColorSpace;
  dispose.push(crates);
  const crate = material(crates);
  function batch(mat: THREE.Material, geo: THREE.BufferGeometry) {
    if (!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat)!.push(geo);
  }
  function panel(mat: THREE.Material, vertices: number[], u = 1, v = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,u,0,u,v,0,v],2));
    g.setIndex([0,1,2,0,2,3]);
    g.computeVertexNormals();
    batch(mat,g);
  }
  // Select the street-facing edge by looking for mapped street segments outside its normal.
  const segments = roads.flatMap(r => r.pts.slice(1).map((q,i) => [r.pts[i],q]));
  const counters:Counter[]=[];
  for (const b of buildings) {
    const seed = Math.abs(b.id);
    const points = b.poly.map(([x,z]) => new THREE.Vector2(x,z));
    if (!THREE.ShapeUtils.isClockWise(points)) points.reverse();
    const wallH = b.id < 0 ? 2.6 + seed%6/10 : 3.45;
    const height = wallH + Math.max(0,Math.min(8,b.levels)-1)*3.15;
    const roof = new THREE.BufferGeometry();
    roof.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(p=>[p.x,height,p.y]),3));
    roof.setAttribute('uv',new THREE.Float32BufferAttribute(points.flatMap(p=>[p.x/4,p.y/4]),2));
    roof.setIndex(THREE.ShapeUtils.triangulateShape(points,[]).flatMap(([a,b,c])=>[a,c,b]));
    roof.computeVertexNormals();
    batch(tin[seed%tin.length],roof);
    points.forEach((a,i) => {
      const b2 = points[(i+1)%points.length];
      const dx=b2.x-a.x, dz=b2.y-a.y, len=Math.hypot(dx,dz);
      if (len<0.05) return;
      const nx=-dz/len, nz=dx/len, mx=(a.x+b2.x)/2, mz=(a.y+b2.y)/2;
      const front = segments.some(([p,q]) => {
        const sx=q[0]-p[0],sz=q[1]-p[1];
        const k=THREE.MathUtils.clamp(((mx-p[0])*sx+(mz-p[1])*sz)/(sx*sx+sz*sz||1),0,1);
        const vx=p[0]+k*sx-mx,vz=p[1]+k*sz-mz,dist=Math.hypot(vx,vz);
        return dist<23 && vx*nx+vz*nz>dist*0.72;
      });
      const strip=(bottom:number,top:number,base=0,lip=base) => [
        a.x+nx*base,bottom,a.y+nz*base,b2.x+nx*base,bottom,b2.y+nz*base,
        b2.x+nx*lip,top,b2.y+nz*lip,a.x+nx*lip,top,a.y+nz*lip];
      panel(front?shops[(seed+i)%shops.length]:walls[seed%walls.length],strip(0,wallH),Math.max(1,Math.round(len/(front?3.7:6))));
      if (height>wallH) panel(upper[seed%upper.length],strip(wallH,height),Math.max(1,Math.round(len/8)),Math.max(1,(height-wallH)/6.3));
      if (!front || len<2.2) return;
      const bays=Math.max(1,Math.min(8,Math.floor(len/5)));
      for(let bay=0;bay<bays;bay++){
        const f=(bay+.5)/bays;
        counters.push({x:a.x+dx*f,z:a.y+dz*f,nx,nz,seed:seed+bay*13+i});
      }
      // Narrow balconies and projecting floor edges break up long commercial elevations.
      if(height>wallH+2.9&&len>7){
        const along=(w:number,h:number,d:number,f:number,y:number,out:number,mat:THREE.Material)=>{
          const geo=new THREE.BoxGeometry(w,h,d);
          geo.rotateY(-Math.atan2(dz,dx));geo.translate(a.x+dx*f+nx*out,y,a.y+dz*f+nz*out);
          batch(mat,geo);
        };
        const floors=Math.min(3,Math.floor((height-wallH+.03)/3.15));
        for(let level=0;level<floors;level++){
          const y=wallH+level*3.15;
          along(len,.17,.29,.5,y,.10,ledge);
          if((seed+i+level)%3!==0)continue;
          const width=Math.min(5.2,len*.55);
          along(width,.16,.81,.5,y+.12,.37,ledge);
          for(const lift of [.47,.92])along(width,.042,.042,.5,y+lift,.74,iron);
          for(let j=0;j<=6;j++)along(.033,.79,.034,.5+(j/6-.5)*width/len,y+.55,.74,iron);
        }
      }
      panel(tin[(seed+i)%tin.length],strip(wallH-0.35,wallH,0.86,0),len/4);
      if (len>4 && (seed+i)%3!==0) {
        const half=Math.min(2.2,len*0.35);
        const x=mx+nx*0.05,z=mz+nz*0.05,tx=dx/len*half,tz=dz/len*half;
        panel(signs[seed%signs.length],[x-tx,wallH-0.85,z-tz,x+tx,wallH-0.85,z+tz,x+tx,wallH-0.4,z+tz,x-tx,wallH-0.4,z-tz]);
      }
      if (b.id<0 && seed%3===0) {
        for(let stack=0;stack<1+seed%3+Number(seed%2===0);stack++) {
          const box=new THREE.BoxGeometry(0.65,0.41,0.48);
          box.rotateY(-Math.atan2(dz,dx));
          box.translate(mx+nx*0.4,0.21+stack*0.42,mz+nz*0.4);
          batch(crate,box);
        }
      }
    });
  }
  for (const [mat,geometries] of batches) {
    const merged=mergeGeometries(geometries)!;
    geometries.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(merged,mat);
    mesh.receiveShadow=true;
    mesh.castShadow=true;
    group.add(mesh);
    dispose.push(merged);
  }
  const trade=createShopTrade(counters,dispose);
  group.add(trade.group);
  for(const shop of shops){shop.emissiveMap=shop.map;shop.emissive.setHex(0xffdaa3);shop.emissiveIntensity=0;}
  return {...trade,group,setNight:(strength:number)=>{for(const shop of shops)shop.emissiveIntensity=.31*strength;},near:(x:number,z:number)=>counters.some(c=>(c.x-x)**2+(c.z-z)**2<225)};
}

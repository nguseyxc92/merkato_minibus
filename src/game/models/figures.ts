import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const sphere=new THREE.SphereGeometry(1,10,8);
const box=new THREE.BoxGeometry(1,1,1);
// One small seamless cloth grain shared by the crowd, including the instanced meshes.
const grain=new Uint8Array(32*32*4);
for(let i=0;i<32*32;i++){
  const x=i%32,y=Math.floor(i/32),n=234+((x*11+y*17+x*y*3)%12)+((x+y)%2)*8;
  grain.set([n,n,n,255],i*4);
}
const weave=new THREE.DataTexture(grain,32,32);weave.wrapS=weave.wrapT=THREE.RepeatWrapping;
weave.repeat.set(2,3);weave.magFilter=THREE.LinearFilter;weave.minFilter=THREE.LinearMipMapLinearFilter;weave.generateMipmaps=true;weave.needsUpdate=true;
const fabric=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,map:weave});
const cache=new Map<string,THREE.BufferGeometry>();
type Point=[number,number,number];
function section(rows:number[][]){
  return new THREE.LatheGeometry(rows.map(([r,y])=>new THREE.Vector2(r,y)),12);
}
const shirt=section([[.155,-.29],[.177,-.26],[.156,-.09],[.194,.12],[.203,.18],[.169,.214],[.075,.247]]);
const face=section([[.034,-.132],[.066,-.113],[.086,-.077],[.102,-.025],[.104,.038],[.097,.087],[.073,.115],[.02,.132]]);
const pants=section([[.059,-.37],[.069,-.32],[.081,-.18],[.093,-.03],[.082,.015]]);
const calf=section([[.053,-.33],[.062,-.31],[.072,-.18],[.064,-.04],[.068,.014]]);
const sleeve=section([[.053,-.205],[.063,-.196],[.071,-.08],[.075,-.013],[.052,.026]]);
const shawl=section([[.174,-.17],[.192,-.08],[.216,.08],[.177,.132],[.092,.17]]);
const skirt=section([[.205,-.3],[.213,-.29],[.177,-.13],[.135,.14],[.139,.17]]);
const skins=[0x805039,0x67412e,0x956548,0x553625,0x835840,0x714934];
const dark=0x211c1c;
let serial=0;
function shape(key:string,build:(add:(geo:THREE.BufferGeometry,pos:Point,size:Point,color:number,rotation?:Point)=>void)=>void){
  const found=cache.get(key);if(found)return found;
  const pieces:THREE.BufferGeometry[]=[];
  build((source,pos,size,color,rot=[0,0,0])=>{
    const geo=source.index?source.toNonIndexed():source.clone();
    geo.scale(...size);geo.rotateX(rot[0]);geo.rotateY(rot[1]);geo.rotateZ(rot[2]);geo.translate(...pos);
    const tone=new THREE.Color(color),rgb=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3){
      const ny=geo.attributes.normal.getY(i/3),shade=.91+.09*ny;
      rgb[i]=tone.r*shade;rgb[i+1]=tone.g*shade;rgb[i+2]=tone.b*shade;
    }
    geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));pieces.push(geo);
  });
  const geometry=mergeGeometries(pieces)!;pieces.forEach(g=>g.dispose());cache.set(key,geometry);return geometry;
}
export function makeFigure(cloth:number,wrap:number|null,load:boolean,baseSkin:THREE.Material,variant=serial++%6){
  const group=new THREE.Group(),skin=variant===0?(baseSkin as THREE.MeshStandardMaterial).color.getHex():skins[variant%6];
  const trousers=[0x344052,0x524641,0x303138,0x48473c,0x414a56,0x3e3433][variant%6];
  const torso=shape(['body',cloth,skin,wrap,load,variant].join('/'),add=>{
    add(shirt,[0,.99,0],[1,1,.68],cloth);
    add(sphere,[0,1.176,-.014],[.197,.060,.117],cloth);
    add(sphere,[0,1.262,0],[.064,.079,.064],skin);
    add(face,[0,1.393,.008],[1,1.04,.93],skin);
    add(sphere,[0,1.461,-.009],[.106,.083,.106],dark);
    if(variant%3===1)add(sphere,[0,1.426,-.113],[.089,.082,.077],dark);
    if(variant%3===2)for(let i=0;i<7;i++){const a=i*Math.PI/6;add(sphere,[.090*Math.cos(a),1.385,-.086*Math.sin(a)],[.033,.099,.035],dark);}
    for(const k of [-1,1]){
      add(sphere,[k*.098,1.39,.001],[.019,.033,.017],skin);
      add(sphere,[k*.042,1.403,.095],[.020,.008,.008],0xb59b88);
      add(sphere,[k*.041,1.403,.102],[.008,.008,.004],0x251c19);
      add(sphere,[k*.043,1.419,.093],[.028,.006,.009],dark,[0,0,-k*.12]);
      add(box,[k*.043,1.21,.065],[.06,.07,.012],cloth,[.26,0,-k*.49]);
    }
    add(sphere,[0,1.384,.103],[.018,.029,.025],skin);
    add(sphere,[0,1.350,.090],[.032,.007,.009],0x704535);
    if(wrap!==null){
      add(shawl,[0,1.064,0],[1,1,.73],wrap,[0,0,.10]);
      for(const y of [.927,.941])add(shawl,[0,y,0],[.95,.03,.73],0x756b55,[0,0,.10]);
    }else{
      add(box,[0,1.150,-.117],[.263,.009,.009],0x515552);
      add(box,[0,1.111,-.129],[.009,.069,.009],cloth);
      add(box,[-.084,1.085,.124],[.078,.073,.010],cloth,[0,-.2,0]);
      for(let i=0;i<4;i++)add(sphere,[0,1.17-i*.077,.121],[.007,.007,.004],0xb7aa94);
    }
    if(variant===4&&wrap!==null)add(skirt,[0,.57,0],[1,1,.78],0x605047);
    if(load){add(shawl,[0,1.61,0],[.91,.65,.94],0xbb9368);
      add(sphere,[0,1.728,0],[.166,.067,.15],0x9b7952);}
  });
  const mesh=(geo:THREE.BufferGeometry)=>{const m=new THREE.Mesh(geo,fabric);m.castShadow=true;return m;};
  const upper=shape('thigh'+trousers,add=>add(pants,[0,0,0],[1,1,1.09],trousers));
  const lower=shape('shin'+trousers,add=>{add(calf,[0,0,0],[1,1,1.04],trousers);
    add(sphere,[0,-.327,.034],[.073,.061,.137],0x382e2a);
    add(sphere,[0,-.367,.036],[.075,.019,.14],0x272527);});
  const legs=[-1,1].map(side=>{const leg=mesh(upper),shin=mesh(lower);
    leg.position.set(side*.092,.755,0);shin.position.y=-.36;leg.add(shin);group.add(leg);return leg;});
  group.add(mesh(torso));
  const armShape=shape('arm'+cloth+'/'+skin,add=>{
    add(sleeve,[0,0,0],[1,1,1],cloth);
    add(sphere,[0,-.267,.012],[.048,.102,.047],skin,[-.15,0,0]);
    add(sphere,[0,-.364,.034],[.041,.061,.036],skin);
  });
  for(const side of [-1,1]){
    const arm=mesh(armShape);arm.name=side===1?'rightArm':'leftArm';
    arm.position.set(side*.19,1.173,0);arm.rotation.z=side*.11;group.add(arm);
  }
  const h=[1.085,1.10,1.035,1.13,1.04,1.075][variant%6];
  group.scale.set(h*(.97+.025*(variant%4)),h,h);
  return {group,legL:legs[0],legR:legs[1]};
}
export function poseSeated(person:ReturnType<typeof makeFigure>){
  for(const leg of [person.legL,person.legR]){leg.rotation.x=-1.38;leg.children[0].rotation.x=1.45;}
  for(const name of ['leftArm','rightArm'])person.group.getObjectByName(name)!.rotation.x=-.48;
}
// Stall crowds share posed meshes by outfit, with the vendor's gesturing arm kept independent.
const distantLimb=new THREE.SphereGeometry(1,6,4);
export function stallFigure(index:number,vendor:boolean){
  const clothes=[0x386c67,0xab7750,0x485874,0x9e846a,0x805665,0x73784f];
  const person=makeFigure(clothes[index],index%3===1?0xd6cbb1:null,false,new THREE.MeshStandardMaterial({color:skins[index]}),index);
  const root=person.group,arm=root.getObjectByName('rightArm') as THREE.Mesh;
  const armGeo=arm.geometry;
  if(vendor)arm.removeFromParent();
  root.updateMatrixWorld(true);
  const parts:THREE.BufferGeometry[]=[];
  root.traverse(o=>{if(o instanceof THREE.Mesh)parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));});
  const geometry=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());
  const distant=shape('stall-distance'+index+vendor,add=>{
    const ellipsoid=(pos:Point,size:Point,color:number)=>{
      add(distantLimb,[pos[0]*root.scale.x,pos[1]*root.scale.y,pos[2]*root.scale.z],
        [size[0]*root.scale.x,size[1]*root.scale.y,size[2]*root.scale.z],color);
    };
    const cloth=index%3===1?0xd6cbb1:clothes[index];
    ellipsoid([0,1.006,0],[.202,.304,.139],cloth);
    ellipsoid([0,1.395,0],[.104,.140,.101],skins[index]);
    ellipsoid([0,1.465,-.012],[.106,.077,.104],dark);
    for(const side of [-1,1]){
      ellipsoid([side*.09,.38,0],[.078,.38,.085],0x414047);
      if(!vendor||side===-1)ellipsoid([side*.207,.987,0],[.058,.203,.060],cloth);
    }
  });
  return {geometry,distant,armGeo,material:fabric,scale:root.scale.clone(),arm:arm.position.clone()};
}

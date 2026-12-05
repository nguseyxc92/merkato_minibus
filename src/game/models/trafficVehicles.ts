import {makeFigure,poseSeated} from './figures';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
type P=[number,number,number];
type Kind='minibus'|'lada'|'isuzu';
const coat=(color:number,roughness=.6,metalness=.12)=>new THREE.MeshStandardMaterial({color,roughness,metalness,side:THREE.DoubleSide});
const trim=coat(0x282928),bright=coat(0xb4b1a2,.35,.48),rubber=coat(0x282628,.96),glass=coat(0x576c72,.23,.3);
const lamp=coat(0xdfd3ac,.31),amber=coat(0xcd8436),plate=coat(0xe1deca),black=coat(0x303337);
let reflections:THREE.CubeTexture|null=null;
export function daylight(){
  if(reflections)return reflections;
  // A low-frequency street reflection remains visible on paint and glass at any zoom.
  const images=Array.from({length:6},(_,face)=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d')!,sky=ctx.createLinearGradient(0,0,0,64);
    sky.addColorStop(0,'#658397');sky.addColorStop(.48,'#d5d2bd');sky.addColorStop(1,'#514c43');
    ctx.fillStyle=face===2?'#a5c0ca':face===3?'#645e51':sky;ctx.fillRect(0,0,64,64);
    if(face!==2&&face!==3)for(let k=0;k<9;k++){const y=31+8*Math.sin(k*5+face);
      ctx.fillStyle=['#807561','#646159','#8d8174'][k%3];ctx.fillRect(k*8,y,8,52-y);
      ctx.fillStyle='#4d5050';ctx.fillRect(k*8+1,y+2,4,3);}
    return canvas;
  });
  reflections=new THREE.CubeTexture(images);reflections.colorSpace=THREE.SRGBColorSpace;reflections.needsUpdate=true;
  glass.envMap=reflections;glass.envMapIntensity=.83;glass.transparent=true;glass.opacity=.38;glass.depthWrite=false;
  return reflections;
}
const prototypes=new Map<string,THREE.Group>();
const wheel=new THREE.Group();
for(const [radius,width,mat] of [[.329,.199,rubber],[.218,.207,bright],[.162,.212,trim],[.115,.218,bright]] as const){
  const geo=new THREE.CylinderGeometry(radius,radius,width,24);geo.rotateZ(Math.PI/2);wheel.add(new THREE.Mesh(geo,mat));
}
for(let i=0;i<5;i++)for(const side of [-1,1]){
  const a=i*Math.PI*2/5,g=new THREE.CylinderGeometry(.016,.016,.014,6);g.rotateZ(Math.PI/2);
  g.translate(side*.111,.083*Math.cos(a),.083*Math.sin(a));wheel.add(new THREE.Mesh(g,black));
}
function combine(group:THREE.Group){
  group.updateMatrixWorld(true);
  const by=new Map<THREE.Material,THREE.BufferGeometry[]>();
  group.traverse(o=>{if(o instanceof THREE.Mesh){
    const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);geo.deleteAttribute('uv');
    if(!by.has(o.material))by.set(o.material,[]);by.get(o.material)!.push(geo);
  }});
  const result=new THREE.Group();
  for(const [m,parts] of by){const mesh=new THREE.Mesh(mergeGeometries(parts)!,m);mesh.castShadow=true;mesh.receiveShadow=true;result.add(mesh);parts.forEach(g=>g.dispose());}return result;
}
const wheelRig=combine(wheel);
export function trafficVehicle(kind:Kind,shadowTex:THREE.Texture,variant:number){
  const sedan=kind==='lada',truck=kind==='isuzu',van=kind==='minibus',half=sedan?.806:truck?.92:.84;
  const front=sedan?-1.94:-2.2,rear=sedan?1.94:truck?2.44:2.2;
  const key=kind+(variant%3);
  if(!prototypes.has(key)){
    const g=new THREE.Group();
    const paint=coat((truck?[0xd4d0b9,0xbb783f,0x708482]:[0x276699,0x2e719d,0x356a96])[variant%3],.44,.24);
    const roof=coat(truck?0xbdb7a7:0xe8e6db,.53,.18);
    paint.envMap=daylight();paint.envMapIntensity=.50;roof.envMap=paint.envMap;roof.envMapIntensity=.32;
    function part(x:number,y:number,z:number,w:number,h:number,d:number,m:THREE.Material,r=.014){
      const geo=new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2));geo.translate(x,y,z);g.add(new THREE.Mesh(geo,m));
    }
    function quad(a:P,b:P,c:P,d:P,m:THREE.Material){
      const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...d,...b,...c,...d],3));
      geom.computeVertexNormals();g.add(new THREE.Mesh(geom,m));
    }
    function beam(a:P,b:P,r:number,m:THREE.Material){
      const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A);
      const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,v.length(),8),m);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
      o.position.copy(A.add(B).multiplyScalar(.5));g.add(o);
    }
    const belt=sedan?.86:1.14,top=sedan?1.40:1.91;
    const loF=sedan?-.99:front+.07,hiF=sedan?-.59:front+.34,loB=sedan?1.14:truck?-.65:rear-.08,hiB=sedan?.72:loB-.07;
    // The sill steps up over each tyre, leaving actual wheel wells in the painted body.
    const axles=sedan?[-1.19,1.21]:[-1.39,1.35];
    const outline=new THREE.Shape();outline.moveTo(front,belt);outline.lineTo(rear,belt);outline.lineTo(rear,.39);
    for(const z of axles.slice().reverse()){
      outline.lineTo(z+.365,.39);
      for(let i=0;i<=16;i++){const a=i*Math.PI/16;outline.lineTo(z+.365*Math.cos(a),.35+.365*Math.sin(a));}
    }
    outline.lineTo(front,.39);outline.closePath();
    const hull=new THREE.ExtrudeGeometry(outline,{depth:2*half,bevelEnabled:false});hull.rotateY(-Math.PI/2);hull.translate(half,0,0);g.add(new THREE.Mesh(hull,paint));
    part(0,.34,.04,half*1.82,.14,rear-front-.10,black);
    const upperX=half-.086,baseX=half-.025;
    // Glazing surfaces follow the roof taper and the windshield rake.
    quad([-baseX,belt,loF],[baseX,belt,loF],[upperX,top,hiF],[-upperX,top,hiF],glass);
    quad([baseX,belt,loB],[-baseX,belt,loB],[-upperX,top,hiB],[upperX,top,hiB],glass);
    part(0,top+.018,(hiB+hiF)/2,upperX*2+.065,.083,hiB-hiF+.1,roof,.04);
    const seatZ=sedan?-.39:front+.67,hip=sedan?.50:.83;
    for(const x of [-.38,.38]){
      part(x,hip,seatZ,.43,.10,.39,trim,.04);
      part(x,hip+.18,seatZ+.17,.42,.40,.095,black,.04);
    }
    const occupant=makeFigure(0x728079,null,false,trim,1);poseSeated(occupant);
    occupant.group.rotation.y=Math.PI;occupant.group.scale.setScalar(sedan?.96:1.02);
    occupant.group.position.set(-.38,hip-.755*occupant.group.scale.y,seatZ);
    for(const side of [-1,1]){
      const x=side*baseX,u=side*upperX;
      quad([x,belt,loF],[x,belt,loB],[u,top,hiB],[u,top,hiF],glass);
      const panes=truck?1:sedan?2:4;
      for(let i=0;i<=panes;i++){
        const f=i/panes,z=loF+(loB-loF)*f,t=hiF+(hiB-hiF)*f;
        beam([x,belt,z],[u,top,t],i===0||i===panes?.039:.03,roof);
        if(i>0){part(side*(half+.002),belt-.078,z-.14,.018,.032,.13,trim);
          part(side*(half+.002),belt-.18,z-.04,.009,.31,.011,trim);}
      }
      part(side*half,belt-.018,(loF+loB)/2,.035,.046,loB-loF,bright);
      part(side*(half+.071),belt+.19,loF+.19,.14,.135,.11,trim,.035);
      part(side*half,.735,(rear+front)/2,.018,.023,rear-front-.11,bright);
    }
    for(const z of [front-.017,rear+.017])part(0,.48,z,2*half+.05,.125,.13,trim,.048);
    part(0,.715,front-.012,half*1.10,.171,.037,trim);
    for(let i=0;i<4;i++)part(0,.656+i*.039,front-.037,half*1.05,.012,.012,bright);
    for(const side of [-1,1]){
      part(side*(half-.173),.745,front-.025,.254,.146,.045,lamp,.029);
      part(side*(half-.06),.744,front-.052,.061,.135,.02,amber);
      beam([side*.62,belt+.015,loF],[side*.22,belt+.093,loF+.03],.012,trim);
    }
    part(0,.57,rear+.04,.37,.105,.02,plate);
    for(let i=0;i<6;i++)part(-.118+i*.048,.57,rear+.054,.016,.05,.006,trim);
    if(truck){
      part(0,1.42,.92,1.87,1.21,2.97,roof,.028);
      for(const side of [-1,1])for(let i=0;i<20;i++)part(side*.941,1.44,-.49+i*.143,.028,1.10,.025,bright);
      part(0,1.41,2.416,.021,1.17,.019,trim);
      for(const x of [-.60,.60])part(x,1.44,2.428,.028,1.05,.037,bright);
    }else if(van){for(let j=0;j<4;j++)part(0,top+.061,hiF+.46+j*.77,1.40,.025,.026,roof);}
    else{part(0,belt+.014,front+.44,1.49,.033,.82,paint,.015);part(0,belt+.014,rear-.32,1.49,.033,.57,paint);}
    const staticCar=combine(g);
    staticCar.add(occupant.group);
    prototypes.set(key,staticCar);
    g.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
  }
  const group=prototypes.get(key)!.clone(),wheels:THREE.Group[]=[];
  for(const side of [-1,1])for(const z of (sedan?[-1.19,1.21]:[-1.39,1.35])){
    const w=wheelRig.clone();w.position.set(side*(half-.073),.345,z);group.add(w);wheels.push(w);
  }
  const brakeLightMat=coat(0xb23c36);brakeLightMat.emissive.setHex(0xef3025);
  for(const side of [-1,1]){const light=new THREE.Mesh(new RoundedBoxGeometry(.20,.133,.042,2,.012),brakeLightMat);light.position.set(side*(half-.14),.78,rear+.021);group.add(light);}
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.35,rear-front+.35),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.53}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.067;group.add(shadow);
  return {group,brakeLightMat,wheels};
}

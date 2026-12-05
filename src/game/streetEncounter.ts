import {contact,type Body} from './vehicleContact';
import * as THREE from 'three';
import {createPersonMesh} from './models/livingMarket';
import {DISTRICT_BOUNDS} from './models/landmarks';
import {resolveCircleVsFootprint,type DrivingInput,type MinibusPhysicsState} from './physics';
import type {MerkatoWorldData} from '../data/merkatoRoutes';
import {FINE_ETB,BRIBE_ETB,BRIBE_SAFETY_PENALTY} from './shiftLedger';
export interface Obstacles{vehicles?:Body[];stall?:(x:number,z:number,r:number)=>boolean;walls:{ax:number;az:number;bx:number;bz:number}[];circles:{x:number;z:number;radius:number}[]}
export const NO_OBSTACLES:Obstacles={walls:[],circles:[]};
const BODY_HALF_W=.95,BODY_HALF_L=2.3,REACH=1.5;   // taxi body (physics uses .88 x 2.25) and how close to its edge you must stand to get in
export type CaseStage='approach'|'statement'|'dispute'|'decision'|'ticket'|'bribed'|null;
export interface CaseLine{who:'officer'|'driver';speaker:string;am:string;translit:string;en:string}
const OFFICER='Traffic officer',DRIVER='You (driver)';
const LINES:Record<Exclude<CaseStage,null>,CaseLine[]>={
  approach:[{who:'officer',speaker:OFFICER,am:'ኧረ! አቁም፣ አቁም!',translit:'Ere! Akum, akum!',en:'Hey! Stop, stop!'}],
  statement:[{who:'officer',speaker:OFFICER,am:'አቁም! እግረኛ ገጭተሃል። ቅጣቱ ሁለት ሺህ ብር ነው።',translit:'Akum! Egrenya gechitehal. Kitatu hulet shih birr new.',en:`You hit a pedestrian. The fine is ${FINE_ETB.toLocaleString('en-US')} ETB.`}],
  dispute:[{who:'driver',speaker:DRIVER,am:'ሰውየው በድንገት ወጣ! ቀስ ብዬ ነበር የምነዳው።',translit:'Sewiyew bedinget wetta! Kes biye neber yemnedaw.',en:'The man stepped out suddenly! I was driving slowly.'}],
  decision:[{who:'officer',speaker:OFFICER,am:'ሕጉ ሕግ ነው። ምርጫህን ምረጥ።',translit:'Higu hig new. Mirchahin mirt.',en:'The law is the law. Make your choice.'}],
  ticket:[{who:'officer',speaker:OFFICER,am:'እሺ፣ ይኸው የቅጣት ወረቀት።',translit:'Eshi, yihew ye-kitat werekit.',en:'Fine. Here is your citation.'}],
  bribed:[{who:'driver',speaker:DRIVER,am:'ጉዳዩን እዚሁ እንጨርሰው? አምስት መቶ ብር።',translit:'Gudayun izihu inchersew? Amist meto birr.',en:`Can we settle this here? ${BRIBE_ETB} birr.`},
          {who:'officer',speaker:OFFICER,am:'ዝም በል። ሂድ፣ ግን ዳግመኛ አይሁን።',translit:'Zim bel. Hid, gin dagmegna ayihun.',en:'Keep quiet. Go, but never again.'}],
};
export const BRIBE_CONSEQUENCE=`No citation, but Safe Score −${BRIBE_SAFETY_PENALTY}`;
export class StreetEncounter {
  readonly group=new THREE.Group();
  private skin=new THREE.MeshStandardMaterial({color:0x774d34});
  driver=createPersonMesh(0x5a6869,null,false,this.skin,0);
  officer=createPersonMesh(0x91a06e,null,false,this.skin);
  paper=new THREE.Mesh(new THREE.BoxGeometry(.19,.24,.012),new THREE.MeshStandardMaterial({color:0xf5e5bb}));
  stage:CaseStage=null;
  walking=false;heading=0;anim:{kind:'exit'|'enter';t:number;from:THREE.Vector3;to:THREE.Vector3}|null=null;serial=0;immunity=0;location='';ticketT=0;age=0;
  doorRatio=0;
  private timer=0;private wave=0;
  constructor(){
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.15,.14,.08,12),new THREE.MeshStandardMaterial({color:0xe9e6d7}));cap.position.y=1.51;this.officer.group.add(cap);
    this.paper.position.set(.23,1.11,.23);this.officer.group.add(this.paper);
    const dark=new THREE.MeshStandardMaterial({color:0x151515}),gold=new THREE.MeshStandardMaterial({color:0xe3b341,metalness:.3,roughness:.5});
    const brim=new THREE.Mesh(new THREE.BoxGeometry(.2,.014,.1),dark);brim.position.set(0,1.47,.13);this.officer.group.add(brim);
    const badge=new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.012),gold);badge.position.set(-.07,1.07,.135);this.officer.group.add(badge);
    const sash=new THREE.Mesh(new THREE.BoxGeometry(.3,.05,.012),new THREE.MeshStandardMaterial({color:0xf2f2f2}));sash.position.set(0,.93,.13);this.officer.group.add(sash);
    this.group.add(this.driver.group,this.officer.group);this.reset();
  }
  reset(){this.doorRatio=0;this.walking=false;this.anim=null;this.stage=null;this.ticketT=0;this.location='';this.serial=0;this.wave=0;this.immunity=0;this.driver.group.visible=this.officer.group.visible=false;}
  get lines():CaseLine[]{return this.stage?LINES[this.stage]:[];}
  /** Ticket may be taken only after the officer's hand has reached the window. */
  get canTake(){return this.stage==='bribed'||(this.stage==='ticket'&&this.ticketT>=.9);}
  begin(taxi:MinibusPhysicsState,location:string){
    if(this.stage||this.walking||this.immunity>0)return false;
    this.stage='approach';this.serial++;this.timer=0;this.age=0;this.ticketT=0;this.location=location;taxi.speed=0;
    const o=this.officer.group;o.visible=true;this.paper.visible=false;this.placeOfficer(taxi,0);return true;
  }
  /** Returns the money event for the engine to apply once, or null. Every transition is valid from exactly one stage. */
  decision(action:'next'|'pay'|'bribe'|'take'):'paid'|'bribed'|null{
    if(action==='next'){
      if(this.age<.6)return null;       // a double press cannot skip a line nobody has read
      if(this.stage==='statement'){this.stage='dispute';this.age=0;}
      else if(this.stage==='dispute'){this.stage='decision';this.age=0;}
      return null;
    }
    if(this.stage==='decision'&&action==='pay'){this.stage='ticket';this.age=0;this.ticketT=0;this.paper.visible=true;return 'paid';}
    if(this.stage==='decision'&&action==='bribe'){this.stage='bribed';this.age=0;return 'bribed';}
    if(action==='take'&&this.canTake){this.stage=null;this.immunity=6;this.paper.visible=false;this.officer.group.visible=false;}
    return null;
  }
  /** Officer stands at the driver's (left) window. k=0 starts behind the taxi, k=1 is beside the cab. */
  private placeOfficer(taxi:MinibusPhysicsState,k:number){
    const f=[Math.sin(taxi.heading),-Math.cos(taxi.heading)],r=[Math.cos(taxi.heading),Math.sin(taxi.heading)];
    const fwd=-7+8.9*k,lat=-2.5+.6*k;
    this.officer.group.position.set(taxi.x+f[0]*fwd+r[0]*lat,0,taxi.z+f[1]*fwd+r[1]*lat);
  }
  /** Everything a pedestrian cannot walk through. */
  clearPosition(x:number,z:number,world:MerkatoWorldData,ob:Obstacles,taxi?:MinibusPhysicsState,r=.3){
    if(!(x>DISTRICT_BOUNDS.minX+1&&x<DISTRICT_BOUNDS.maxX-1&&z>DISTRICT_BOUNDS.minZ+1&&z<DISTRICT_BOUNDS.maxZ-1))return false;
    if(ob.vehicles?.some(b=>contact(x,z,r,b)))return false;
    if(ob.stall?.(x,z,r))return false;
    if(world.buildings.some(b=>resolveCircleVsFootprint(x,z,r,b).hit))return false;
    for(const w of ob.walls){const vx=w.bx-w.ax,vz=w.bz-w.az,t=Math.max(0,Math.min(1,((x-w.ax)*vx+(z-w.az)*vz)/(vx*vx+vz*vz||1)));
      if(Math.hypot(x-(w.ax+t*vx),z-(w.az+t*vz))<r+.14)return false;}
    for(const c of ob.circles)if(Math.hypot(x-c.x,z-c.z)<c.radius+r)return false;
    if(taxi&&this.bodyDistance(x,z,taxi)<r)return false;
    return true;
  }
  /** Distance from a point to the taxi's body rectangle (0 when inside it). */
  bodyDistance(x:number,z:number,taxi:MinibusPhysicsState){
    const dx=x-taxi.x,dz=z-taxi.z,f=[Math.sin(taxi.heading),-Math.cos(taxi.heading)],r=[Math.cos(taxi.heading),Math.sin(taxi.heading)];
    const lz=dx*f[0]+dz*f[1],lx=dx*r[0]+dz*r[1];
    return Math.hypot(Math.max(Math.abs(lx)-BODY_HALF_W,0),Math.max(Math.abs(lz)-BODY_HALF_L,0));
  }
  /** Returns a short message for the HUD. Exiting needs a stopped taxi and a clear patch of ground beside it. */
  toggleFoot(taxi:MinibusPhysicsState,world:MerkatoWorldData,ob:Obstacles){
    if(this.stage||this.anim)return '';
    const body=this.driver.group;
    if(Math.abs(taxi.speed)>.35)return 'Stop the minibus before using the driver’s door.';
    const seat=this.cabPoint(taxi,-.42,1.20);
    const kerb=this.cabPoint(taxi,-1.63,.91);
    if(this.walking&&!this.atDriverDoor(taxi))return 'Walk to the front left door to get in.';
    // Sample the swept outer edge as well as the driver's landing.
    for(let i=0;i<=6;i++){
      const angle=1.16*i/6;
      const tip=this.cabPoint(taxi,-.865-1.24*Math.sin(angle),2.04-1.24*Math.cos(angle));
      if(!this.clearPosition(tip.x,tip.z,world,ob,undefined,.12))return 'The driver’s door is blocked.';
    }
    if(!this.clearPosition(kerb.x,kerb.z,world,ob,taxi))return 'There is no clear ground beside the driver’s door.';
    if(this.walking){
      this.anim={kind:'enter',t:0,from:body.position.clone(),to:seat};
      return 'Opening the driver’s door…';
    }
    taxi.speed=0;this.heading=taxi.heading;this.walking=true;body.visible=true;body.position.copy(seat);
    this.anim={kind:'exit',t:0,from:seat,to:kerb};return 'Opening the driver’s door…';
  }
  private cabPoint(taxi:MinibusPhysicsState,side:number,forward:number){
    const c=Math.cos(taxi.heading),s=Math.sin(taxi.heading);
    return new THREE.Vector3(taxi.x+c*side+s*forward,0,taxi.z+s*side-c*forward);
  }
  atDriverDoor(taxi:MinibusPhysicsState){
    const point=this.cabPoint(taxi,-1.63,.91),p=this.driver.group.position;
    const side=(p.x-taxi.x)*Math.cos(taxi.heading)+(p.z-taxi.z)*Math.sin(taxi.heading);
    return side<-.98&&Math.hypot(p.x-point.x,p.z-point.z)<.91;
  }
  greet(){this.wave=2.3;}
  /** Third-person camera that stops short of walls instead of clipping into them. */
  private followCamera(camera:THREE.PerspectiveCamera,p:THREE.Vector3,world:MerkatoWorldData,ob:Obstacles){
    const fx=Math.sin(this.heading),fz=-Math.cos(this.heading);
    let d=3.6;
    for(;d>1.0;d-=.4){const cx=p.x-fx*d,cz=p.z-fz*d;if(!world.buildings.some(b=>resolveCircleVsFootprint(cx,cz,.35,b).hit))break;}
    camera.position.set(p.x-fx*d,1.5+d*.18,p.z-fz*d);camera.lookAt(p.x+fx*1.2,1.25,p.z+fz*1.2);
  }
  update(dt:number,input:DrivingInput,run:boolean,taxi:MinibusPhysicsState,world:MerkatoWorldData,camera:THREE.PerspectiveCamera,ob:Obstacles,yawDelta=0){
    this.timer+=dt;this.age+=dt;
    if(this.stage){
      const o=this.officer.group,k=Math.min(1,this.timer/2.4);
      this.placeOfficer(taxi,k);
      const f=[Math.sin(taxi.heading),-Math.cos(taxi.heading)],r=[Math.cos(taxi.heading),Math.sin(taxi.heading)];
      const eye=new THREE.Vector3(taxi.x-r[0]*.42+f[0]*1.15,1.55,taxi.z-r[1]*.42+f[1]*1.15);
      o.lookAt(eye.x,0,eye.z);                      // person models face +z
      this.officer.legL.rotation.x=k<1?.5*Math.sin(this.timer*8):0;this.officer.legR.rotation.x=-this.officer.legL.rotation.x;
      if(k===1&&this.stage==='approach'){this.stage='statement';this.age=0;}
      if(this.stage==='ticket'){this.ticketT+=dt;const t=Math.min(1,this.ticketT/.9);this.paper.position.set(.23-.18*t,1.11+.1*t,.23+.55*t);}
      camera.position.copy(eye);camera.lookAt(o.position.x,.95,o.position.z);return;
    }
    const body=this.driver.group,p=body.position;
    if(this.anim){                                   // stepping out of / into the cab: no steering, camera blends
      const a=this.anim;a.t=Math.min(1,a.t+dt/2.15);
      const t=a.kind==='exit'?a.t:1-a.t;
      const ramp=(lo:number,hi:number)=>THREE.MathUtils.smoothstep(t,lo,hi);
      this.doorRatio=ramp(.08,.32)*(1-ramp(.77,.98));
      const step=ramp(.34,.73),outside=a.kind==='exit'?a.to:a.from,seat=a.kind==='exit'?a.from:a.to;
      const threshold=this.cabPoint(taxi,-1.08,1.03);
      if(step<.5)p.lerpVectors(seat,threshold,step*2);else p.lerpVectors(threshold,outside,step*2-1);
      const seated=1-step;
      p.y=-.05*seated+.095*Math.sin(Math.PI*step);
      body.rotation.set(-.13*Math.sin(Math.PI*step),Math.PI-taxi.heading+1.22*Math.sin(Math.PI*step),0);
      this.driver.legL.rotation.x=-1.35*(1-ramp(.34,.58));
      this.driver.legR.rotation.x=-1.35*(1-ramp(.48,.73));
      this.driver.legL.children[0].rotation.x=-this.driver.legL.rotation.x;
      this.driver.legR.children[0].rotation.x=-this.driver.legR.rotation.x;
      const hand=body.getObjectByName('leftArm')!;
      const reach=ramp(0,.09)*(1-ramp(.95,1));
      hand.rotation.set(-.56*reach,0,-.12-.83*reach);
      const cameraSpot=this.cabPoint(taxi,-3.8,-1.25);
      camera.position.set(cameraSpot.x,1.92,cameraSpot.z);camera.lookAt(threshold.x,.96,threshold.z);
      if(a.t>=1){
        this.anim=null;this.doorRatio=0;hand.rotation.set(0,0,-.12);
        if(a.kind==='enter'){this.walking=false;body.visible=false;}
      }
      return;
    }
    this.heading+=(Number(input.right)-Number(input.left))*dt*2.25+yawDelta;
    const stride=(Number(input.throttle)-Number(input.brake))*(run?4.35:1.85);
    const mx=Math.sin(this.heading)*stride*dt,mz=-Math.cos(this.heading)*stride*dt;
    // Slide along obstacles: try the full step, then each axis on its own.
    if(this.clearPosition(p.x+mx,p.z+mz,world,ob,taxi))p.set(p.x+mx,0,p.z+mz);
    else if(this.clearPosition(p.x+mx,p.z,world,ob,taxi))p.x+=mx;
    else if(this.clearPosition(p.x,p.z+mz,world,ob,taxi))p.z+=mz;
    body.rotation.y=Math.PI-this.heading;this.driver.legL.rotation.x=Math.sin(this.timer*(run?12:7))*Math.sign(stride)*.52;
    this.driver.legR.rotation.x=-this.driver.legL.rotation.x;
    body.getObjectByName('leftArm')!.rotation.x=-this.driver.legL.rotation.x*.78;
    body.getObjectByName('rightArm')!.rotation.x=this.driver.legL.rotation.x*.78;
    this.driver.legL.children[0].rotation.x=Math.max(0,this.driver.legL.rotation.x);
    this.driver.legR.children[0].rotation.x=Math.max(0,this.driver.legR.rotation.x);
    this.wave=Math.max(0,this.wave-dt);body.getObjectByName('rightArm')!.rotation.z=this.wave>0?-1.9+Math.sin(this.timer*10)*.28:.15;
    this.followCamera(camera,p,world,ob);
  }
}

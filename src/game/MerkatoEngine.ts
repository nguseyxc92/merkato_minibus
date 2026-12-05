import {ShiftSky,shiftMinutes} from './shiftSky';
import {selectShift,type Origin} from '../data/shifts';
import {LiveRadio,stations} from './liveRadio';
import {StreetEncounter,BRIBE_CONSEQUENCE,type Obstacles} from './streetEncounter';
import {ShiftLedger,BRIBE_SAFETY_PENALTY} from './shiftLedger';
import {buildNeighborhood} from './models/neighborhood';
import {buildLightRail} from './models/lightRail';
import {MarketSound} from './marketSound';
import horizonPhoto from '../assets/market/horizon.webp';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getMerkatoWorld, type MerkatoWorldData } from '../data/merkatoRoutes';
import { MerkatoAudioEngine } from './audio';
import { MissionDirector, MAX_SEATS, type MissionSnapshot } from './mission';
import { createLivingMarket, type LivingMarketSystem, type TrafficDensity } from './models/livingMarket';
import { buildMerkatoWorldScene, type MerkatoSceneAssets } from './models/landmarks';
import { createEthiopianMinibus, type MinibusRig } from './models/minibus';
import {
  resolveCircleVsFootprint,
  createInitialPhysics,
  recoverToNearestRoute,
  stepMinibusPhysics,
  type DrivingInput,
  type MinibusPhysicsState,
} from './physics';
import { createMerkatoTextures, type TextureBundle } from './textures';

// Radio, shifts, the police encounter (Batch 2) and getting out to walk (Batch 3) are live.
const WALKING_ENABLED=true;
const ENCOUNTER_ENABLED=true;

export class MerkatoEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private world: MerkatoWorldData;
  private textures: TextureBundle;
  private worldAssets: MerkatoSceneAssets;
  private minibus: MinibusRig;
  private market: LivingMarketSystem;
  private audio: MerkatoAudioEngine;
  private physics: MinibusPhysicsState;
  private mission: MissionDirector;

  private phase: 'title' | 'playing' | 'paused' | 'completed' = 'title';
  private cameraMode: 'driver' | 'chase' = 'chase';
  private trafficDensity: TrafficDensity = 'normal';

  private rail=buildLightRail();
  private encounter=new StreetEncounter();
  private ledger=new ShiftLedger();
  private touchRun=false;private yawAccum=0;private prevWalking=false;private dragX:number|null=null;
  private reading:{am:string;en:string;until:number}|null=null;
  private neighborhood!:ReturnType<typeof buildNeighborhood>;
  private radio=new LiveRadio(()=>{if(this.mission&&!this.disposed)this.emitSnapshot(true);});
  origin:Origin='random';
  private lastShift=-1;
  private marketSound=new MarketSound();
  private marketTime=0;
  private hornUntil=0;
  private nextFare=0;
  private scheme:'both'|'wasd'|'arrows'='both';
  private sky=new ShiftSky();
  private hemisphere!:THREE.HemisphereLight;
  public departureMinute:number|null=null;
  private startMinute=16*60;
  private orbit=0;
  private orbitIdle=0;
  private headlamp=new THREE.SpotLight(0xffe3b5,0,55,.47,.70,1.25);
  private skyline:THREE.Mesh;
  private keysHeld = new Set<string>();
  private touchInput: DrivingInput = { throttle: false, brake: false, left: false, right: false };

  private frameId = 0;
  private lastTimeMs = performance.now();
  private elapsed = 0;
  private hitstopTimer = 0;
  private shakeStrength = 0;
  private lastSnapshotEmit = 0;
  private transientNotice: { text: string; until: number } | null = null;

  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private _vecA = new THREE.Vector3();
  private _vecB = new THREE.Vector3();
  private sunLight: THREE.DirectionalLight;

  private onSnapshot: (snap: MissionSnapshot) => void;
  private onNotice?: (msg: string | null) => void;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: MissionSnapshot) => void,
    onNotice?: (msg: string | null) => void
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onNotice = onNotice;

    // Software WebGL guard from Three.js skill
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Scene + Addis Ababa high-altitude warm sunlight sky & horizon fog
    const scene = new THREE.Scene();
    const skyColor = 0xc9dff2;
    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.Fog(skyColor, 180, 720);
    this.scene = scene;
    scene.add(this.rail.group,this.sky.dome);
    const horizon=new THREE.TextureLoader().load(horizonPhoto);
    horizon.colorSpace=THREE.SRGBColorSpace;horizon.wrapS=THREE.MirroredRepeatWrapping;horizon.repeat.x=8;
    this.skyline=new THREE.Mesh(new THREE.CylinderGeometry(680,680,126,100,1,true),
      new THREE.MeshBasicMaterial({map:horizon,side:THREE.BackSide,fog:false,color:0xede7dc,transparent:true,depthWrite:false}));
    this.skyline.renderOrder=-2;scene.add(this.skyline);

    // Mandatory studio environment map via PMREMGenerator + RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environmentIntensity=.26;

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.12, 1600);

    // Warm/cool 3-point outdoor daylight rig
    const hemi = new THREE.HemisphereLight(0xbbe0ff, 0x9b7e5c, 0.72);
    scene.add(hemi);this.hemisphere=hemi;

    const sun = new THREE.DirectionalLight(0xfff4dd, 1.55);
    sun.position.set(80, 120, 60);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    const d = 85;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 300;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight(0xc2dcff, 0.45);
    rim.position.set(-70, 55, -80);
    scene.add(rim);

    // Build bundled Merkato world, textures, minibus, and living market
    this.world = getMerkatoWorld();
    this.neighborhood=buildNeighborhood(this.world);scene.add(this.neighborhood.group,this.encounter.group);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.textures = createMerkatoTextures(maxAniso);
    this.worldAssets = buildMerkatoWorldScene(this.world, this.textures);
    scene.add(this.worldAssets.worldGroup);

    this.minibus = createEthiopianMinibus(this.textures);
    scene.add(this.minibus.root);

    this.headlamp.position.set(0,.84,-2.34);this.headlamp.target.position.set(0,.03,-20);
    this.minibus.root.add(this.headlamp,this.headlamp.target);
    this.market = createLivingMarket(this.world, this.textures);
    scene.add(this.market.group);

    this.audio = new MerkatoAudioEngine();
    this.physics = createInitialPhysics(this.world);
    this.mission = new MissionDirector(this.world);

    this.syncMinibusTransform();
    this.initTitleCamera();

    if (!this.isSoftwareGl) {
      renderer.compile(scene, this.camera);
    }

    this.bindEvents();
    this.emitSnapshot(true);
    this.installTestHook();
    this.tick();
  }

  /** Only when the page is opened with #test: lets automated tests step the simulation at a fixed 30 Hz. */
  private installTestHook(): void {
    if (typeof location === 'undefined' || location.hash !== '#test') return;
    (window as any).__merkatoTest = {
      advance: (seconds: number, render = true) => {
        for (let i = 0; i < Math.round(seconds * 30); i++) this.step(1 / 30);
        if (render) this.renderer.render(this.scene, this.camera);
        this.emitSnapshot(true);
      },
      // Puts the taxi 7 m behind the nearest pedestrian, aimed at them; the real physics then detects the impact.
      aimAtPedestrian: () => {
        const peds = this.market.pedestrians.filter(p => p.group.visible && p.knockedTimer <= 0 && p.hitCooldown <= 0);
        let best: any = null, bd = 1e9;
        for (const p of peds) { const d = Math.hypot(p.x - this.physics.x, p.z - this.physics.z); if (d < bd) { bd = d; best = p; } }
        if (!best) return false;
        const dx = best.x - this.physics.x, dz = best.z - this.physics.z, d = Math.hypot(dx, dz);
        this.physics.heading = Math.atan2(dx, -dz); this.physics.speed = 5;
        this.physics.x = best.x - (dx / d) * 6; this.physics.z = best.z - (dz / d) * 6;
        return true;
      },
      state: () => ({ phase: this.phase, stage: this.encounter.stage, serial: this.encounter.serial, immunity: this.encounter.immunity,
        fares: this.mission.faresBirr, fines: this.ledger.fines, bribes: this.ledger.bribes, net: this.ledger.net(this.mission.faresBirr),
        safety: this.mission.safetyScore, entries: this.ledger.entries, speed: this.physics.speed }),
      walker: () => { const q = this.encounter.driver.group.position; return { x: q.x, z: q.z, heading: this.encounter.heading, onFoot: this.encounter.walking }; },
      taxi: () => ({ x: this.physics.x, z: this.physics.z, heading: this.physics.heading, speed: this.physics.speed, onboard: this.mission.onboard.length, stop: this.mission.currentStopIndex }),
      mix: () => ({ radioGain: this.radio.gain, radioVolume: this.radio.volume, ...this.marketSound.mix, marketTime: this.marketTime }),
      teleportWalker: (x: number, z: number) => { this.encounter.driver.group.position.set(x, 0, z); },
      locations: () => this.neighborhood.locations,
      buildings: () => this.world.buildings.map(b => b.poly),
      placeTaxiAtStop: (i: number) => { const st = getMerkatoWorld().stops[i]; this.physics.x = st.roadX; this.physics.z = st.roadZ; this.physics.heading = st.heading; this.physics.speed = 0; this.encounter.reset(); this.syncMinibusTransform(); return st.id; },
      setWalkerHeading: (h: number) => { this.encounter.heading = h; },
      findShopSpot: () => { for (const r of this.world.route) for (const off of [4, 6, 8, -4, -6, -8]) { const x = r.x + Math.cos(r.heading) * off, z = r.z + Math.sin(r.heading) * off; if (this.worldAssets.nearShop(x, z) && this.encounter.clearPosition(x, z, this.world, this.obstacles())) return { x, z }; } return null; },
      doorMotion:()=>({ratio:this.encounter.doorRatio,angle:this.minibus.driverDoor.rotation.y,kind:this.encounter.anim?.kind??null}),
      vehicles:()=>[this.physics,...this.market.parkedBodies,...this.market.trafficVehicles.filter(v=>v.active)].map(v=>({x:v.x,z:v.z,heading:v.heading,halfWidth:('halfWidth' in v?v.halfWidth:null)??.93,halfLength:('halfLength' in v?v.halfLength:null)??2.36})),
      allPeds: () => this.market.pedestrians.filter(p => p.group.visible && p.knockedTimer <= 0).map(p => [p.x, p.z]),
      firstPed: () => { const q = this.market.pedestrians.find(p => p.group.visible && p.knockedTimer <= 0)!; return { x: q.x, z: q.z }; },
      train: () => { let hit: any = null; this.scene.traverse((o: any) => { if (!hit && Math.abs(o.position.y - 6.95) < 0.01 && o.visible && o.children.length > 3) hit = o; }); return hit ? { x: hit.position.x, z: hit.position.z } : null; },
      setFares: (n: number) => { this.mission.faresBirr = n; this.emitSnapshot(true); },
    };
  }

  public getWorldData(): MerkatoWorldData {
    return this.world;
  }

  private initTitleCamera(): void {
    // Stage live flyover around Anwar Mosque & Kenya St
    this.camPos.set(170, 48, 70);
    this.camTarget.set(45, 10, -25);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private syncMinibusTransform(): void {
    this.minibus.root.position.set(this.physics.x, 0, this.physics.z);
    this.minibus.root.rotation.y = -this.physics.heading;
    this.minibus.setDoorOpen(this.mission.doorOpenRatio);
    this.minibus.driverDoor.rotation.y=-1.16*this.encounter.doorRatio;
    this.minibus.setOnboardCount(this.mission.onboard.length);
  }

  public setOrigin(origin:Origin){this.origin=origin;}
  public startMission(replay=false): void {
    const shift=selectShift(getMerkatoWorld(),this.origin,this.lastShift,replay&&this.lastShift>=0?this.lastShift:undefined);
    this.world=shift.world;this.lastShift=shift.index;this.mission=new MissionDirector(this.world);
    this.encounter.reset();this.ledger.reset();this.reading=null;this.prevWalking=false;this.radio.activate(true);
    this.marketTime=0;this.hornUntil=0;this.nextFare=0;this.handleBlur();
    this.marketSound.reset();this.marketSound.activate(true);this.audio.setPaused(false);
    this.audio.start();
    this.physics = createInitialPhysics(this.world);
    this.mission.reset();
    this.phase = 'playing';
    this.cameraMode='chase';
    this.minibus.repair();
    this.startMinute=this.departureMinute??[16*60+10,7*60+15,17*60+45,12*60+10][shift.index%4];
    this.adjustSky();
    this.syncMinibusTransform();
    // Snap camera immediately to driver's seat on mission start
    this.snapCameraImmediate();
    this.transientNotice=null;this.onNotice?.(null);
    this.emitSnapshot(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';this.radio.activate(false);
      this.handleBlur();this.marketSound.activate(false);this.audio.setPaused(true);
      this.emitSnapshot(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';this.radio.activate(true);
      this.marketSound.activate(true);this.audio.setPaused(false);
      this.lastTimeMs = performance.now();
      this.emitSnapshot(true);
    }
  }

  public home(){
    this.handleBlur();this.phase='title';this.encounter.reset();this.radio.activate(false);this.marketSound.activate(false);this.audio.setPaused(true);
    this.transientNotice=null;this.onNotice?.(null);this.emitSnapshot(true);
  }
  public setControls(scheme:'both'|'wasd'|'arrows'){this.scheme=scheme;this.handleBlur();}
  public setRadio(index:number){if(Number.isInteger(index)&&index>=0&&index<stations.length)this.radio.select(index);}
  public setRadioVolume(v:number){this.radio.setVolume(v);this.emitSnapshot(true);}
  public cycleRadio(){
    if(this.encounter.walking&&this.encounter.bodyDistance(this.encounter.driver.group.position.x,this.encounter.driver.group.position.z,this.physics)>4){this.showNotice('Too far from the taxi to change the radio.',2.4);return;}
    this.setRadio((this.radio.index+1)%stations.length);
  }
  public toggleFoot(){
    if(!WALKING_ENABLED||this.phase!=='playing'||this.encounter.stage)return;
    const msg=this.encounter.toggleFoot(this.physics,this.world,this.obstacles());
    this.handleBlur();
    if(msg)this.showNotice(msg,3);
    this.emitSnapshot(true);
  }
  public setTouchRun(on:boolean){this.touchRun=on;}
  private obstacles():Obstacles{
    return {vehicles:[...this.market.parkedBodies,...this.market.trafficVehicles.filter(v=>v.active)],stall:this.worldAssets.blocksStall,walls:this.neighborhood.walls,circles:[...this.market.parkedColliders,...this.worldAssets.roadblockColliders]};
  }
  /** Cab audio follows the player: radio and passengers fade with distance, street voices get clearer. */
  private applyMix(){
    const walking=this.encounter.walking;
    const d=walking?this.encounter.bodyDistance(this.encounter.driver.group.position.x,this.encounter.driver.group.position.z,this.physics):0;
    this.radio.setGain(walking?Math.max(0,1-Math.max(0,d-1)/20):1);
    this.marketSound.setMix(walking?1.7:.55,walking?Math.max(0,1-Math.max(0,d-1.5)/9)*.9:1);
  }
  public respond(action:'next'|'pay'|'bribe'|'take'){
    if(this.phase!=='playing'||!this.encounter.stage)return;
    const before=this.encounter.stage,serial=this.encounter.serial;
    const event=this.encounter.decision(action);          // valid from one stage only, so repeats are ignored
    const entry={encounter:serial,location:this.encounter.location,shiftSec:Math.round(this.mission.elapsedSec)};
    if(action==='next'&&before==='statement'&&this.encounter.stage==='dispute')this.marketSound.speak('argue');
    if(event==='paid'){this.ledger.addFine(entry);this.marketSound.speak('thanks');this.showNotice('Fine paid: −2,000 ETB',3);}
    if(event==='bribed'){
      this.ledger.addBribe(entry);this.mission.safetyScore=Math.max(0,this.mission.safetyScore-BRIBE_SAFETY_PENALTY);
      this.marketSound.speak('thanks');this.showNotice('Bribe paid. '+BRIBE_CONSEQUENCE,3.4);
    }
    if(action==='take'&&before==='ticket'&&!this.encounter.stage)this.ledger.markCollected(serial);
    if(!this.encounter.stage)this.snapCameraImmediate();
    this.emitSnapshot(true);
  }
  private hint():string{
    const e=this.encounter;
    if(this.phase!=='playing'||e.stage)return '';
    if(!e.walking)return Math.abs(this.physics.speed)<.45&&!this.mission.doorOpen?'F · Get out of the taxi':'';
    if(e.anim)return '';
    const p=e.driver.group.position;
    if(e.atDriverDoor(this.physics))return 'F · Get back in the taxi';
    let near=7,label='';
    for(const l of this.neighborhood.locations){const d=Math.hypot(l.x-p.x,l.z-p.z);if(d<near){near=d;label='E · Read the '+(l.kind==='school'?'school sign':'poster');}}
    if(label)return label;
    const target=this.greetingTarget(p.x,p.z);
    if(target==='seller')return 'E · Greet the seller';
    if(target==='pedestrian')return 'E · Greet the passer-by';
    return 'E · Greet people · Shift to run';
  }
  private nearestStreet():string{
    let best=1e9,name='';
    for(const r of this.world.drivableRoads){const pts=r.pts;if(!r.name)continue;for(let k=0;k<pts.length-1;k++){
      const [ax,az]=pts[k],[bx,bz]=pts[k+1],dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;let t=l?((this.physics.x-ax)*dx+(this.physics.z-az)*dz)/l:0;t=Math.max(0,Math.min(1,t));
      const d=Math.hypot(this.physics.x-(ax+t*dx),this.physics.z-(az+t*dz));if(d<best){best=d;name=r.name;}}}
    name=name.split(' -')[0];
    if(name&&best<40)return name;
    const stop=this.world.stops.reduce((a,b)=>Math.hypot(a.roadX-this.physics.x,a.roadZ-this.physics.z)<Math.hypot(b.roadX-this.physics.x,b.roadZ-this.physics.z)?a:b);
    return 'Near '+stop.name;
  }
  private handlePedestrianImpacts(impacts:{ped:any;vx:number;vz:number;impactSpeed:number}[]){
    for(const imp of impacts){
      this.market.knockPedestrian(imp.ped,imp.vx,imp.vz,imp.impactSpeed);
      this.mission.recordPedestrianHit();
    }
    // One collision, one encounter: begin() refuses while a case is open or during the 6 s after one closes.
    if(ENCOUNTER_ENABLED&&this.encounter.begin(this.physics,this.nearestStreet())){
      this.handleBlur();
      this.market.triggerHornReaction(impacts[0].ped.x,impacts[0].ped.z);   // bystanders notice
    }
    this.audio.playPedestrianHit();
    this.mission.pushCustomSubtitle('ኧረ ተጠንቀቅ!','Ere tetenkek!','Hey, watch where you are driving!','Pedestrian',this.mission.elapsedSec);
    this.hitstopTimer=0.045;
    this.shakeStrength=Math.max(this.shakeStrength,0.28);
    this.showNotice('Watch out for pedestrians! (-15% Safety)',2.4);
  }
  public setGraphics(level:'low'|'balanced'|'high'){
    this.renderer.setPixelRatio(level==='low'?.72:level==='high'?Math.min(devicePixelRatio*1.25,2):Math.min(devicePixelRatio,1.35));
    this.renderer.shadowMap.enabled=level!=='low'&&(!this.isSoftwareGl||level==='high');
    this.sunLight.castShadow=this.renderer.shadowMap.enabled;
    const size=level==='high'?2048:1024;
    if(this.sunLight.shadow.mapSize.x!==size){
      this.sunLight.shadow.mapSize.set(size,size);this.sunLight.shadow.map?.dispose();this.sunLight.shadow.map=null;
    }
    this.handleResize();
  }
  private greetingTarget(x:number,z:number){
    let distance=this.worldAssets.sellerDistance(x,z);
    let target=distance<=3?'seller':'';
    distance=Math.min(distance,3);
    for(const person of this.market.pedestrians){
      if(!person.group.visible||person.knockedTimer>0)continue;
      const d=Math.hypot(person.x-x,person.z-z);
      if(d<distance){target='pedestrian';distance=d;}
    }
    return target;
  }
  public talk(){
    if(this.phase!=='playing'||!this.encounter.walking||this.encounter.anim||this.encounter.stage)return;
    const p=this.encounter.driver.group.position;
    let place:(typeof this.neighborhood.locations)[number]|undefined,pd=7;
    for(const l of this.neighborhood.locations){const d=Math.hypot(l.x-p.x,l.z-p.z);if(d<pd){pd=d;place=l;}}
    const target=place?'':this.greetingTarget(p.x,p.z);
    if(!place)this.encounter.greet();
    const answered=target==='pedestrian'&&this.market.greetNear(p.x,p.z),shop=target==='seller';
    if(place){this.reading={am:place.am,en:place.text,until:this.elapsed+7};}
    if(shop){this.hornUntil=this.marketTime+3;this.marketSound.speak('reply','street');}
    this.showNotice(place?(place.kind==='school'?'You read the school sign.':'You read the poster.'):shop?'The seller answers your greeting.':answered?'A passer-by nods back.':'You greet the people nearby.',2.8);
    this.emitSnapshot(true);
  }
  public toggleCamera(): void {
    if(this.encounter.walking||this.encounter.stage)return;
    this.cameraMode = this.cameraMode === 'driver' ? 'chase' : 'driver';
    this.snapCameraImmediate();
    this.emitSnapshot(true);
  }

  public toggleDoor(): void {
    if(this.encounter.walking||this.encounter.stage)return;
    if (this.phase !== 'playing') return;
    this.audio.start();
    const stop = this.mission.getCurrentStop();
    const dist = Math.hypot(this.physics.x - stop.curbX, this.physics.z - stop.curbZ);
    const inBay = dist <= 7.2;
    const isStopped = Math.abs(this.physics.speed) < 0.85;

    const res = this.mission.tryToggleDoor(inBay, isStopped, (opening) => {
      this.audio.playDoorSlide(opening);
      this.marketSound.speak(opening?(stop.isFinish?'stop':'board'):'depart');
      if(!opening)this.nextFare=this.marketTime+6;
    });
    if (!res.ok && res.reason) {
      this.showNotice(res.reason, 2.4);
    } else if (res.advancedStop) {
      const next = this.mission.getCurrentStop();
      this.showNotice(`Next stop: ${next.name} (${next.nameAm})`, 3.2);
    }
    this.emitSnapshot(true);
  }

  public triggerHorn(): void {
    if(this.encounter.walking||this.encounter.stage)return;
    this.hornUntil=this.marketTime+2;
    this.audio.playHorn();
    this.market.triggerHornReaction(this.physics.x, this.physics.z);
  }

  public recoverTaxi(): void {
    if(this.encounter.walking||this.encounter.stage)return;
    if (this.phase !== 'playing') return;
    if (this.mission.doorOpen) {
      this.mission.doorOpen = false;
      this.mission.doorOpenRatio = 0;
    }
    recoverToNearestRoute(this.physics, this.world);
    this.syncMinibusTransform();
    this.snapCameraImmediate();
    this.showNotice('Recovered to nearest clear point on route.', 2.4);
    this.emitSnapshot(true);
  }

  public setTrafficDensity(density: TrafficDensity): void {
    this.trafficDensity = density;
    this.market.setDensity(density);
  }

  public setMuted(m: boolean): void {
    this.audio.setMuted(m);this.marketSound.setMute(m);this.radio.mute(m);
  }

  public setTouchInput(partial: Partial<DrivingInput>): void {
    Object.assign(this.touchInput, partial);
  }

  private showNotice(text: string, durationSec: number): void {
    this.transientNotice = { text, until: this.elapsed + durationSec };
    this.onNotice?.(text);
  }

  private adjustSky(){
    const at=this.encounter.walking?this.encounter.driver.group.position:this.physics;
    const dark=this.sky.update(shiftMinutes(this.startMinute,this.marketTime),at.x,at.z,this.sunLight,this.hemisphere,this.scene.fog as THREE.Fog,this.skyline);
    this.headlamp.intensity=dark*105;this.worldAssets.setNight(dark);
  }
  private snapCameraImmediate(): void {
    this.orbit=0;this.orbitIdle=0;
    const fwdX = Math.sin(this.physics.heading);
    const fwdZ = -Math.cos(this.physics.heading);
    const rightX = Math.cos(this.physics.heading);
    const rightZ = Math.sin(this.physics.heading);

    if (this.cameraMode === 'driver') {
      // High enough inside cab (y = 1.62m) to clearly judge both front corners in tight streets
      this.camPos.set(
        this.physics.x - rightX * 0.42 + fwdX * 1.15,
        1.49,
        this.physics.z - rightZ * 0.42 + fwdZ * 1.15
      );
      this.camTarget.set(
        this.physics.x - rightX * 0.2 + fwdX * 18,
        0.32,
        this.physics.z - rightZ * 0.2 + fwdZ * 18
      );
    } else {
      this.camPos.set(
        this.physics.x - fwdX * 7.6,
        3.55,
        this.physics.z - fwdZ * 7.6
      );
      this.camTarget.set(
        this.physics.x + fwdX * 5.0,
        1.45,
        this.physics.z + fwdZ * 5.0
      );
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    const el=this.renderer.domElement;el.style.touchAction='none';
    el.addEventListener('pointerdown',this.handlePointerDown);window.addEventListener('pointermove',this.handlePointerMove);window.addEventListener('pointerup',this.handlePointerUp);
  }
  // Drag the view to turn while on foot (mouse or finger).
  private handlePointerDown=(e:PointerEvent)=>{if(this.phase==='playing'&&!this.encounter.stage&&(this.encounter.walking||this.cameraMode==='chase'))this.dragX=e.clientX;};
  private handlePointerMove=(e:PointerEvent)=>{
    if(this.dragX===null)return;
    const delta=(e.clientX-this.dragX)*.006;this.dragX=e.clientX;
    if(this.encounter.walking)this.yawAccum+=delta;
    else if(this.cameraMode==='chase'){this.orbit-=delta;this.orbitIdle=1.35;}
  };
  private handlePointerUp=()=>{this.dragX=null;};

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.phase === 'title') {
      if (document.querySelector('[role="dialog"]') || (e.target instanceof HTMLElement && e.target.closest('button,select,a,input'))) return;
      if (code === 'Enter' || code === 'Space') { e.preventDefault(); this.startMission(); }
      return;
    }
    if (document.querySelector('[aria-label="Credits"]'))return;
    if (this.phase==='playing' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code)) e.preventDefault();
    if (code === 'Escape') {
      this.togglePause();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.encounter.stage) {          // police scene owns the keyboard
      if (!e.repeat) {
        const st = this.encounter.stage;
        if (code === 'Digit1') this.respond('pay');
        else if (code === 'Digit2') this.respond('bribe');
        else if (code === 'Enter' || code === 'Space') this.respond(st === 'ticket' || st === 'bribed' ? 'take' : 'next');
      }
      return;
    }

    if (!this.keysHeld.has(code)) {
      // Edge-triggered actions
      if (code === 'KeyF') this.toggleFoot();
      else if (code === 'KeyE'&&this.encounter.walking)this.talk();
      else if (code === 'KeyE') this.toggleDoor();
      else if (code === 'KeyH') this.triggerHorn();
      else if (code === 'KeyC') this.toggleCamera();
      else if (code === 'KeyT') this.cycleRadio();
      else if (code === 'KeyR') this.recoverTaxi();
    }
    this.keysHeld.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = (): void => {
    this.dragX=null;this.yawAccum=0;this.keysHeld.clear();
    this.touchInput = { throttle: false, brake: false, left: false, right: false };this.touchRun=false;
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private getDrivingInput(): DrivingInput {
    return {
      throttle: (this.scheme!=='arrows' && this.keysHeld.has('KeyW')) || (this.scheme!=='wasd' && this.keysHeld.has('ArrowUp')) || this.touchInput.throttle,
      brake: (this.scheme!=='arrows' && this.keysHeld.has('KeyS')) || (this.scheme!=='wasd' && this.keysHeld.has('ArrowDown')) || this.touchInput.brake,
      left: (this.scheme!=='arrows' && this.keysHeld.has('KeyA')) || (this.scheme!=='wasd' && this.keysHeld.has('ArrowLeft')) || this.touchInput.left,
      right: (this.scheme!=='arrows' && this.keysHeld.has('KeyD')) || (this.scheme!=='wasd' && this.keysHeld.has('ArrowRight')) || this.touchInput.right,
    };
  }

  private step(dt: number): void {
    this.elapsed += dt;

    if (this.transientNotice && this.elapsed > this.transientNotice.until) {
      this.transientNotice = null;
      this.onNotice?.(null);
    }

    if (this.phase === 'playing') {
      if(this.encounter.walking||this.encounter.stage){
        const previous=this.encounter.stage;
        const run=this.keysHeld.has('ShiftLeft')||this.keysHeld.has('ShiftRight')||this.touchRun,yaw=this.yawAccum;this.yawAccum=0;
        if(this.encounter.walking)this.mission.elapsedSec+=dt;
        const walker=this.encounter.driver.group.position,oldX=walker.x,oldZ=walker.z;
        const oldDoor=this.encounter.doorRatio;
        this.encounter.update(dt,this.getDrivingInput(),run,this.physics,this.world,this.camera,this.obstacles(),yaw);
        if(oldDoor===0&&this.encounter.doorRatio>0)this.audio.playDoorLatch(false);
        if(oldDoor>0&&this.encounter.doorRatio===0)this.audio.playDoorLatch(true);
        if(this.encounter.walking&&!this.encounter.anim)this.audio.footstep(Math.min(.4,Math.hypot(walker.x-oldX,walker.z-oldZ)),run);
        this.minibus.driverDoor.rotation.y=-1.16*this.encounter.doorRatio;
        if(previous==='approach'&&this.encounter.stage==='statement')this.marketSound.speak('fine');
        if(this.prevWalking&&!this.encounter.walking){this.snapCameraImmediate();this.showNotice('Back in the driver’s seat.',2.4);}
        this.prevWalking=this.encounter.walking;
        this.marketTime+=dt;this.adjustSky();
        const at=this.encounter.walking?this.encounter.driver.group.position:this.physics;
        // the market, traffic and train keep running around whoever the player is
        this.rail.update(dt);this.market.update(dt,at.x,at.z,0,this.marketTime,this.physics);
        this.worldAssets.updateShops(this.marketTime,at.x,at.z,this.hornUntil>this.marketTime);
        this.audio.updateEngine(0,0,false);this.applyMix();
        this.marketSound.update(this.marketTime,this.encounter.walking&&this.worldAssets.nearShop(at.x,at.z),this.mission.onboard.length);
        if(this.elapsed-this.lastSnapshotEmit>.1){this.emitSnapshot(false);this.lastSnapshotEmit=this.elapsed;}
      }else if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        const input = this.getDrivingInput();
        this.encounter.immunity=Math.max(0,this.encounter.immunity-dt);this.applyMix();
        const stepRes = stepMinibusPhysics(
          this.physics,
          input,
          dt,
          this.world,
          this.market.trafficVehicles,
          this.market.parkedColliders,
          this.mission.doorOpen || this.mission.doorOpenRatio > 0.15,
          this.worldAssets.roadblockColliders,
          this.market.pedestrians,this.mission.onboard.length,this.market.parkedBodies
        );
        const col = stepRes.collision;
        if (col) {
          if(col.severity>.24){
            const h=this.physics.heading,side=col.nx===undefined?0:-(col.nx*Math.cos(h)+col.nz!*Math.sin(h));
            const forward=col.nx===undefined?(this.physics.speed>=0?1:-1):-(col.nx*Math.sin(h)-col.nz!*Math.cos(h));
            this.minibus.dent(side,forward,col.severity);
          }
          this.audio.playBump(col.severity);
          this.mission.recordCollision(col.severity);
          this.hitstopTimer = 0.04;
          this.shakeStrength = Math.min(0.42, 0.12 + col.severity * 0.3);
          this.showNotice(
            col.kind === 'roadblock'
              ? 'District boundary roadblock — stay inside Merkato!'
              : col.kind === 'traffic'
                ? 'Careful! Bumped market traffic.'
                : 'Watch the tight Merkato curb!',
            2.2
          );
        }

        if (stepRes.pedImpacts.length > 0) this.handlePedestrianImpacts(stepRes.pedImpacts);

        let missionCompletedNow = false;
        const mState = this.mission.update(
          dt,
          this.physics.x,
          this.physics.z,
          this.physics.heading,
          this.physics.speed,
          this.physics.routeS,
          (earnedBirr, isFinish) => {
            this.audio.playStopBell(earnedBirr > 0);
            if (isFinish) {
              this.phase = 'completed';this.radio.activate(false);this.marketSound.activate(false);this.audio.setPaused(true);
              missionCompletedNow = true;
              this.dragX=null;this.yawAccum=0;this.keysHeld.clear();
            } else {
              const earnedText = earnedBirr > 0 ? ` (+${earnedBirr} ETB fares)` : '';
              this.showNotice(`Boarding complete${earnedText} — Press E to close door!`, 3.5);
            }
          }
        );

        this.marketTime+=dt;this.adjustSky();this.rail.update(dt);

        this.market.update(dt,this.physics.x,this.physics.z,this.physics.speed,this.marketTime,this.physics);
        this.worldAssets.updateShops(this.marketTime,this.physics.x,this.physics.z,this.hornUntil>this.marketTime);
        this.marketSound.update(this.marketTime,Math.abs(this.physics.speed)<.45&&this.worldAssets.nearShop(this.physics.x,this.physics.z),this.mission.onboard.length);
        if(this.nextFare>0 && this.marketTime>=this.nextFare){
          if(this.mission.onboard.length)this.marketSound.speak('fare');
          this.nextFare=0;
        }
        this.syncMinibusTransform();
        this.minibus.updateMotion(
          this.physics.wheelSpinAccum,
          this.physics.steerAngle,
          this.physics.pitch,
          this.physics.roll,
          this.physics.isBraking || this.mission.doorOpen,
          this.physics.speed
        );
        this.audio.updateEngine(this.physics.speed * 3.6, input.throttle ? 1 : 0, true);

        // Pulse GTA roadblock amber beacons
        const beaconOn = Math.sin(this.elapsed * 6.5) > 0;
        for (const bMesh of this.worldAssets.roadblockBeacons) {
          bMesh.visible = beaconOn;
        }

        // Update stop bay highlights & waiting passenger clusters
        const activeStop = this.mission.getCurrentStop();
        for (const [id, vis] of this.worldAssets.stopVisuals) {
          const isCurrent = id === activeStop.id;
          vis.bayMat.opacity = isCurrent ? .72 : .34;
          vis.beaconMesh.visible = isCurrent;

        }
        for (const [id, cluster] of this.market.stopClusters) {
          const waitingCount = this.mission.waitingByStop.get(id)?.length ?? 0;
          cluster.setVisibleCount(waitingCount);
          if (id === activeStop.id && this.mission.doorOpen && mState.inStopBay) {
            const door=this.minibus.root.localToWorld(new THREE.Vector3(.88,0,-.04));
            cluster.setBoardingProgress(Math.min(1,this.mission.boardingTimer/1.85),door);
          } else {
            cluster.setBoardingProgress(0);
          }
        }

        // Update Camera with smooth exponential damping
        this.updateActiveCamera(dt);

        if (this.elapsed - this.lastSnapshotEmit > 0.08 || missionCompletedNow) {
          this.emitSnapshot(false);
          this.lastSnapshotEmit = this.elapsed;
        }
      }
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = Math.max(0.001, (nowMs - this.lastTimeMs) / 1000);
    this.lastTimeMs = nowMs;
    const dt = Math.min(rawDt, 0.05);

    this.step(dt);
    if (this.phase === 'title') {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    this.minibus.seatedDriver.visible=this.cameraMode==='chase'&&!this.encounter.walking&&!this.encounter.stage;
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateActiveCamera(dt: number): void {
    const fwdX = Math.sin(this.physics.heading);
    const fwdZ = -Math.cos(this.physics.heading);
    const rightX = Math.cos(this.physics.heading);
    const rightZ = Math.sin(this.physics.heading);

    if (this.shakeStrength > 0) {
      this.shakeStrength = Math.max(0, this.shakeStrength - dt * 1.4);
    }
    const sx = (Math.random() - 0.5) * this.shakeStrength;
    const sy = (Math.random() - 0.5) * this.shakeStrength * 0.7;

    if (this.cameraMode === 'driver') {
      // Locked tightly to driver eye height (1.62m) looking over cab corners
      this._vecA.set(
        this.physics.x - rightX * 0.42 + fwdX * 1.15 + sx * 0.3,
        1.49 + sy * 0.3,
        this.physics.z - rightZ * 0.42 + fwdZ * 1.15
      );
      this._vecB.set(
        this.physics.x - rightX * 0.15 + fwdX * 20,
        0.32,
        this.physics.z - rightZ * 0.15 + fwdZ * 20
      );
      this.camPos.copy(this._vecA);
      this.camTarget.copy(this._vecB);
    } else {
      this.orbitIdle=Math.max(0,this.orbitIdle-dt);
      if(this.orbitIdle===0&&this.dragX===null&&Math.abs(this.physics.speed)>1){
        this.orbit=Math.atan2(Math.sin(this.orbit),Math.cos(this.orbit))*Math.exp(-2.6*dt);
      }
      const h=this.physics.heading+this.orbit+(this.keysHeld.has('KeyV')?Math.PI:0);
      const speed=Math.min(1,Math.abs(this.physics.speed)/12.8),range=6.35+speed*1.8;
      this._vecA.set(this.physics.x-Math.sin(h)*range+sx,2.95+.52*speed+sy,this.physics.z+Math.cos(h)*range);
      this._vecB.set(this.physics.x+fwdX*2.4,1.03,this.physics.z+fwdZ*2.4);
      const posAlpha = 1 - Math.exp(-8.5 * dt);
      const tgtAlpha = 1 - Math.exp(-12.0 * dt);
      this.camPos.lerp(this._vecA, posAlpha);
      this.camTarget.lerp(this._vecB, tgtAlpha);
    }

    if(this.cameraMode==='chase'){
      const dx=this.camPos.x-this.physics.x,dz=this.camPos.z-this.physics.z,d=Math.hypot(dx,dz);
      const close=this.world.buildings.filter(b=>Math.hypot(b.cx-this.physics.x,b.cz-this.physics.z)<b.radius+d+1);
      for(let t=.6;t<=d;t+=.35){
        const q=t/d,x=this.physics.x+dx*q,z=this.physics.z+dz*q;
        if(close.some(b=>resolveCircleVsFootprint(x,z,.26,b).hit)){
          const k=Math.max(.1,(t-.45)/d);
          this.camPos.set(this.physics.x+dx*k,1.85+(this.camPos.y-1.85)*k,this.physics.z+dz*k);break;
        }
      }
    }
    const fov=this.cameraMode==='chase'?60+Math.min(1,Math.abs(this.physics.speed)/12.8)*6:62;
    if(Math.abs(this.camera.fov-fov)>.05){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private emitSnapshot(force: boolean): void {
    void force;
    const stop = this.mission.getCurrentStop();
    const distToBay = Math.hypot(this.physics.x - stop.curbX, this.physics.z - stop.curbZ);
    const inStopBay = distToBay <= 7.2;
    const isStoppedForBay = Math.abs(this.physics.speed) < 0.85;
    const boardingProgress = Math.min(1, this.mission.boardingTimer / 1.85);

    let doorStage: MissionSnapshot['doorStage'] = 'approach';
    if (this.mission.doorOpen) {
      doorStage = this.mission.stopServed ? 'ready_to_close' : 'boarding';
    } else if (inStopBay && !this.mission.stopServed) {
      doorStage = isStoppedForBay ? 'ready_to_open' : 'approach';
    } else if (this.mission.stopServed) {
      doorStage = 'departing';
    }

    this.onSnapshot({
      phase: this.phase,world:this.world,shiftIndex:this.lastShift,radioVolume:this.radio.volume,onFoot:this.encounter.walking,hint:this.hint(),reading:this.reading&&this.elapsed<this.reading.until?{am:this.reading.am,en:this.reading.en}:null,wallet:this.ledger.net(this.mission.faresBirr),fines:this.ledger.fines,bribes:this.ledger.bribes,ledger:this.ledger.entries.slice(),caseLines:this.encounter.lines,caseLocation:this.encounter.location,canTake:this.encounter.canTake,
      radioIndex:this.radio.index,radioStatus:this.radio.status,caseStage:this.encounter.stage,citation:this.encounter.serial,
      currentStopIndex: this.mission.currentStopIndex,
      currentStop: stop,
      nextStopDistM: Math.round(distToBay),
      inStopBay,
      isStoppedForBay,
      doorOpen: this.mission.doorOpen,
      doorBusy: this.mission.doorOpen && !this.mission.stopServed,
      boardingProgress,
      doorStage,
      onboard: [...this.mission.onboard],
      maxSeats: MAX_SEATS,
      waitingAtCurrentStop: this.mission.waitingByStop.get(stop.id)?.length ?? 0,
      passengersDelivered: this.mission.passengersDelivered,
      faresBirr: this.mission.faresBirr,
      safetyScore: Math.round(this.mission.safetyScore),
      smoothBrakingScore: Math.round(this.mission.smoothBrakingScore),
      stopAccuracyScore: this.mission.getStopAccuracyAverage(),
      totalScore: this.mission.getTotalScore(),
      speedKmh: Math.round(Math.abs(this.physics.speed * 3.6)),
      isReversing: this.physics.speed < -0.25,
      cameraMode: this.cameraMode,
      nextTurnCue: this.mission.getNextTurnCue(this.physics.routeS),
      offRouteWarning: this.physics.offRouteDist > 18,
      subtitle: this.mission.subtitle,
      clockMinute:Math.floor(shiftMinutes(this.startMinute,this.marketTime)),
      elapsedSec: Math.round(this.mission.elapsedSec),
      routeProgressPct: Math.min(100, Math.round((this.physics.routeS / this.world.totalRouteLength) * 100)),
      playerX:this.encounter.walking?this.encounter.driver.group.position.x:this.physics.x,
      playerZ:this.encounter.walking?this.encounter.driver.group.position.z:this.physics.z,
      playerHeading:this.encounter.walking?this.encounter.heading:this.physics.heading,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown',this.handlePointerDown);window.removeEventListener('pointermove',this.handlePointerMove);window.removeEventListener('pointerup',this.handlePointerUp);
    this.radio.stop();this.marketSound.dispose();this.audio.dispose();
    this.sky.dispose();this.worldAssets.dispose();
    this.textures.dispose();
    this.market.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

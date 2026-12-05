import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  CornerUpLeft,
  CornerUpRight,
  DoorOpen,
  Info,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Radio,
  Receipt,
  Smartphone,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Minimap } from './components/Minimap';
import { TouchControls } from './components/TouchControls';
import { getMerkatoWorld } from './data/merkatoRoutes';
import { MerkatoEngine } from './game/MerkatoEngine';
import type { MissionSnapshot } from './game/mission';
import type { TrafficDensity } from './game/models/livingMarket';
import { stations } from './game/liveRadio';
import type { Origin } from './data/shifts';
import { FINE_ETB, BRIBE_ETB, BRIBE_SAFETY_PENALTY, formatEtb } from './game/shiftLedger';
import type { MissionSnapshot as Snap } from './game/mission';

const SHIFT_CHOICES: { id: Origin; label: string; am: string }[] = [
  { id: 'random', label: 'Random Shift', am: 'የዘፈቀደ ሽፍት' },
  { id: 'autobis_start', label: 'Autobis Tera', am: 'አውቶቢስ ተራ' },
  { id: 'ketema', label: 'Addis Ketema', am: 'አዲስ ከተማ' },
  { id: 'gojam_berenda', label: 'Gojam Berenda', am: 'ጎጃም በረንዳ' },
];

function ShiftRecord({ snap, onClose }: { snap: Snap; onClose: () => void }) {
  return (
    <div className="record-screen" role="dialog" aria-label="Shift record">
      <section className="record-card">
        <header><h2>Shift record <span lang="am">የሽፍት መዝገብ</span></h2><button onClick={onClose} aria-label="Close shift record">Close</button></header>
        <dl className="record-sums">
          <div><dt>Passenger fares (gross)</dt><dd data-testid="rec-gross">{formatEtb(snap.faresBirr)}</dd></div>
          <div><dt>Fines</dt><dd data-testid="rec-fines">{snap.fines ? '−' : ''}{formatEtb(snap.fines)}</dd></div>
          <div><dt>Bribe payments</dt><dd data-testid="rec-bribes">{snap.bribes ? '−' : ''}{formatEtb(snap.bribes)}</dd></div>
          <div className="net"><dt>Net wallet</dt><dd data-testid="rec-net" className={snap.wallet < 0 ? 'neg' : ''}>{formatEtb(snap.wallet)}</dd></div>
        </dl>
        {snap.ledger.length === 0 ? <p className="record-empty">No fines or payments this shift.</p> :
          <table><thead><tr><th>Reference</th><th>Type</th><th>Amount</th><th>Location</th><th>Time</th></tr></thead>
            <tbody>{snap.ledger.map(e => <tr key={e.kind + e.encounter}>
              <td>{e.reference}{e.kind === 'fine' && !e.collected ? ' (not yet taken)' : ''}</td><td>{e.kind === 'fine' ? 'Fine' : 'Bribe'}</td>
              <td>{formatEtb(e.amount)}</td><td>{e.location}</td><td>{Math.floor(e.shiftSec / 60)}:{String(e.shiftSec % 60).padStart(2, '0')}</td></tr>)}</tbody></table>}
        <p className="record-note">Fictional in-game fines and payments. Figures are separate: fares are never reduced, fines and bribes come out of the wallet.</p>
      </section>
    </div>
  );
}

function EncounterPanel({ snap, engine }: { snap: Snap; engine: MerkatoEngine | null }) {
  const stage = snap.caseStage!;
  const after = (n: number) => formatEtb(snap.wallet - n);
  return (
    <div className="encounter-panel" role="dialog" aria-label="Traffic stop" data-stage={stage}>
      <div className="enc-meta"><b>Traffic stop</b><span>{snap.caseLocation}</span></div>
      {snap.caseLines.map((l, i) => (
        <div key={i} className={'enc-line ' + l.who}>
          <div className="enc-who">{l.speaker}</div>
          <div className="enc-am" lang="am">{l.am}</div>
          <div className="enc-tr">{l.translit}</div>
          <div className="enc-en">“{l.en}”</div>
        </div>))}
      {stage === 'approach' && <p className="enc-wait">A traffic officer is walking to your window…</p>}
      {(stage === 'statement' || stage === 'dispute') && <button className="enc-btn" onClick={() => engine?.respond('next')}>Continue <kbd>Enter</kbd></button>}
      {stage === 'decision' && (
        <div className="enc-choices">
          <button className="enc-btn pay" onClick={() => engine?.respond('pay')}>
            <b>1 · Pay the fine · {formatEtb(FINE_ETB)}</b><span>Official citation. Wallet {formatEtb(snap.wallet)} → {after(FINE_ETB)}</span></button>
          <button className="enc-btn bribe" onClick={() => engine?.respond('bribe')}>
            <b>2 · Offer a bribe · {formatEtb(BRIBE_ETB)}</b><span>No citation, but Safe Score −{BRIBE_SAFETY_PENALTY}. Wallet {formatEtb(snap.wallet)} → {after(BRIBE_ETB)}</span></button>
        </div>)}
      {stage === 'ticket' && <button className="enc-btn" disabled={!snap.canTake} onClick={() => engine?.respond('take')}>
        {snap.canTake ? <>Take citation {String(snap.citation).padStart(4, '0')} <kbd>Enter</kbd></> : 'The officer writes the citation…'}</button>}
      {stage === 'bribed' && <button className="enc-btn" onClick={() => engine?.respond('take')}>Drive on <kbd>Enter</kbd></button>}
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MerkatoEngine | null>(null);
  const [world] = useState(() => getMerkatoWorld());
  const [snap, setSnap] = useState<MissionSnapshot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [density, setDensity] = useState<TrafficDensity>('busy');
  const [menuPanel,setMenuPanel] = useState<'settings'|'controls'|null>(null);
  const [graphics,setGraphics]=useState<'low'|'balanced'|'high'>('balanced');
  const [scheme,setScheme]=useState<'both'|'arrows'|'wasd'>('both');
  const [departure,setDeparture]=useState('auto');
  const [origin,setOrigin]=useState<Origin>('random');
  const [showInfo, setShowInfo] = useState(false);
  const [showRecord, setShowRecord] = useState(false);
  const [touchVisible, setTouchVisible] = useState(() =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new MerkatoEngine(
      el,
      (nextSnap) => setSnap(nextSnap),
      (msg) => setNotice(msg)
    );
    engineRef.current = engine;
    engine.setTrafficDensity(density);engine.setGraphics(graphics);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleDensity = (next: TrafficDensity) => {
    setDensity(next);
    engineRef.current?.setTrafficDensity(next);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const phase = snap?.phase ?? 'title';
  const grade =
    !snap ? 'A' : snap.totalScore >= 900 ? 'S' : snap.totalScore >= 800 ? 'A' : snap.totalScore >= 680 ? 'B' : 'C';

  const controlsPanel=<div className="shift-fields">
    <label>Steering and pedals<select aria-label="Steering and pedals" value={scheme} onChange={e=>{const value=e.target.value as typeof scheme;setScheme(value);engineRef.current?.setControls(value)}}>
      <option value="both">WASD and arrow keys</option><option value="wasd">WASD</option><option value="arrows">Arrow keys</option></select></label>
    <label>Touch buttons<input type="checkbox" checked={touchVisible} onChange={e=>setTouchVisible(e.target.checked)}/></label>
    <p>Driving: E doors · H horn · C camera · drag to orbit in chase view · hold V to look behind · T radio (stations, then off) · R recover · F get out · Esc pause</p><p>On foot: W/S walk · A/D or drag to turn · Shift run · E greet or read · F get back in at the door</p>
  </div>;
  const settingsPanel=<div className="shift-fields">
    <label>Graphics<select aria-label="Graphics" value={graphics} onChange={e=>{const v=e.target.value as typeof graphics;setGraphics(v);engineRef.current?.setGraphics(v)}}>
       <option value="low">Performance</option><option value="balanced">Balanced</option><option value="high">High detail</option></select></label>
    <label>Traffic<select aria-label="Traffic" value={density} onChange={e=>handleDensity(e.target.value as TrafficDensity)}><option value="low">Light</option><option value="normal">Normal</option><option value="busy">Busy</option></select></label>
    <label>Cab radio<select aria-label="Cab radio" value={snap?.radioIndex??0} onChange={e=>engineRef.current?.setRadio(Number(e.target.value))}>
      {stations.map((st,i)=><option key={st.name} value={i}>{st.name}</option>)}</select></label>
    <label>Radio volume<input type="range" aria-label="Radio volume" min={0} max={100} value={Math.round((snap?.radioVolume??0.5)*100)} onChange={e=>engineRef.current?.setRadioVolume(Number(e.target.value)/100)}/></label>
    {snap&&snap.radioIndex>0&&<p>{stations[snap.radioIndex].name}: {snap.radioStatus.toLowerCase()}. Live radio needs an internet connection; the game plays without it.</p>}
    <label>Game sound<input type="checkbox" checked={!muted} onChange={toggleMute}/></label>
  </div>;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-stone-950 font-sans">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* TITLE SCREEN OVERLAY */}
      {phase === 'title' && (
        <main className="departure-menu">
          <div className="station-line"><span>Addis Ababa</span><span>አዲስ አበባ</span></div>
          <section className="departure-card">
            <div className="amharic-title" lang="am">መርካቶ ሚኒባስ</div>
            <h1>Merkato<br/><i>Minibus</i></h1>
            <div className="shift-picker" role="radiogroup" aria-label="Choose your shift">
              {SHIFT_CHOICES.map(c=><button key={c.id} role="radio" aria-checked={origin===c.id} className={origin===c.id?'on':''} onClick={()=>{setOrigin(c.id);engineRef.current?.setOrigin(c.id)}}>
                <b>{c.label}</b><span lang="am">{c.am}</span></button>)}
            </div>
            <label className="departure-time">Departure time<select aria-label="Departure time" value={departure} onChange={e=>{setDeparture(e.target.value);if(engineRef.current)engineRef.current.departureMinute=e.target.value==='auto'?null:Number(e.target.value)}}>
              <option value="auto">Shift schedule</option><option value="435">07:15 · Morning</option><option value="970">16:10 · Afternoon</option><option value="1095">18:15 · Dusk</option><option value="1215">20:15 · Night</option>
            </select></label>
            <p className="departure-route">{origin==='random'?'A different run each shift':'Start at '+SHIFT_CHOICES.find(c=>c.id===origin)!.label} <span>↗</span> Merkato</p>
            <button className="depart-button" disabled={!snap} onClick={()=>engineRef.current?.startMission()}>
              {snap ? 'Start shift' : 'Loading streets…'} <Play size={18} fill="currentColor"/>
            </button>
            <nav aria-label="Game menu">
              <button aria-expanded={menuPanel==='controls'} onClick={()=>setMenuPanel(menuPanel==='controls'?null:'controls')}>Controls</button>
              <button aria-expanded={menuPanel==='settings'} onClick={()=>setMenuPanel(menuPanel==='settings'?null:'settings')}>Settings</button>
              <button onClick={()=>setShowInfo(true)}>About &amp; credits</button>
            </nav>
            {menuPanel==='controls' && controlsPanel}
            {menuPanel==='settings' && settingsPanel}
          </section>
          <footer>Merkato streets · Photograph by Abpics234 <span>© OpenStreetMap contributors</span></footer>
        </main>
      )}

      {/* DRIVING HUD OVERLAY (>= 85% unobstructed center playfield, zero backdrop-filter) */}
      {(phase === 'playing' || phase === 'paused') && snap && (
        <div className={'shift-hud pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4'+(touchVisible?' touch-hud':'')}>
          {/* TOP BAR */}
          <div className="flex items-start justify-between gap-3">
            {/* Top-Left: Next Stop + Next Turn Cue */}
            <div className="flex flex-col gap-2 max-w-[290px] sm:max-w-[330px]">
              <div className="bg-stone-950/92 border border-stone-700/90 rounded-md px-3 py-2 shadow-lg">
                <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-sky-400 font-semibold">
                  <span>Next stop · {snap.currentStopIndex + 1}/{snap.world.stops.length}</span>
                  <span className="tabular-nums text-stone-300">{snap.routeProgressPct}%</span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-sm font-bold text-white truncate">{snap.currentStop.name}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-stone-300 mt-0.5">
                  <span className="truncate text-amber-300/90">{snap.currentStop.nameAm}</span>
                  <span className="tabular-nums font-bold text-emerald-300 ml-2 shrink-0">
                    {snap.nextStopDistM} m
                  </span>
                </div>
              </div>

              {snap.nextTurnCue && (
                <div className="bg-amber-950/95 border border-amber-500/80 rounded-md px-3 py-2 flex items-center gap-2.5 shadow-lg">
                  {snap.nextTurnCue.direction === 'left' && <CornerUpLeft className="w-5 h-5 text-amber-300 shrink-0" />}
                  {snap.nextTurnCue.direction === 'right' && <CornerUpRight className="w-5 h-5 text-amber-300 shrink-0" />}
                  {snap.nextTurnCue.direction === 'uturn' && <RotateCcw className="w-5 h-5 text-amber-300 shrink-0" />}
                  {snap.nextTurnCue.direction === 'straight' && <ArrowUp className="w-5 h-5 text-amber-300 shrink-0" />}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-200 uppercase tracking-wide tabular-nums">
                      {snap.nextTurnCue.direction === 'uturn' ? 'U-Turn' : `Turn ${snap.nextTurnCue.direction}`} in{' '}
                      {snap.nextTurnCue.distanceM} m
                    </div>
                    <div className="text-[11px] text-amber-100/90 truncate">{snap.nextTurnCue.streetName}</div>
                  </div>
                </div>
              )}

              {snap.radioIndex>0 && (
                <div className={`radio-pill ${snap.radioStatus.toLowerCase()}`} role="status" aria-live="polite">
                  <Radio className="w-3.5 h-3.5 shrink-0" /><b>{stations[snap.radioIndex].name}</b><span>{snap.radioStatus}</span>
                </div>
              )}

              {snap.hint && (
                <div className={`hint-pill ${snap.onFoot ? 'foot' : ''}`} role="status">{snap.onFoot && <b>ON FOOT</b>}<span>{snap.hint}</span></div>
              )}
              {snap.reading && (
                <div className="reading-card" role="status">
                  <div className="rc-label">You read</div>
                  <div className="rc-am" lang="am">{snap.reading.am}</div>
                  <div className="rc-en">{snap.reading.en}</div>
                </div>
              )}

              {snap.offRouteWarning && !snap.onFoot && (
                <div className="bg-rose-950/95 border border-rose-500 rounded-md px-3 py-1.5 text-xs font-semibold text-rose-100">
                  Off mapped route — follow blue line or press R to recover.
                </div>
              )}
            </div>

            {/* Top-Right: Minimap + Compact Utility Buttons */}
            <div className="flex flex-col items-end gap-2">
              <div className="shift-actions pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleCamera()}
                  className="flex items-center gap-1 bg-stone-950/92 border border-stone-700 hover:border-sky-400 px-2.5 py-1.5 rounded text-xs text-stone-100 cursor-pointer"
                  title="Switch Camera (C)"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  <span className="hidden sm:inline">{snap.cameraMode === 'driver' ? 'Driver' : 'Chase'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.recoverTaxi()}
                  className="bg-stone-950/92 border border-stone-700 hover:border-amber-400 px-2.5 py-1.5 rounded text-xs text-stone-100 cursor-pointer"
                  title="Recover to Route (R)"
                >
                  <RotateCw className="w-3.5 h-3.5 text-amber-400" />
                </button>
                <button type="button" onClick={()=>engineRef.current?.cycleRadio()} title="Radio (T)" aria-label="Radio" className="radio-btn bg-stone-950/92 border border-stone-700 hover:border-amber-400 px-2.5 py-1.5 rounded text-xs text-stone-100 cursor-pointer"><Radio className="w-3.5 h-3.5 text-amber-400 inline"/></button>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="bg-stone-950/92 border border-stone-700 hover:border-sky-400 px-2.5 py-1.5 rounded text-xs text-stone-100 cursor-pointer"
                  title="Toggle Sound"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => setTouchVisible((v) => !v)}
                  className={`bg-stone-950/92 border px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                    touchVisible ? 'border-sky-400 text-sky-300' : 'border-stone-700 text-stone-300'
                  }`}
                  title="Toggle Touch Controls"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => { if (phase === 'playing') engineRef.current?.togglePause(); setShowRecord(true); }} title="Shift record" aria-label="Shift record"
                  className={`bg-stone-950/92 border px-2.5 py-1.5 rounded text-xs cursor-pointer ${snap.wallet < 0 ? 'border-rose-500 text-rose-300' : 'border-stone-700 text-stone-100'} hover:border-amber-400`}>
                  <Receipt className="w-3.5 h-3.5 inline" /> <span data-testid="wallet" className="tabular-nums">{formatEtb(snap.wallet)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {if(phase==='playing')engineRef.current?.togglePause();setShowInfo(true)}}
                  className="bg-stone-950/92 border border-stone-700 hover:border-sky-400 px-2.5 py-1.5 rounded text-xs text-stone-100 cursor-pointer"
                  title="Credits & Map Info"
                >
                  <Info className="w-3.5 h-3.5 text-stone-300" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="bg-stone-950/92 border border-stone-700 hover:border-sky-400 px-2.5 py-1.5 rounded text-xs text-stone-100 cursor-pointer"
                  title="Pause (Esc)"
                >
                  <Pause className="w-3.5 h-3.5 text-stone-200" />
                </button>
              </div>

              <time className="shift-clock" aria-label="In-game shift time">{String(Math.floor(snap.clockMinute/60)).padStart(2,'0')}:{String(snap.clockMinute%60).padStart(2,'0')}</time>
              <Minimap
                world={snap.world}
                playerX={snap.playerX}
                playerZ={snap.playerZ}
                playerHeading={snap.playerHeading}
                currentStopIndex={snap.currentStopIndex}
              />
            </div>
          </div>

          {/* CENTER-BOTTOM PASSENGER SUBTITLES & STOP DOOR CUES */}
          <div className={`driving-cues flex flex-col items-center gap-2 ${touchVisible ? 'mb-20' : 'mb-1'}`}>
            {snap.subtitle && !snap.caseStage && (
              <div className="bg-stone-950/95 border border-sky-500/80 rounded-md px-4 py-2 text-center max-w-md shadow-xl">
                <div className="text-[11px] uppercase tracking-wider text-sky-400 font-bold">
                  {snap.subtitle.speaker}
                </div>
                <div className="text-sm sm:text-base font-bold text-white mt-0.5">{snap.subtitle.amharic}</div>
                <div className="text-xs text-amber-200/90 italic">{snap.subtitle.translit}</div>
                <div className="text-xs text-stone-200 mt-0.5">“{snap.subtitle.english}”</div>
              </div>
            )}

            {notice && (
              <div className="bg-stone-900/95 border border-amber-400/70 rounded px-3.5 py-1.5 text-xs font-semibold text-amber-200 shadow">
                {notice}
              </div>
            )}

            {snap.inStopBay && snap.doorStage !== 'departing' && !snap.caseStage && !snap.onFoot && (
              <div className="bg-emerald-950/95 border border-emerald-400 rounded-md px-4 py-2 text-xs sm:text-sm font-bold text-emerald-100 shadow-lg flex items-center gap-2">
                <DoorOpen className="w-4 h-4 text-emerald-300 shrink-0" />
                {snap.doorStage === 'approach' && 'Brake fully (0 km/h) to open the passenger door.'}
                {snap.doorStage === 'ready_to_open' && 'Stopped at bay! Press E to open sliding door.'}
                {snap.doorStage === 'boarding' &&
                  `Passengers boarding / alighting... ${Math.round(snap.boardingProgress * 100)}%`}
                {snap.doorStage === 'ready_to_close' && 'Done! Press E to close door and rejoin traffic.'}
              </div>
            )}
          </div>

          {/* BOTTOM-LEFT TELEMETRY CLUSTER (Speed, Seats, Door, Fares, Safety) */}
          <div className={`flex items-end justify-between ${touchVisible ? 'hidden sm:flex sm:mb-20' : ''}`}>
            <div className="bg-stone-950/92 border border-stone-700/90 rounded-md px-3.5 py-2.5 flex items-center gap-4 shadow-lg">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Speed</div>
                <div className="text-2xl font-black text-white tabular-nums leading-none mt-0.5">
                  {snap.speedKmh}{' '}
                  <span className="text-xs font-semibold text-stone-400">
                    {snap.isReversing ? 'REV' : 'km/h'}
                  </span>
                </div>
              </div>

              <div className="h-8 w-px bg-stone-800" />

              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Passengers</div>
                <div className="flex items-center gap-1.5 text-lg font-extrabold text-sky-300 tabular-nums leading-none mt-0.5">
                  <Users className="w-4 h-4" />
                  {snap.onboard.length}/{snap.maxSeats}
                  <span className="text-[11px] font-normal text-stone-400">
                    ({snap.maxSeats - snap.onboard.length} free)
                  </span>
                </div>
              </div>

              <div className="h-8 w-px bg-stone-800" />

              <div>
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Door (E)</div>
                <div
                  className={`text-xs font-extrabold uppercase mt-1 ${
                    snap.doorOpen ? 'text-emerald-400' : 'text-stone-300'
                  }`}
                >
                  {snap.doorOpen ? 'OPEN' : 'CLOSED'}
                </div>
              </div>

              <div className="h-8 w-px bg-stone-800 hidden sm:block" />

              <div className="hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Fares</div>
                <div className="text-lg font-extrabold text-amber-300 tabular-nums leading-none mt-0.5">
                  {snap.faresBirr} <span className="text-xs">ETB</span>
                </div>
              </div>

              <div className="h-8 w-px bg-stone-800 hidden md:block" />

              <div className="hidden md:block">
                <div className="text-[10px] uppercase tracking-wider text-stone-400">Safe Score</div>
                <div className="text-lg font-extrabold text-emerald-300 tabular-nums leading-none mt-0.5">
                  {snap.safetyScore}%
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOUCH CONTROLS */}
      {phase === 'playing' && touchVisible && snap && !snap.caseStage && (
        <TouchControls
          onInput={(partial) => engineRef.current?.setTouchInput(partial)}
          onDoor={() => engineRef.current?.toggleDoor()}
          onHorn={() => engineRef.current?.triggerHorn()}
          onCamera={() => engineRef.current?.toggleCamera()}
          onRadio={() => engineRef.current?.cycleRadio()}
          onFoot={snap.onFoot}
          onExit={() => engineRef.current?.toggleFoot()}
          onGreet={() => engineRef.current?.talk()}
          onRun={(on) => engineRef.current?.setTouchRun(on)}
          radioLabel={snap.radioIndex===0?'OFF':stations[snap.radioIndex].name.split(' ')[0]}
          doorOpen={snap.doorOpen}
        />
      )}

      {phase === 'playing' && snap?.caseStage && <EncounterPanel snap={snap} engine={engineRef.current} />}
      {showRecord && snap && <ShiftRecord snap={snap} onClose={() => setShowRecord(false)} />}

      {/* PAUSE MODAL */}
      {phase === 'paused' && (
        <div className="pause-screen">
          <section className="pause-card" aria-label="Pause menu">
            <div className="pause-meta">መርካቶ ሚኒባስ <span>TEBIB LABS</span></div>
            <h2>Shift paused</h2>
            <p className="pause-stop">{snap?.currentStop.name} · Stop {(snap?.currentStopIndex??0)+1} of {snap?.world.stops.length??world.stops.length}</p>
            <button className="depart-button" onClick={()=>{setMenuPanel(null);engineRef.current?.togglePause()}}>Resume driving <Play size={16}/></button>
            <div className="pause-links">
              <button aria-expanded={menuPanel==='controls'} onClick={()=>setMenuPanel(menuPanel==='controls'?null:'controls')}>Controls</button>
              <button aria-expanded={menuPanel==='settings'} onClick={()=>setMenuPanel(menuPanel==='settings'?null:'settings')}>Graphics &amp; sound</button>
              <button onClick={()=>setShowRecord(true)}>Shift record</button>
              <button onClick={()=>setShowInfo(true)}>About &amp; credits</button>
            </div>
            {menuPanel==='controls' && controlsPanel}
            {menuPanel==='settings' && settingsPanel}
            <div className="pause-foot">
              <button onClick={()=>{setMenuPanel(null);engineRef.current?.startMission(true)}}>Restart shift</button>
              <button onClick={()=>{setMenuPanel(null);engineRef.current?.home()}}>Return to home</button>
            </div>
          </section>
        </div>
      )}

      {/* MISSION COMPLETED SUMMARY MODAL */}
      {phase === 'completed' && snap && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/90 p-4">
          <div className="w-full max-w-md bg-stone-900 border border-stone-700 rounded-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-wider text-emerald-400 font-bold">Route Completed</div>
                <h2 className="text-2xl font-black text-white mt-0.5">Merkato Shift Summary</h2>
              </div>
              <div className="w-14 h-14 rounded-lg bg-sky-500/20 border border-sky-400 flex flex-col items-center justify-center">
                <span className="text-[10px] uppercase text-sky-300 font-bold">Grade</span>
                <span className="text-2xl font-black text-white leading-none">{grade}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-stone-950 border border-stone-800 rounded p-3">
                <div className="text-xs text-stone-400">Passengers Delivered</div>
                <div className="text-2xl font-black text-sky-300 tabular-nums mt-0.5">{snap.passengersDelivered}</div>
              </div>
              <div className="bg-stone-950 border border-stone-800 rounded p-3">
                <div className="text-xs text-stone-400">Net wallet</div>
                <div className={`text-2xl font-black tabular-nums mt-0.5 ${snap.wallet < 0 ? 'text-rose-300' : 'text-amber-300'}`}>{formatEtb(snap.wallet)}</div>
              </div>
            </div>
            <div className="bg-stone-950 border border-stone-800 rounded p-3.5 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-stone-300">Passenger fares (gross)</span><span className="font-bold tabular-nums text-amber-300">{formatEtb(snap.faresBirr)}</span></div>
              <div className="flex justify-between"><span className="text-stone-300">Fines</span><span className="font-bold tabular-nums">{snap.fines ? '−' : ''}{formatEtb(snap.fines)}</span></div>
              <div className="flex justify-between"><span className="text-stone-300">Bribe payments</span><span className="font-bold tabular-nums">{snap.bribes ? '−' : ''}{formatEtb(snap.bribes)}</span></div>
              <button className="text-xs underline text-sky-300 pt-1" onClick={() => setShowRecord(true)}>Open shift record</button>
            </div>

            <div className="bg-stone-950 border border-stone-800 rounded p-3.5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-stone-300">Safe Driving</span>
                <span className="font-bold text-emerald-300 tabular-nums">{snap.safetyScore}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-300">Smooth Braking</span>
                <span className="font-bold text-emerald-300 tabular-nums">{snap.smoothBrakingScore}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-300">Accurate Curb Stops</span>
                <span className="font-bold text-emerald-300 tabular-nums">{snap.stopAccuracyScore}%</span>
              </div>
              <div className="border-t border-stone-800 pt-2 flex justify-between text-base">
                <span className="font-bold text-white">Total Driving Score</span>
                <span className="font-black text-sky-300 tabular-nums">{snap.totalScore} / 1000</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startMission()}
              className="w-full py-3 rounded-md bg-sky-500 hover:bg-sky-400 text-stone-950 font-extrabold text-sm cursor-pointer"
            >
              Drive Another Shift
            </button>
          </div>
        </div>
      )}

      {/* ATTRIBUTION & VERIFIED REFERENCE MODAL */}
      {showInfo && (
        <div role="dialog" aria-modal="true" aria-label="Credits" className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/90 p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-stone-900 border border-stone-700 rounded-lg p-6 space-y-4 text-xs sm:text-sm text-stone-200 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white">About & credits</h2>
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                className="px-2.5 py-1 rounded bg-stone-800 text-stone-200 hover:bg-stone-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-2 leading-relaxed">
              <p>
                <strong className="text-white">About Tebib Labs</strong><br/>Merkato Minibus is a game by Tebib Labs, founded by Ethiopian engineer Neguse Solomon Mekonnen. The studio develops engineering and scientific software. This game brings its mapping and simulation work to an Addis Ababa minibus shift.</p>
              <p>Market photography by Diego Delso, Wikimedia Commons, CC BY-SA 4.0. The DD 29, DD 32 and DD 33 photographs were cropped and perspective-corrected for shop bays, roofing, masonry and skyline. <a href="https://commons.wikimedia.org/wiki/Category:Merkato_(Addis_Ababa)" target="_blank" rel="noreferrer">Photo collection</a>. Voices are synthesized Amharic. The cab radio plays live Ethiopian stations (Sheger FM 102.1, Ethio FM 107.8, FM Addis 97.1) over their public internet streams; that programming belongs to the stations and is not distributed with the game. Police and vendor interactions are fictional.</p>
              <p><strong className="text-white">Map Geometry:</strong> Bundled offline from{' '}
                <span className="text-sky-300">OpenStreetMap (© OpenStreetMap contributors, ODbL)</span> around{' '}
                9.0322°N, 38.7400°E. Includes verified street names (Kenya St, Tesema Aba Kemaw St, Fitawrari
                Habte Giorgis St), one-way carriageways, building footprints, Anwar Grand Mosque (way 42656246), St.
                Raguel Church (way 42656245), and Addis Ababa Transport Bureau share-taxi stop platforms.
              </p>
              <p>Opening photograph and cropped crate texture from <a href="https://commons.wikimedia.org/wiki/File:Merkato_streets.jpg" target="_blank" rel="noreferrer">“Merkato streets” by Abpics234</a>. Resized and cropped under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Street-facing shops and stalls are artistic reconstructions.</p>
              <p>
                <strong className="text-white">Visual Reference Study:</strong> Facades, awnings, and minibus livery
                were studied from openly licensed Wikimedia Commons photographs:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-stone-300">
                <li>
                  <em>Anwar Grand Mosque.jpg</em> by Gangaddis (CC BY-SA 4.0) &amp;{' '}
                  <em>Anwar mosque (25070187162).jpg</em> by Francisco Anzola (CC BY 2.0)
                </li>
                <li>
                  <em>Addis Mercato, 2024-01-19, DD 27 &amp; DD 28</em> by Diego Delso (CC BY-SA 4.0)
                </li>
                <li>
                  <em>Merkato streets.jpg</em> by Abpics234 (CC BY-SA 4.0)
                </li>
                <li>
                  <em>Minibus taxi in Addis Ababa.jpg</em> by Radosław Botev (CC BY 3.0 PL)
                </li>
              </ul>
              <p className="text-stone-400">
                The church model approximates the sanctuary, silver-gray dome, and ochre bell tower. Shop names, stall positions, heights and frontage details are illustrative.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

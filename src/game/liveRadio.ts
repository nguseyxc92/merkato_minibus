// Live Ethiopian radio. Streams are plain <audio> elements so a failure never touches gameplay.
// Station identity and URLs (probed over HTTP only; browser playback must be confirmed online).
export const stations=[
  {name:'Radio off',url:''},
  {name:'Sheger FM 102.1',url:'https://stream.zeno.fm/y91n1vtbaw5tv'},
  {name:'Ethio FM 107.8',url:'https://stream.zeno.fm/72y045deqeruv'},
  {name:'FM Addis 97.1',url:'https://stream.zeno.fm/7tzrhrap7yzuv'},
];
export type RadioStatus='Off'|'Paused'|'Connecting'|'Live'|'Buffering'|'Unavailable';
export class LiveRadio{
  index=0;status:RadioStatus='Off';volume=.5;gain=1;
  private audio:HTMLAudioElement|null=null;
  private enabled=false;
  private muted=false;
  private timer=0;
  constructor(private changed:()=>void){}
  select(index:number){
    this.index=index;
    this.stop();                       // previous stream is torn down immediately
    if(index===0||!this.enabled){this.status=index===0?'Off':'Paused';this.changed();return;}
    if(typeof navigator!=='undefined'&&navigator.onLine===false){this.status='Unavailable';this.changed();return;}
    const a=new Audio();this.audio=a;a.preload='none';a.volume=this.volume*this.gain;a.muted=this.muted;
    const state=(value:RadioStatus)=>{if(this.audio===a){this.status=value;this.changed();}};
    a.onplaying=()=>{clearTimeout(this.timer);state('Live');};
    a.onwaiting=()=>state('Buffering');a.onstalled=()=>state('Buffering');
    a.onerror=()=>{clearTimeout(this.timer);state('Unavailable');};
    a.src=stations[index].url;state('Connecting');
    this.timer=window.setTimeout(()=>{if(this.status!=='Live')state('Unavailable');},14000);
    a.play().catch(()=>{if(this.audio===a){clearTimeout(this.timer);state('Unavailable');}});
  }
  activate(on:boolean){if(on===this.enabled)return;this.enabled=on;this.select(this.index);}
  mute(on:boolean){this.muted=on;if(this.audio)this.audio.muted=on;}
  setVolume(v:number){this.volume=Math.max(0,Math.min(1,v));if(this.audio)this.audio.volume=this.volume*this.gain;}
  /** 1 inside the cab; falls to 0 as you walk away from it. Independent of the player's volume setting. */
  setGain(g:number){this.gain=Math.max(0,Math.min(1,g));if(this.audio)this.audio.volume=this.volume*this.gain;}
  stop(){clearTimeout(this.timer);if(this.audio){const a=this.audio;this.audio=null;a.onplaying=a.onwaiting=a.onerror=a.onstalled=null;a.pause();a.removeAttribute('src');a.load();}}
}

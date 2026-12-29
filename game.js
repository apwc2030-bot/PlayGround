(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mapCanvas = document.getElementById('minimap');
  const mapCtx = mapCanvas.getContext('2d');
  const ui = {
    intro: document.getElementById('intro-screen'), ending: document.getElementById('ending-screen'), pause: document.getElementById('pause-screen'),
    start: document.getElementById('start-button'), again: document.getElementById('again-button'), count: document.getElementById('shard-count'),
    fill: document.getElementById('progress-fill'), time: document.getElementById('time-label'), distance: document.getElementById('distance-label'),
    hint: document.getElementById('hint-text'), toast: document.getElementById('toast'), map: document.getElementById('map-panel'), mapToggle: document.getElementById('map-toggle'),
    sound: document.getElementById('sound-toggle'), touchEcho: document.getElementById('touch-echo'), touchUse: document.getElementById('touch-use'), objective: document.getElementById('objective-text'), endStats: document.getElementById('end-stats')
  };
  const W = 2700, H = 2050;
  const land = [[270,460],[375,320],[590,255],[835,270],[1050,215],[1280,270],[1495,235],[1680,315],[1905,305],[2120,385],[2270,535],[2315,710],[2255,855],[2310,1015],[2205,1175],[2120,1315],[2030,1500],[1850,1635],[1640,1685],[1460,1775],[1240,1740],[1055,1820],[825,1750],[655,1765],[470,1640],[340,1500],[280,1315],[310,1120],[235,930],[280,760],[225,625]];
  const smallIsle = [[402,383],[449,340],[522,326],[585,351],[613,398],[585,450],[518,472],[451,447]];
  const bridges = [ {a:{x:692,y:502}, b:{x:577,y:423}}, {a:{x:2150,y:1310}, b:{x:2290,y:1450}} ];
  const beacon = {x:2015,y:485};
  const startPos = {x:1250,y:1140};
  const shards = [
    {x:905,y:535,found:false, island:false}, {x:1580,y:490,found:false}, {x:1795,y:1120,found:false},
    {x:1160,y:1550,found:false}, {x:493,y:395,found:false,island:true}
  ];
  const ruins = [{x:790,y:970},{x:1480,y:825},{x:1020,y:1410},{x:1910,y:900}];
  let dpr=1, vw=innerWidth, vh=innerHeight, cam={x:0,y:0}, player={...startPos}, last={x:startPos.x,y:startPos.y}, keys={}, touch={up:false,down:false,left:false,right:false,echo:false};
  let started=false, paused=false, finished=false, pulse=0, pulseCooldown=0, pulseElapsed=0, walkTime=0, toastTimer=0, mapOpen=false, soundOn=false, audioCtx=null, lastTime=0, worldSeed=8459, visited=0;
  const rng=()=>{worldSeed=(worldSeed*1664525+1013904223)>>>0;return worldSeed/4294967296};
  const flora=[];
  for(let i=0;i<320;i++) flora.push({x:280+rng()*1990,y:260+rng()*1470,r:rng()*10+3,type:rng(),tone:rng()});
  const birds=Array.from({length:9},()=>({x:rng()*W,y:rng()*H,phase:rng()*6.28, speed:14+rng()*16}));
  const dust=Array.from({length:52},()=>({x:rng()*W,y:rng()*H,r:rng()*2+0.6,a:rng()*0.32+0.08,phase:rng()*6.28}));
  const pathPoints=[[415,610],[590,690],[740,755],[870,850],[1040,882],[1210,815],[1380,750],[1530,810],[1690,910],[1810,1035],[1940,1100],[2030,1230],[1885,1360],[1690,1450],[1480,1520],[1270,1570],[1100,1480],[930,1360],[790,1190],[680,1020]];
  const landmarks=[
    {x:450,y:760, text:'A line of old tide marks climbs the stone. The sea stood here once.'},
    {x:1320,y:590, text:'A weathered cairn. Someone left a small spiral scratched into the top.'},
    {x:1740,y:1480,text:'Glass beads, sea-polished smooth. A little trail points back toward the beacon.'},
    {x:730,y:1510,text:'The reeds whisper like an almost-remembered song.'},
    {x:1810,y:690,text:'A brass plate reads: KEEP A LIGHT FOR THOSE STILL WALKING.'}
  ];
  function resize(){vw=innerWidth;vh=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.floor(vw*dpr);canvas.height=Math.floor(vh*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
  addEventListener('resize',resize); resize();
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function pointPoly(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a[1]>p.y)!=(b[1]>p.y))&&(p.x<(b[0]-a[0])*(p.y-a[1])/(b[1]-a[1])+a[0]))inside=!inside;}return inside;}
  function nearSegment(p,a,b,r){const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy))<r;}
  function onLand(p){return pointPoly(p,land)||pointPoly(p,smallIsle)|| (pulse>0&&bridges.some(s=>nearSegment(p,s.a,s.b,36)));}
  function landPath(c, arr){c.beginPath();arr.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();}
  function worldTransform(){ctx.translate(vw/2-cam.x,vh/2-cam.y);}
  function updateCamera(){cam.x+=(player.x-cam.x)*Math.min(1,5/60);cam.y+=(player.y-cam.y)*Math.min(1,5/60);}
  function drawOcean(t){
    const g=ctx.createLinearGradient(0,0,vw,vh);g.addColorStop(0,'#52736a');g.addColorStop(.38,'#385d5b');g.addColorStop(.75,'#24464c');g.addColorStop(1,'#183840');ctx.fillStyle=g;ctx.fillRect(0,0,vw,vh);
    // broad tidal bands and sparse water glints
    ctx.save();worldTransform();
    for(let i=0;i<35;i++){const y=((i*103+Math.sin(t*.00022+i)*20)%H);ctx.beginPath();ctx.ellipse(80+(i*193)%W,y,32+(i*17)%90,1.3,Math.sin(i)*.08,0,Math.PI*2);ctx.strokeStyle=`rgba(202,205,163,${.025+(i%3)*.008})`;ctx.lineWidth=1;ctx.stroke();}
    for(const d of dust){const shimmer=.5+.5*Math.sin(t*.001+d.phase);ctx.beginPath();ctx.arc(d.x,d.y,d.r*(.65+shimmer*.5),0,Math.PI*2);ctx.fillStyle=`rgba(239,205,151,${d.a*shimmer})`;ctx.fill();}
    ctx.restore();
  }
  function drawLand(t){
    ctx.save();worldTransform();
    // shadow below the island edge
    ctx.save();ctx.translate(0,15);landPath(ctx,land);ctx.fillStyle='rgba(12,30,31,.27)';ctx.shadowColor='rgba(11,28,30,.4)';ctx.shadowBlur=24;ctx.fill();ctx.restore();
    landPath(ctx,land);const g=ctx.createLinearGradient(300,300,2200,1800);g.addColorStop(0,'#a8946c');g.addColorStop(.32,'#958b61');g.addColorStop(.68,'#788260');g.addColorStop(1,'#697c63');ctx.fillStyle=g;ctx.fill();
    // warm sandy wash at the coast
    ctx.save();landPath(ctx,land);ctx.clip();const glow=ctx.createRadialGradient(400,430,10,520,540,650);glow.addColorStop(0,'rgba(226,177,114,.26)');glow.addColorStop(1,'rgba(226,177,114,0)');ctx.fillStyle=glow;ctx.fillRect(200,200,1250,1100);
    for(let i=0;i<85;i++){let x=280+(i*173)%2050,y=270+(i*281)%1470;ctx.beginPath();ctx.ellipse(x,y,45+(i%6)*16,5+(i%3)*2,Math.sin(i)*.4,0,6.28);ctx.strokeStyle=`rgba(226,212,162,${.035+(i%4)*.009})`;ctx.lineWidth=1;ctx.stroke();}
    ctx.restore();
    // coastline highlight
    landPath(ctx,land);ctx.strokeStyle='rgba(235,211,157,.35)';ctx.lineWidth=5;ctx.stroke();landPath(ctx,land);ctx.strokeStyle='rgba(246,219,168,.17)';ctx.lineWidth=1.5;ctx.stroke();
    // island sanctuary beyond the echo crossing
    landPath(ctx,smallIsle);const ig=ctx.createLinearGradient(420,340,580,470);ig.addColorStop(0,'#b19b70');ig.addColorStop(1,'#738262');ctx.fillStyle=ig;ctx.fill();ctx.strokeStyle='rgba(237,209,155,.45)';ctx.lineWidth=3;ctx.stroke();
    // worn walking trail
    ctx.beginPath();pathPoints.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.lineWidth=32;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='rgba(76,75,56,.19)';ctx.stroke();ctx.lineWidth=19;ctx.strokeStyle='rgba(197,171,121,.34)';ctx.stroke();ctx.lineWidth=1;ctx.setLineDash([3,8]);ctx.strokeStyle='rgba(238,212,165,.16)';ctx.stroke();ctx.setLineDash([]);
    // inlaid tide pools
    [[640,1260,48,21],[1000,700,34,13],[1560,1260,55,18],[1880,770,27,15],[1420,1580,39,14],[830,1100,30,12]].forEach(([x,y,rx,ry],i)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,-.3,0,6.28);ctx.fillStyle='rgba(45,99,94,.47)';ctx.fill();ctx.beginPath();ctx.ellipse(x-5,y-3,rx*.74,ry*.55,-.3,0,6.28);ctx.strokeStyle='rgba(189,202,160,.31)';ctx.lineWidth=1;ctx.stroke();});
    // echo bridge hints are almost invisible until discovered
    for(const s of bridges){ctx.beginPath();ctx.moveTo(s.a.x,s.a.y);ctx.lineTo(s.b.x,s.b.y);ctx.strokeStyle='rgba(236,196,132,.08)';ctx.lineWidth=18;ctx.setLineDash([3,17]);ctx.stroke();ctx.setLineDash([]);}
    ctx.restore();
  }
  function drawTree(o,t){
    const {x,y,r,type,tone}=o;ctx.save();ctx.translate(x,y);ctx.fillStyle='rgba(22,37,31,.24)';ctx.beginPath();ctx.ellipse(3,8,r*1.35,r*.77,-.25,0,6.28);ctx.fill();
    if(type<.23){ // wind-bent coastal tree
      ctx.fillStyle='#594c3b';ctx.beginPath();ctx.ellipse(-1,-r*.25,r*.16,r*.5,.1,0,6.28);ctx.fill();
      const colors=['#58694f','#667454','#76815b'];ctx.fillStyle=colors[Math.floor(tone*3)];ctx.beginPath();ctx.ellipse(2,-r*.64,r*1.35,r*.78,-.18,0,6.28);ctx.fill();ctx.beginPath();ctx.ellipse(-r*.4,-r*.72,r*.78,r*.53,.2,0,6.28);ctx.fill();ctx.beginPath();ctx.ellipse(r*.38,-r*.62,r*.7,r*.48,-.1,0,6.28);ctx.fill();ctx.fillStyle='rgba(218,190,126,.19)';ctx.beginPath();ctx.ellipse(-r*.35,-r*.9,r*.55,r*.18,-.15,0,6.28);ctx.fill();
    }else if(type<.72){const c=tone>.5?'#687b57':'#78865f';ctx.fillStyle=c;ctx.beginPath();ctx.arc(0,0,r,0,6.28);ctx.fill();ctx.fillStyle='rgba(205,187,129,.24)';ctx.beginPath();ctx.arc(-r*.28,-r*.25,r*.45,0,6.28);ctx.fill();ctx.fillStyle='rgba(42,64,46,.18)';ctx.beginPath();ctx.arc(r*.3,r*.24,r*.5,0,6.28);ctx.fill();}
    else{ctx.fillStyle='#8c8b65';ctx.beginPath();ctx.ellipse(0,0,r*1.3,r*.65,-.3,0,6.28);ctx.fill();ctx.fillStyle='#b0a177';ctx.beginPath();ctx.ellipse(-r*.2,-r*.14,r*.55,r*.3,-.25,0,6.28);ctx.fill();}
    ctx.restore();
  }
  function drawProps(t){
    const stuff=[];
    for(const f of flora)if(pointPoly({x:f.x,y:f.y},land)||pointPoly({x:f.x,y:f.y},smallIsle))stuff.push({y:f.y,draw:()=>drawTree(f,t)});
    for(const r of ruins)stuff.push({y:r.y,draw:()=>drawRuin(r,t)});
    for(const s of shards)if(!s.found)stuff.push({y:s.y,draw:()=>drawShard(s,t)});
    stuff.push({y:beacon.y+70,draw:()=>drawBeacon(t)});
    if(!finished)stuff.push({y:player.y+10,draw:()=>drawPlayer(t)});
    stuff.sort((a,b)=>a.y-b.y);stuff.forEach(o=>o.draw());
  }
  function drawRuin(r,t){ctx.save();ctx.translate(r.x,r.y);ctx.fillStyle='rgba(30,44,37,.22)';ctx.beginPath();ctx.ellipse(0,11,45,19,0,0,6.28);ctx.fill();for(let i=0;i<5;i++){let x=(i-2)*15, h=13+(i%3)*5;ctx.fillStyle=['#7b806a','#8f896c','#999071'][i%3];ctx.beginPath();ctx.moveTo(x-9,1);ctx.lineTo(x-8,-h);ctx.lineTo(x+2,-h-3);ctx.lineTo(x+10,-h+2);ctx.lineTo(x+9,4);ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(231,215,173,.14)';ctx.lineWidth=1;ctx.stroke();}ctx.restore();}
  function drawShard(s,t){const revealed=pulse>0;const glow=revealed?1:.42+.18*Math.sin(t*.003+s.x);ctx.save();ctx.translate(s.x,s.y);ctx.fillStyle=`rgba(242,190,111,${.12*glow})`;ctx.beginPath();ctx.ellipse(0,5,18+glow*9,8+glow*4,0,0,6.28);ctx.fill();ctx.save();ctx.translate(0,-6);ctx.rotate(.2);ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(8,0);ctx.lineTo(0,11);ctx.lineTo(-7,1);ctx.closePath();ctx.fillStyle=`rgba(250,220,157,${.7+glow*.3})`;ctx.shadowColor='#f4bf72';ctx.shadowBlur=revealed?20:8;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='rgba(255,244,204,.8)';ctx.lineWidth=1;ctx.stroke();ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(1,0);ctx.lineTo(-3,4);ctx.strokeStyle='rgba(177,113,62,.45)';ctx.stroke();ctx.restore();if(revealed){ctx.font='9px DM Mono,monospace';ctx.textAlign='center';ctx.fillStyle='rgba(255,239,197,.8)';ctx.fillText('SUNSHARD',0,-28);}ctx.restore();}
  function drawBeacon(t){ctx.save();ctx.translate(beacon.x,beacon.y);const active=shards.every(s=>s.found);ctx.fillStyle='rgba(24,36,32,.25)';ctx.beginPath();ctx.ellipse(0,25,48,18,0,0,6.28);ctx.fill();ctx.fillStyle='#8c846b';ctx.beginPath();ctx.ellipse(0,12,39,13,0,0,6.28);ctx.fill();ctx.fillStyle='#c1ad81';ctx.beginPath();ctx.ellipse(0,8,31,9,0,0,6.28);ctx.fill();ctx.fillStyle='#93866b';ctx.beginPath();ctx.moveTo(-22,8);ctx.lineTo(-16,-65);ctx.lineTo(16,-65);ctx.lineTo(23,8);ctx.closePath();ctx.fill();ctx.fillStyle='#baab87';ctx.beginPath();ctx.moveTo(-17,-65);ctx.lineTo(-13,-108);ctx.lineTo(14,-108);ctx.lineTo(18,-65);ctx.closePath();ctx.fill();ctx.fillStyle='#82785f';ctx.beginPath();ctx.moveTo(-19,-108);ctx.lineTo(0,-128);ctx.lineTo(20,-108);ctx.closePath();ctx.fill();ctx.fillStyle='#514d40';ctx.fillRect(-6,-94,12,17);ctx.fillStyle=active?'#ffcd83':'#554d3e';ctx.shadowColor='#ffbf70';ctx.shadowBlur=active?30:0;ctx.beginPath();ctx.arc(0,-87,5,0,6.28);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#d9c99f';ctx.fillRect(-25,-64,50,3);ctx.fillStyle='rgba(236,215,175,.55)';ctx.font='8px DM Mono,monospace';ctx.textAlign='center';ctx.fillText('NORTH LIGHT',0,29);if(active){ctx.save();ctx.globalAlpha=.52+.35*Math.sin(t*.002);ctx.fillStyle='#ffd28c';ctx.shadowColor='#ffc579';ctx.shadowBlur=35;ctx.beginPath();ctx.arc(0,-88,7,0,6.28);ctx.fill();ctx.restore();}ctx.restore();}
  function drawPlayer(t){ctx.save();ctx.translate(player.x,player.y);const moving=Math.hypot(player.x-last.x,player.y-last.y)>.2;const bob=moving?Math.sin(t*.018)*1.5:Math.sin(t*.003)*.6;ctx.fillStyle='rgba(20,35,32,.35)';ctx.beginPath();ctx.ellipse(0,3,12,7,0,0,6.28);ctx.fill();ctx.translate(0,bob);ctx.fillStyle='#d8b27e';ctx.beginPath();ctx.ellipse(0,-2,7,10,-.1,0,6.28);ctx.fill();ctx.fillStyle='#3b5250';ctx.beginPath();ctx.ellipse(0,1,7.5,6,0,0,6.28);ctx.fill();ctx.fillStyle='#ecd2a2';ctx.beginPath();ctx.arc(0,-11,5,0,6.28);ctx.fill();ctx.fillStyle='#4b4d40';ctx.beginPath();ctx.arc(0,-13,5.5,Math.PI,0);ctx.fill();ctx.fillStyle='#e3ae70';ctx.beginPath();ctx.arc(0,1,2,0,6.28);ctx.fill();ctx.restore();}
  function drawBridges(t){if(pulse<=0)return;ctx.save();worldTransform();const alpha=Math.min(1,pulse/0.55);bridges.forEach((s,i)=>{const grad=ctx.createLinearGradient(s.a.x,s.a.y,s.b.x,s.b.y);grad.addColorStop(0,`rgba(246,207,146,${alpha*.65})`);grad.addColorStop(.5,`rgba(252,231,184,${alpha*.82})`);grad.addColorStop(1,`rgba(246,207,146,${alpha*.65})`);ctx.lineCap='round';ctx.setLineDash([5,12]);ctx.lineWidth=15;ctx.strokeStyle=`rgba(255,232,181,${alpha*.25})`;ctx.shadowColor='#f6d597';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(s.a.x,s.a.y);ctx.lineTo(s.b.x,s.b.y);ctx.stroke();ctx.shadowBlur=0;ctx.lineWidth=3;ctx.strokeStyle=grad;ctx.stroke();ctx.setLineDash([]);for(let n=0;n<6;n++){const q=(n/6+(t*.0001)%1);ctx.beginPath();ctx.arc(s.a.x+(s.b.x-s.a.x)*q,s.a.y+(s.b.y-s.a.y)*q,2,0,6.28);ctx.fillStyle=`rgba(255,238,197,${alpha*.8})`;ctx.fill();}});ctx.restore();}
  function drawPulse(t){if(pulse<=0)return;const progress=1-pulse/4.2;const radius=progress*560;ctx.save();worldTransform();const g=ctx.createRadialGradient(player.x,player.y,Math.max(1,radius-20),player.x,player.y,radius+4);g.addColorStop(0,'rgba(250,205,140,0)');g.addColorStop(.84,'rgba(250,205,140,0)');g.addColorStop(.96,`rgba(249,211,155,${.28*(pulse/4.2)})`);g.addColorStop(1,'rgba(249,211,155,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(player.x,player.y,radius+5,0,6.28);ctx.fill();ctx.beginPath();ctx.arc(player.x,player.y,radius,0,6.28);ctx.strokeStyle=`rgba(255,226,172,${.5*(pulse/4.2)})`;ctx.lineWidth=2;ctx.stroke();const inner=ctx.createRadialGradient(player.x,player.y,0,player.x,player.y,180);inner.addColorStop(0,'rgba(247,195,123,.06)');inner.addColorStop(1,'rgba(247,195,123,0)');ctx.fillStyle=inner;ctx.beginPath();ctx.arc(player.x,player.y,180,0,6.28);ctx.fill();ctx.restore();}
  function drawBirds(t){ctx.save();worldTransform();for(const b of birds){const x=(b.x+t*b.speed*.015)%W,y=b.y+Math.sin(t*.001+b.phase)*16;ctx.strokeStyle='rgba(37,54,49,.55)';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(x-5,y);ctx.quadraticCurveTo(x,y-4-Math.sin(t*.01+b.phase)*2,x+5,y);ctx.stroke();}ctx.restore();}
  function drawWorld(t){drawOcean(t);drawLand(t);drawBridges(t);ctx.save();worldTransform();drawBirds(t);drawProps(t);ctx.restore();drawPulse(t);}
  function drawMinimap(){const w=mapCanvas.width,h=mapCanvas.height;mapCtx.clearRect(0,0,w,h);mapCtx.fillStyle='#264b4d';mapCtx.fillRect(0,0,w,h);const sx=w/W,sy=h/H;mapCtx.save();mapCtx.scale(sx,sy);landPath(mapCtx,land);mapCtx.fillStyle='#8b8968';mapCtx.fill();landPath(mapCtx,smallIsle);mapCtx.fillStyle='#9b916d';mapCtx.fill();for(const s of bridges){mapCtx.beginPath();mapCtx.moveTo(s.a.x,s.a.y);mapCtx.lineTo(s.b.x,s.b.y);mapCtx.strokeStyle='rgba(245,207,143,.55)';mapCtx.setLineDash([15,20]);mapCtx.lineWidth=8;mapCtx.stroke();mapCtx.setLineDash([]);}for(const s of shards)if(!s.found){mapCtx.fillStyle='#f0bd73';mapCtx.beginPath();mapCtx.arc(s.x,s.y,11,0,6.28);mapCtx.fill();}mapCtx.fillStyle='#ea9970';mapCtx.beginPath();mapCtx.arc(beacon.x,beacon.y,16,0,6.28);mapCtx.fill();mapCtx.fillStyle='#fff0c8';mapCtx.beginPath();mapCtx.arc(player.x,player.y,14,0,6.28);mapCtx.fill();mapCtx.strokeStyle='rgba(255,240,200,.55)';mapCtx.lineWidth=5;mapCtx.beginPath();mapCtx.arc(player.x,player.y,25,0,6.28);mapCtx.stroke();mapCtx.restore();}
  function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');toastTimer=2.7;}
  function pulseEcho(){if(!started||paused||finished||pulseCooldown>0)return;pulse=4.2;pulseCooldown=.65;pulseElapsed=0;showToast('THE SHORELINE ANSWERS');if(soundOn)playTone();}
  function playTone(){try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type='sine';osc.frequency.setValueAtTime(420,audioCtx.currentTime);osc.frequency.exponentialRampToValueAtTime(130,audioCtx.currentTime+.55);gain.gain.setValueAtTime(.035,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.7);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+.72);}catch(e){}}
  function interact(){if(!started||paused||finished)return;const uncollected=shards.filter(s=>!s.found);const near=uncollected.find(s=>dist(player,s)<52);if(near){near.found=true;const n=shards.filter(s=>s.found).length;ui.count.textContent=`${n} / 5`;ui.fill.style.width=`${n*20}%`;showToast(n===5?'THE BEACON IS READY. FOLLOW THE COAST EAST.':`SUNSHARD FOUND · ${n} OF 5`);if(n===5)ui.hint.textContent='The old beacon waits at the far eastern point.';return;}if(dist(player,beacon)<115){if(shards.every(s=>s.found)){finishGame();}else showToast(`THE BEACON IS COLD · ${5-shards.filter(s=>s.found).length} SUNSHARD${5-shards.filter(s=>s.found).length===1?'':'S'} LEFT`);return;}const mark=landmarks.find(m=>dist(player,m)<65);if(mark){showToast(mark.text);return;}showToast('JUST THE WIND, AND THE LOW TIDE.');}
  function finishGame(){finished=true;ui.endStats.innerHTML=`5 SUNSHARDS <span>·</span> ${formatTime(walkTime)} WALKED`;ui.ending.classList.remove('hidden');}
  function formatTime(s){const m=Math.floor(s/60).toString().padStart(2,'0'),sec=Math.floor(s%60).toString().padStart(2,'0');return `${m}:${sec}`;}
  function reset(){player={...startPos};last={...startPos};shards.forEach(s=>s.found=false);walkTime=0;pulse=0;finished=false;paused=false;visited=0;ui.count.textContent='0 / 5';ui.fill.style.width='0%';ui.hint.textContent='A warm glint, somewhere beyond the ridge.';ui.ending.classList.add('hidden');ui.pause.classList.add('hidden');ui.intro.classList.add('hidden');started=true;}
  function move(dt){const dx=(keys.KeyD||keys.ArrowRight||touch.right?1:0)-(keys.KeyA||keys.ArrowLeft||touch.left?1:0);const dy=(keys.KeyS||keys.ArrowDown||touch.down?1:0)-(keys.KeyW||keys.ArrowUp||touch.up?1:0);if(!dx&&!dy)return;const len=Math.hypot(dx,dy),run=keys.ShiftLeft||keys.ShiftRight;const speed=run?225:155;const nx=player.x+dx/len*speed*dt,ny=player.y+dy/len*speed*dt;const test=(x,y)=>onLand({x,y});if(test(nx,player.y))player.x=nx;if(test(player.x,ny))player.y=ny;}
  function tick(now){const dt=Math.min(.04,(now-lastTime)/1000||0);lastTime=now;ctx.clearRect(0,0,vw,vh);if(started&&!paused&&!finished){last={x:player.x,y:player.y};move(dt);if(Math.hypot(player.x-last.x,player.y-last.y)>.1)walkTime+=dt;if(pulse>0){pulse=Math.max(0,pulse-dt);pulseElapsed+=dt;}if(pulseCooldown>0)pulseCooldown=Math.max(0,pulseCooldown-dt);if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove('show');}updateCamera();const got=shards.find(s=>!s.found&&dist(player,s)<23);if(got){got.found=true;const n=shards.filter(s=>s.found).length;ui.count.textContent=`${n} / 5`;ui.fill.style.width=`${n*20}%`;showToast(n===5?'THE BEACON IS READY. FOLLOW THE COAST EAST.':`SUNSHARD GATHERED · ${n} OF 5`);if(n===5)ui.hint.textContent='The old beacon waits at the far eastern point.';}ui.distance.textContent=`${Math.round(dist(player,beacon)/10)} M`;ui.time.textContent=walkTime>100?'BLUE HOUR':'GOLDEN HOUR';}
    drawWorld(now);if(mapOpen)drawMinimap();requestAnimationFrame(tick);
  }
  function toggleMap(){mapOpen=!mapOpen;ui.map.classList.toggle('open',mapOpen);if(mapOpen)drawMinimap();}
  ui.start.addEventListener('click',()=>{reset();});ui.again.addEventListener('click',()=>reset());ui.mapToggle.addEventListener('click',toggleMap);
  ui.sound.addEventListener('click',()=>{soundOn=!soundOn;ui.sound.style.color=soundOn?'#f0bd79':'#f1dbb9';ui.sound.title=soundOn?'Sound on':'Sound off';if(soundOn)playTone();});
  ui.touchEcho.addEventListener('pointerdown',e=>{e.preventDefault();touch.echo=true;pulseEcho();});ui.touchEcho.addEventListener('pointerup',()=>touch.echo=false);ui.touchEcho.addEventListener('pointerleave',()=>touch.echo=false);
  ui.touchUse.addEventListener('pointerdown',e=>{e.preventDefault();interact();});
  document.querySelectorAll('[data-dir]').forEach(btn=>{const dir=btn.dataset.dir;btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);touch[dir]=true;});for(const ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>touch[dir]=false);});
  addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.repeat)return;if(e.code==='Space')pulseEcho();if(e.code==='KeyE'||e.code==='Enter')interact();if(e.code==='KeyM')toggleMap();if(e.code==='Escape'&&started&&!finished){paused=!paused;ui.pause.classList.toggle('hidden',!paused);}});
  addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>{keys={};touch={up:false,down:false,left:false,right:false,echo:false};});
  // Map landmarks and nearby discoveries to the unobtrusive field-note hint.
  requestAnimationFrame(tick);
})();

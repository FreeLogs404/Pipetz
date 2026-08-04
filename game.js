import * as THREE from 'three';

/* ================= утилиты ================= */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rnd=(a=1,b)=> b===undefined? Math.random()*a : a+Math.random()*(b-a);
function mulberry32(s){return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const R=mulberry32(1337);
function dampAngle(a,b,lambda,dt){
  let d=((b-a+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
  return a+d*(1-Math.exp(-lambda*dt));
}
function angleDiff(a,b){return ((a-b+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;}

const GRID=8, ROAD=18, BLOCK=56, CELL=BLOCK+ROAD;
const S=GRID*CELL/2, HALF=S+ROAD/2;
const EDGE=HALF+0.8;
const CAR_R_WALL=1.3, CAR_R_CAR=2.5, FOOT_R_CAR=1.7;
const bC=i=>74*i-259;

const PARK_I=[2,3], PARK_J=[3,4,5];
const parkTheme={'2,3':'pond','3,3':'plaza','2,4':'lawn','3,4':'lawn','2,5':'garden','3,5':'garden'};
const parks=new Set();
for(const i of PARK_I)for(const j of PARK_J)parks.add(i+','+j);
for(let i=0;i<GRID;i++)for(let j=0;j<GRID;j++)
  if(R()<0.1 && !parks.has(i+','+j)) parks.add(i+','+j);
const GARAGE_KEY='6,1';
const garC={x:bC(6),z:bC(1)};

const GH=new Set(['6,6','7,6','6,7','7,7']);
const GH_MIN=bC(6)-BLOCK/2, GH_MAX=bC(7)+BLOCK/2;
function inGhetto(x,z){return x>GH_MIN-30&&z>GH_MIN-30;}
function blockAt(x,z){
  const u=(x+S)/CELL, v=(z+S)/CELL;
  const i=Math.floor(u), j=Math.floor(v);
  if(i<0||i>=GRID||j<0||j>=GRID)return null;
  const lx=x+S-i*CELL, lz=z+S-j*CELL;
  if(lx<ROAD/2||lx>CELL-ROAD/2||lz<ROAD/2||lz>CELL-ROAD/2)return null;
  return i+','+j;
}
const CURB=0.22, PARK_RAISE=0.24;
function sidewalkY(x,z){
  const k=blockAt(x,z);
  if(!k)return 0;
  return parks.has(k)?PARK_RAISE:CURB;
}

const stage=document.getElementById('stage');
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
stage.appendChild(renderer.domElement);

const scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(0xdfe9f0,0.0012);
const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,0.1,4200);

/* ================= небо ================= */
const sunDir=new THREE.Vector3(0.55,0.72,0.35).normalize();
scene.add(new THREE.Mesh(new THREE.SphereGeometry(2300,28,14),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,fog:false,
  uniforms:{uZen:{value:new THREE.Color('#2b74c9')},uHor:{value:new THREE.Color('#dfeef6')},
            uGlow:{value:new THREE.Color('#fff2c8')},uSun:{value:sunDir}},
  vertexShader:`varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 vD;uniform vec3 uZen,uHor,uGlow,uSun;
    void main(){float h=clamp(vD.y,-0.06,1.);
    vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.55,h),.8));
    float s=pow(clamp(dot(normalize(vD),uSun),0.,1.),24.);
    c+=uGlow*s*.8;
    c=mix(c,vec3(.85,.88,.9),smoothstep(0.,-.06,vD.y));
    gl_FragColor=vec4(c,1.);}`
})));
const sun=new THREE.Mesh(new THREE.CircleGeometry(46,32),new THREE.MeshBasicMaterial({color:0xfffbe8,fog:false}));
sun.position.copy(sunDir).multiplyScalar(2000); sun.lookAt(0,0,0); scene.add(sun);
{
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  const gr=g.createRadialGradient(64,64,0,64,64,64);
  gr.addColorStop(0,'rgba(255,250,225,.85)');gr.addColorStop(.5,'rgba(255,245,210,.25)');gr.addColorStop(1,'rgba(255,240,200,0)');
  g.fillStyle=gr;g.fillRect(0,0,128,128);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),
    blending:THREE.AdditiveBlending,depthWrite:false,fog:false,transparent:true,opacity:.7}));
  sp.scale.setScalar(460); sp.position.copy(sunDir).multiplyScalar(1950); scene.add(sp);
}
const clouds=[];
{
  const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');
  for(let i=0;i<22;i++){
    const x=rnd(30,226),y=rnd(35,95),r=rnd(16,44);
    const gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,'rgba(255,255,255,.75)');gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();
  }
  const tex=new THREE.CanvasTexture(c);
  for(let i=0;i<8;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:rnd(.55,.85),depthWrite:false}));
    const a=rnd(Math.PI*2), r=rnd(300,850);
    sp.position.set(Math.cos(a)*r,rnd(160,280),Math.sin(a)*r);
    sp.scale.set(rnd(200,420),rnd(90,170),1);
    scene.add(sp); clouds.push({s:sp,v:rnd(.8,2.2)});
  }
}
scene.add(new THREE.HemisphereLight(0xbdd7ff,0x9a9a86,0.95));
const sunLight=new THREE.DirectionalLight(0xfff1d8,3.0);
sunLight.castShadow=true;
sunLight.shadow.mapSize.set(2048,2048);
const scc=sunLight.shadow.camera; scc.left=-70;scc.right=70;scc.top=70;scc.bottom=-70;scc.near=10;scc.far=450;
sunLight.shadow.bias=-0.0006;
scene.add(sunLight); scene.add(sunLight.target);

/* ================= земля ================= */
const colliders=[];
function paintGround(){
  const PX=2048, W=630, k=PX/W;
  const cv=document.createElement('canvas');cv.width=cv.height=PX;const g=cv.getContext('2d');
  const w2p=v=>(v+W/2)*k;
  g.fillStyle='#26292f'; g.fillRect(0,0,PX,PX);
  const c0=w2p(-HALF),c1=w2p(HALF);
  g.fillStyle='#3c3f46'; g.fillRect(c0,c0,c1-c0,c1-c0);
  for(let i=0;i<6000;i++){
    const x=c0+Math.random()*(c1-c0), y=c0+Math.random()*(c1-c0);
    g.fillStyle=Math.random()<.5?`rgba(255,255,255,${Math.random()*.03})`:`rgba(0,0,0,${Math.random()*.06})`;
    g.fillRect(x,y,2,2);
  }
  for(const key of parks){
    const [i,j]=key.split(',').map(Number);
    const bx=-S+i*CELL+ROAD/2, bz=-S+j*CELL+ROAD/2;
    g.fillStyle='#4f9150'; g.fillRect(w2p(bx),w2p(bz),BLOCK*k,BLOCK*k);
    /* коричневые дорожки в парках (визуал) */
    g.strokeStyle='#8a6a42'; g.lineWidth=3*k;
    g.beginPath();
    g.moveTo(w2p(bx+4),w2p(bz+4));g.lineTo(w2p(bx+BLOCK-4),w2p(bz+BLOCK-4));
    g.moveTo(w2p(bx+BLOCK-4),w2p(bz+4));g.lineTo(w2p(bx+4),w2p(bz+BLOCK-4));
    g.stroke();
    g.strokeRect(w2p(bx+2),w2p(bz+2),(BLOCK-4)*k,(BLOCK-4)*k);
  }
  for(const key of GH){
    const [i,j]=key.split(',').map(Number);
    const bx=-S+i*CELL+ROAD/2, bz=-S+j*CELL+ROAD/2;
    g.fillStyle='#5d564c'; g.fillRect(w2p(bx),w2p(bz),BLOCK*k,BLOCK*k);
    g.strokeStyle='rgba(30,26,20,.55)'; g.lineWidth=1.5;
    for(let q=0;q<6;q++){
      g.beginPath();
      let x=w2p(bx+Math.random()*BLOCK), y=w2p(bz+Math.random()*BLOCK);
      g.moveTo(x,y);
      for(let s2=0;s2<3;s2++){x+=rnd(-24,24);y+=rnd(-24,24);g.lineTo(x,y);}
      g.stroke();
    }
    for(let q=0;q<80;q++){
      g.fillStyle=`rgba(20,16,12,${Math.random()*.25})`;
      g.fillRect(w2p(bx+Math.random()*BLOCK),w2p(bz+Math.random()*BLOCK),rnd(2,5),rnd(2,5));
    }
  }
  g.strokeStyle='rgba(255,255,255,.75)'; g.lineWidth=Math.max(1,.45*k);
  for(let i=0;i<=GRID;i++){ const r=-S+i*CELL;
    for(const o of [-(ROAD/2-0.9),ROAD/2-0.9]){
      const q=w2p(r+o);
      g.beginPath();g.moveTo(q,c0);g.lineTo(q,c1);g.stroke();
      g.beginPath();g.moveTo(c0,q);g.lineTo(c1,q);g.stroke();
    }
  }
  g.strokeStyle='rgba(255,255,255,.85)'; g.lineWidth=Math.max(1.5,.45*k);
  const dash=3,gap=3.5,skip=ROAD/2+2;
  for(let i=0;i<=GRID;i++){ const r=-S+i*CELL;
    for(let a=-HALF+4;a<HALF-4;a+=dash+gap){
      const kI=Math.round((a+S)/CELL), cross=-S+kI*CELL;
      if(Math.abs(a-cross)<skip)continue;
      const a2=Math.min(a+dash,HALF-4);
      g.beginPath();g.moveTo(w2p(a),w2p(r));g.lineTo(w2p(a2),w2p(r));g.stroke();
      g.beginPath();g.moveTo(w2p(r),w2p(a));g.lineTo(w2p(r),w2p(a2));g.stroke();
    }
  }
  g.fillStyle='rgba(245,248,252,.85)';
  const sPx=.75*k, lPx=2.6*k, cnt=Math.floor((ROAD-2)/1.4);
  for(let i=0;i<=GRID;i++)for(let j=0;j<=GRID;j++){
    const rx=-S+i*CELL, rz=-S+j*CELL, off=ROAD/2+1.6;
    for(const side of[-1,1]){
      for(let sN=0;sN<cnt;sN++){
        const t=-ROAD/2+1+sN*1.4;
        g.fillRect(w2p(rx+side*off-1.3),w2p(rz+t),lPx,sPx);
        g.fillRect(w2p(rx+t),w2p(rz+side*off-1.3),sPx,lPx);
      }
    }
  }
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
  return tex;
}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(630,630),
  new THREE.MeshStandardMaterial({map:paintGround(),roughness:.96,metalness:0}));
ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);
{
  const d=new THREE.Object3D(), cc=new THREE.Color();
  const bg=new THREE.BoxGeometry(7.6,1.1,.5); bg.translate(0,.55,0);
  const seg=[];
  for(let x=-HALF+4;x<=HALF-4;x+=8){ seg.push([x,-HALF-1.6,0],[x,HALF+1.6,0]); }
  for(let z=-HALF+4;z<=HALF-4;z+=8){ seg.push([-HALF-1.6,z,Math.PI/2],[HALF+1.6,z,Math.PI/2]); }
  const bm=new THREE.InstancedMesh(bg,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9}),seg.length);
  bm.receiveShadow=true; bm.frustumCulled=false;
  seg.forEach((s,i)=>{
    d.position.set(s[0],0,s[1]); d.rotation.set(0,s[2],0); d.updateMatrix();
    bm.setMatrixAt(i,d.matrix);
    bm.setColorAt(i,cc.set(i%2?'#9aa0a8':'#8a8f98'));
  });
  bm.instanceColor.needsUpdate=true; scene.add(bm);
  /* бордюры карты: коллайдеры только по самому краю */
  for(const s of seg){
    if(s[2]===0)colliders.push({x0:s[0]-3.8,x1:s[0]+3.8,z0:s[1]-0.3,z1:s[1]+0.3});
    else colliders.push({x0:s[0]-0.3,x1:s[0]+0.3,z0:s[1]-3.8,z1:s[1]+3.8});
  }
}
/* ВАЖНО: коллайдеры внутри блоков (здания) есть, но бордюры блоков — УБРАНЫ,
   чтобы машина могла свободно заезжать на тротуар/траву. */

/* ================= здания + гетто ================= */
const buildings=[];
{
  const plGeo=new THREE.BoxGeometry(BLOCK,.22,BLOCK);
  const pl=new THREE.InstancedMesh(plGeo,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95}),GRID*GRID);
  pl.receiveShadow=true; pl.frustumCulled=false;
  const m4=new THREE.Matrix4(), plCol=new THREE.Color(); let pi=0;
  const concr=['#a2a6ad','#9da1a8','#a7aab0'];
  for(let i=0;i<GRID;i++)for(let j=0;j<GRID;j++){
    const key=i+','+j;
    const cx=-S+i*CELL+CELL/2, cz=-S+j*CELL+CELL/2;
    m4.makeTranslation(cx,.11,cz); pl.setMatrixAt(pi,m4);
    plCol.set(key===GARAGE_KEY?'#6a6d72':GH.has(key)?'#575046':parks.has(key)?'#4f9150':concr[Math.floor(R()*3)]);
    pl.setColorAt(pi,plCol); pi++;
  }
  pl.instanceColor.needsUpdate=true; scene.add(pl);

  const side=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92,metalness:.02});
  side.userData.u={uLit:{value:.12},uGlow:{value:.12}};
  side.onBeforeCompile=(sh)=>{
    sh.uniforms.uLit=side.userData.u.uLit;
    sh.uniforms.uGlow=side.userData.u.uGlow;
    sh.vertexShader=sh.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vWpos;\nvarying vec3 vWnrm;')
      .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
        vec4 wpI = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          wpI = instanceMatrix * wpI;
        #endif
        wpI = modelMatrix * wpI;
        vWpos = wpI.xyz;
        vWnrm = normalize(mat3(modelMatrix) * (
          #ifdef USE_INSTANCING
            mat3(instanceMatrix) *
          #endif
          objectNormal));`);
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vWpos; varying vec3 vWnrm;
        uniform float uLit; uniform float uGlow;
        float bhash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }`)
      .replace('#include <map_fragment>',`
        {
          vec3 an = abs(normalize(vWnrm));
          vec2 fuv = (an.x > an.z) ? vWpos.zy : vWpos.xy;
          fuv *= vec2(1.0/3.0, 1.0/3.3);
          vec2 cid = floor(fuv);
          vec2 cuv = fract(fuv);
          float win = step(0.16,cuv.x)*(1.0-step(0.84,cuv.x))*step(0.22,cuv.y)*(1.0-step(0.82,cuv.y));
          vec3 glassC = mix(vec3(0.30,0.42,0.55), vec3(0.58,0.70,0.82), bhash(cid+7.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, glassC, win);
          diffuseColor.rgb *= 1.0 - 0.12*step(cuv.y,0.13);
        }`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        {
          vec3 an = abs(normalize(vWnrm));
          vec2 fuv = (an.x > an.z) ? vWpos.zy : vWpos.xy;
          fuv *= vec2(1.0/3.0, 1.0/3.3);
          vec2 cid = floor(fuv);
          vec2 cuv = fract(fuv);
          float win = step(0.16,cuv.x)*(1.0-step(0.84,cuv.x))*step(0.22,cuv.y)*(1.0-step(0.82,cuv.y));
          float rr = bhash(cid);
          float lit = step(rr,uLit)*win;
          vec3 wc = mix(vec3(1.0,0.72,0.42), vec3(0.8,0.88,1.0), step(0.75,fract(rr*5.7)));
          totalEmissiveRadiance += wc*lit*uGlow;
        }`);
  };
  const roof=new THREE.MeshStandardMaterial({color:0x8a8d92,roughness:1});
  const geo=new THREE.BoxGeometry(1,1,1); geo.translate(0,.5,0);
  const buildingList=[];
  for(let i=0;i<GRID;i++)for(let j=0;j<GRID;j++){
    const key=i+','+j;
    if(parks.has(key)||key===GARAGE_KEY||GH.has(key))continue;
    const cx=-S+i*CELL+CELL/2, cz=-S+j*CELL+CELL/2;
    const cF=1.3-1.05*Math.min(1,Math.hypot(cx,cz)/(S*1.2));
    const r=R(), lots=[];
    if(r<0.18){
      const sz=18+R()*12;
      lots.push({x:cx+(R()*2-1)*6,z:cz+(R()*2-1)*6,sx:sz,sz:sz,h:(38+R()*42)*cF});
    }else if(r<0.55){
      for(const qx of[-1,1])for(const qz of[-1,1])
        lots.push({x:cx+qx*13,z:cz+qz*13,sx:13+R()*9,sz:13+R()*9,h:(9+R()*26)*cF});
    }else{
      const vert=R()<.5;
      for(const q of[-1,1])lots.push(vert
        ?{x:cx+q*13,z:cz,sx:20+R()*4,sz:30+R()*12,h:(12+R()*30)*cF}
        :{x:cx,z:cz+q*13,sx:30+R()*12,sz:20+R()*4,h:(12+R()*30)*cF});
    }
    for(const l of lots){ l.h=Math.max(7,l.h); l.ghetto=false; buildingList.push(l);
      colliders.push({x0:l.x-l.sx/2,x1:l.x+l.sx/2,z0:l.z-l.sz/2,z1:l.z+l.sz/2}); }
  }
  const rust=['#6a4a3a','#5a5a52','#7a5a42','#4a4a44','#8a6a52','#5f4636'];
  const ghHouses=[];
  for(const key of GH){
    const [i,j]=key.split(',').map(Number);
    const cx=-S+i*CELL+CELL/2, cz=-S+j*CELL+CELL/2;
    for(const qx of[-1,1])for(const qz of[-1,1]){
      if(R()<0.2)continue;
      const h={x:cx+qx*13+R()*4-2,z:cz+qz*13+R()*4-2,
        sx:9+R()*6,sz:8+R()*5,h:3.6+R()*3.6,rot:(R()-.5)*.14,
        col:rust[Math.floor(R()*rust.length)],ghetto:true};
      buildingList.push(h); ghHouses.push(h);
      colliders.push({x0:h.x-h.sx/2-.2,x1:h.x+h.sx/2+.2,z0:h.z-h.sz/2-.2,z1:h.z+h.sz/2+.2});
    }
  }
  const mesh=new THREE.InstancedMesh(geo,[side,side,roof,roof,side,side],buildingList.length);
  mesh.castShadow=true; mesh.receiveShadow=true; mesh.frustumCulled=false;
  const tints=['#b8b2a6','#c8c0b0','#a8b0bc','#b6a894','#98a4a0','#c0b8a8','#a09890','#b0a0a0','#b07862'];
  const q=new THREE.Quaternion(), v=new THREE.Vector3(), p=new THREE.Vector3(), e=new THREE.Euler();
  const buildCol=new THREE.Color();
  buildingList.forEach((b,idx)=>{
    p.set(b.x,0,b.z);
    if(b.ghetto){ e.set(0,b.rot,0); q.setFromEuler(e); v.set(b.sx,b.h,b.sz);
      mesh.setMatrixAt(idx,new THREE.Matrix4().compose(p,q,v));
      mesh.setColorAt(idx,buildCol.set(b.col));
    }else{ v.set(b.sx,b.h,b.sz);
      mesh.setMatrixAt(idx,new THREE.Matrix4().compose(p,q,v));
      mesh.setColorAt(idx,buildCol.set(tints[Math.floor(R()*tints.length)]));
    }
    buildings.push(b);
  });
  mesh.instanceColor.needsUpdate=true; scene.add(mesh);

  /* граффити гетто */
  const gc=document.createElement('canvas');gc.width=256;gc.height=128;const gg=gc.getContext('2d');
  gg.clearRect(0,0,256,128);
  const gcols=['#ff5040','#35e0ff','#ffd23f','#c05fff','#7dff8a'];
  for(let i=0;i<5;i++){
    gg.strokeStyle=gcols[i]; gg.lineWidth=rnd(6,14); gg.lineCap='round';
    gg.beginPath();
    let x=rnd(20,80),y=rnd(40,100); gg.moveTo(x,y);
    for(let s2=0;s2<4;s2++){x+=rnd(20,50);y+=rnd(-30,30);gg.lineTo(x,y);}
    gg.stroke();
  }
  gg.fillStyle='rgba(255,255,255,.85)'; gg.font='bold 34px Rubik, sans-serif';
  gg.fillText('НЕТ ВЫХОДА',60,70);
  const gTex=new THREE.CanvasTexture(gc); gTex.colorSpace=THREE.SRGBColorSpace;
  const gMat=new THREE.MeshBasicMaterial({map:gTex,transparent:true});
  for(let i=0;i<Math.min(8,ghHouses.length);i++){
    const h=ghHouses[i];
    const m=new THREE.Mesh(new THREE.PlaneGeometry(h.sx*.8,h.h*.5),gMat);
    m.position.set(h.x,.22+h.h*.55,h.z+h.sz/2+.06); scene.add(m);
  }
  const barG=new THREE.CylinderGeometry(.42,.42,1.05,10); barG.translate(0,.52,0);
  const barN=Math.min(14,Math.max(1,ghHouses.length));
  const barM=new THREE.InstancedMesh(barG,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.8}),barN);
  barM.castShadow=true; barM.frustumCulled=false;
  const bcols=['#7a4a3a','#4a5a6a','#5a6a4a','#6a6a6a'];
  const dd=new THREE.Object3D(); const bcc=new THREE.Color();
  for(let i=0;i<barN;i++){
    const h=ghHouses[i%ghHouses.length];
    dd.position.set(h.x+rnd(-8,8),.22,h.z+rnd(-7,7)); dd.rotation.set(rnd(-.1,.1),rnd(7),rnd(-.1,.1)); dd.updateMatrix();
    barM.setMatrixAt(i,dd.matrix); barM.setColorAt(i,bcc.set(bcols[i%4]));
  }
  barM.instanceColor.needsUpdate=true; scene.add(barM);
  const bagG=new THREE.IcosahedronGeometry(.5,0);
  const bagN=Math.min(16,Math.max(1,ghHouses.length));
  const bags=new THREE.InstancedMesh(bagG,new THREE.MeshStandardMaterial({color:0x20261e,roughness:1}),bagN);
  bags.castShadow=true; bags.frustumCulled=false;
  for(let i=0;i<bagN;i++){
    const h=ghHouses[(i*3)%ghHouses.length];
    dd.position.set(h.x+rnd(-9,9),.22+.3,h.z+rnd(-8,8));
    dd.rotation.set(rnd(7),rnd(7),0); dd.scale.setScalar(rnd(.7,1.3)); dd.updateMatrix();
    bags.setMatrixAt(i,dd.matrix);
  }
  scene.add(bags);
}
const beacons=[];
[...buildings].filter(b=>!b.ghetto).sort((a,b)=>b.h-a.h).slice(0,4).forEach(b=>{
  const m=new THREE.Mesh(new THREE.SphereGeometry(.7,10,8),
    new THREE.MeshStandardMaterial({color:0xff3b30,emissive:0xff3b30,emissiveIntensity:1,transparent:true}));
  m.position.set(b.x,b.h+1.3,b.z); m.userData.ph=rnd(Math.PI*2); scene.add(m); beacons.push(m);
});

/* ================= ГАРАЖИ ================= */
const garageSlots=[];
let sparkSpr=null;
{
  const closed=new Set([1,4,8,10]);
  for(let r=0;r<2;r++)for(let n=0;n<6;n++){
    const dz=r===0?-1:1, idx=r*6+n;
    garageSlots.push({x:garC.x-17.5+n*7,z:garC.z+dz*14,dz,closed:closed.has(idx)});
  }
  const n=garageSlots.length;
  const backG=new THREE.BoxGeometry(6.6,3.2,.4); backG.translate(0,1.6,0);
  const sideG=new THREE.BoxGeometry(.4,3.2,6); sideG.translate(0,1.6,0);
  const roofG=new THREE.BoxGeometry(7,.3,6.8);
  const gateG=new THREE.BoxGeometry(6.2,2.6,.25); gateG.translate(0,1.3,0);
  const darkG=new THREE.BoxGeometry(6.2,.06,5.4);
  const wallM=new THREE.MeshStandardMaterial({color:0x9a9da4,roughness:.9});
  const roofM=new THREE.MeshStandardMaterial({color:0x6a6d72,roughness:.85});
  const gateM=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.5,metalness:.4});
  const darkM=new THREE.MeshStandardMaterial({color:0x14161a,roughness:1});
  const back=new THREE.InstancedMesh(backG,wallM,n);
  const sides=new THREE.InstancedMesh(sideG,wallM,n*2);
  const roofs=new THREE.InstancedMesh(roofG,roofM,n);
  const gates=new THREE.InstancedMesh(gateG,gateM,[...closed].length);
  const darks=new THREE.InstancedMesh(darkG,darkM,n);
  [back,sides,roofs,gates,darks].forEach(m=>{m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;scene.add(m);});
  const d=new THREE.Object3D(), cc=new THREE.Color();
  const gateCols=['#8a8f98','#7a4a3a','#4a6a8a','#5a7a5a'];
  let gi=0;
  const box=(cx,cz,hw,hd)=>colliders.push({x0:cx-hw,x1:cx+hw,z0:cz-hd,z1:cz+hd});
  garageSlots.forEach((s,i)=>{
    d.rotation.set(0,0,0);
    d.position.set(s.x,.22,s.z-s.dz*2.8); d.updateMatrix(); back.setMatrixAt(i,d.matrix);
    d.position.set(s.x-3.1,.22,s.z); d.updateMatrix(); sides.setMatrixAt(i*2,d.matrix);
    d.position.set(s.x+3.1,.22,s.z); d.updateMatrix(); sides.setMatrixAt(i*2+1,d.matrix);
    d.position.set(s.x,.22+3.2,s.z); d.updateMatrix(); roofs.setMatrixAt(i,d.matrix);
    d.position.set(s.x,.25,s.z-s.dz*.3); d.updateMatrix(); darks.setMatrixAt(i,d.matrix);
    if(s.closed){
      d.position.set(s.x,.22,s.z+s.dz*2.9); d.updateMatrix();
      gates.setMatrixAt(gi,d.matrix);
      gates.setColorAt(gi,cc.set(gateCols[gi%4])); gi++;
      box(s.x,s.z+s.dz*2.9,3.1,.25);
    }
    box(s.x,s.z-s.dz*2.8,3.3,.3);
    box(s.x-3.1,s.z,.3,3);
    box(s.x+3.1,s.z,.3,3);
  });
  gates.instanceColor.needsUpdate=true;
  const rep=new THREE.Group();
  const rbM=new THREE.MeshStandardMaterial({color:0x5a616a,roughness:.6,metalness:.4});
  const rb=new THREE.Mesh(new THREE.BoxGeometry(1.85,.55,4.2),rbM);rb.position.y=.55;rb.castShadow=true;rep.add(rb);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(1.55,.5,2.1),new THREE.MeshStandardMaterial({color:0x18202c,roughness:.3}));
  cab.position.set(0,1.05,-.25);rep.add(cab);
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.6,.06,1.2),rbM);hood.position.set(0,1.15,1.5);hood.rotation.x=-.7;rep.add(hood);
  const wg=new THREE.CylinderGeometry(.32,.32,.26,10);wg.rotateZ(Math.PI/2);
  [[.85,1.42],[-.85,1.42],[.85,-1.42],[-.85,-1.42]].forEach(o=>{
    const w=new THREE.Mesh(wg,new THREE.MeshStandardMaterial({color:0x111216}));w.position.set(o[0],.32,o[1]);rep.add(w);});
  rep.position.set(garC.x+7,0,garC.z);rep.rotation.y=Math.PI/2;scene.add(rep);
  colliders.push({x0:garC.x+5.6,x1:garC.x+8.4,z0:garC.z-2.4,z1:garC.z+2.4});
  {
    const c2=document.createElement('canvas');c2.width=c2.height=64;const g2=c2.getContext('2d');
    const gr2=g2.createRadialGradient(32,32,0,32,32,30);
    gr2.addColorStop(0,'rgba(255,240,170,1)');gr2.addColorStop(1,'rgba(255,140,40,0)');
    g2.fillStyle=gr2;g2.fillRect(0,0,64,64);
    sparkSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c2),transparent:true,opacity:0,
      blending:THREE.AdditiveBlending,depthWrite:false}));
    sparkSpr.scale.setScalar(.6);sparkSpr.position.set(garC.x+7,1.1,garC.z+1.6);scene.add(sparkSpr);
  }
}

/* ================= ПАРК ================= */
const treeSpots=[], firSpots=[];
const benchList=[], lampSpots=[], hedgeList=[], flowerClusters=[];
let fountainPts=null, fountData=null, fountTop=0, fountCenter=null;
function makeParkTex(theme){
  const cv=document.createElement('canvas');cv.width=cv.height=512;const g=cv.getContext('2d');
  const k=512/56, c=v=>256+v*k;
  g.fillStyle='#4f9150'; g.fillRect(0,0,512,512);
  g.fillStyle='rgba(255,255,255,.05)';
  for(let i=0;i<7;i++)g.fillRect(0,i*8*k,512,4*k);
  for(let i=0;i<1600;i++){
    g.fillStyle=`rgba(10,${50+Math.random()*40|0},15,${Math.random()*.13})`;
    g.fillRect(Math.random()*512,Math.random()*512,2,2);
  }
  const sand='#cdbd97', edge='rgba(110,92,62,.55)';
  g.strokeStyle=sand; g.lineWidth=3*k;
  g.strokeRect(c(-23.5),c(-23.5),47*k,47*k);
  g.fillStyle=sand;
  g.fillRect(c(-1.5),0,3*k,512); g.fillRect(0,c(-1.5),512,3*k);
  g.strokeStyle=edge; g.lineWidth=1.2;
  g.strokeRect(c(-25),c(-25),50*k,50*k); g.strokeRect(c(-22),c(-22),44*k,44*k);
  if(theme==='pond'){ g.fillStyle='#2e5d5a'; g.beginPath(); g.arc(256,256,10.5*k,0,7); g.fill(); }
  if(theme==='plaza'){ g.fillStyle=sand; g.beginPath(); g.arc(256,256,8*k,0,7); g.fill();
    g.strokeStyle=edge; g.beginPath(); g.arc(256,256,8*k,0,7); g.stroke(); }
  if(theme==='garden'){ g.fillStyle='#5a4632';
    for(const sx of[-1,1])for(const sz of[-1,1]){g.beginPath();g.arc(c(sx*10),c(sz*10),3.4*k,0,7);g.fill();} }
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8;
  return tex;
}
const parkTexes={pond:makeParkTex('pond'),plaza:makeParkTex('plaza'),
                 lawn:makeParkTex('lawn'),garden:makeParkTex('garden')};
function addParkTrees(cx,cz,theme){
  const obsR=theme==='pond'?13:theme==='plaza'?9:theme==='garden'?6.5:0;
  const n=theme==='lawn'?15:theme==='pond'?8:7;
  let placed=0,tries=0;
  while(placed<n&&tries<240){tries++;
    const lx=rnd(-20,20),lz=rnd(-20,20);
    if(Math.abs(lx)<2.4||Math.abs(lz)<2.4)continue;
    const mx=Math.max(Math.abs(lx),Math.abs(lz));
    if(mx>20.5&&mx<26.5)continue;
    if(Math.hypot(lx,lz)<obsR)continue;
    const s=rnd(.8,1.5);
    if(placed%4===3)firSpots.push([cx+lx,cz+lz,s]); else treeSpots.push([cx+lx,cz+lz,s]);
    placed++;
  }
}
function decorateParkBlock(cx,cz,theme){
  benchList.push({x:cx,z:cz-23.5,yaw:0},{x:cx,z:cz+23.5,yaw:Math.PI},
                 {x:cx-23.5,z:cz,yaw:Math.PI/2},{x:cx+23.5,z:cz,yaw:-Math.PI/2});
  for(const sx of[-1,1])for(const sz of[-1,1])lampSpots.push([cx+sx*23.5,cz+sz*23.5]);
  if(theme==='garden'){
    for(const sx of[-1,1])for(const sz of[-1,1])
      flowerClusters.push({x:cx+sx*10,z:cz+sz*10,r:3.4,n:26});
    hedgeList.push({x:cx-26,z:cz,yaw:Math.PI/2},{x:cx+26,z:cz,yaw:Math.PI/2});
  }
  if(theme==='lawn'){
    hedgeList.push({x:cx,z:cz-26,yaw:0},{x:cx,z:cz+26,yaw:0});
    flowerClusters.push({x:cx-12,z:cz-12,r:2.2,n:14},{x:cx+12,z:cz+12,r:2.2,n:14});
  }
  if(theme==='pond')
    flowerClusters.push({x:cx+16,z:cz+16,r:2.4,n:16},{x:cx-16,z:cz-16,r:2.4,n:16});
  if(theme==='plaza')
    for(const sx of[-1,1])for(const sz of[-1,1])
      flowerClusters.push({x:cx+sx*13,z:cz+sz*13,r:2.2,n:14});
}
for(const key of parks){
  if(!parkTheme[key])continue;
  const [i,j]=key.split(',').map(Number);
  decorateParkBlock(bC(i),bC(j),parkTheme[key]);
  addParkTrees(bC(i),bC(j),parkTheme[key]);
}
for(const key of parks){
  if(parkTheme[key])continue;
  const [i,j]=key.split(',').map(Number);
  for(let t=0;t<12;t++)treeSpots.push([bC(i)+rnd(-21,21),bC(j)+rnd(-21,21),rnd(.8,1.3)]);
}
{
  const plG=new THREE.PlaneGeometry(56,56);
  for(const key of parks){
    if(!parkTheme[key])continue;
    const [i,j]=key.split(',').map(Number);
    const m=new THREE.Mesh(plG,new THREE.MeshStandardMaterial({map:parkTexes[parkTheme[key]],roughness:.95}));
    m.rotation.x=-Math.PI/2; m.position.set(bC(i),.24,bC(j)); m.receiveShadow=true; scene.add(m);
  }
  const pcx=bC(2), pcz=bC(3);
  const water=new THREE.Mesh(new THREE.CircleGeometry(10,36),
    new THREE.MeshPhongMaterial({color:0x2f6fa8,shininess:180,specular:0xffffff}));
  water.rotation.x=-Math.PI/2; water.position.set(pcx,.28,pcz); scene.add(water);
  const rim=new THREE.Mesh(new THREE.RingGeometry(10,11.4,36),
    new THREE.MeshStandardMaterial({color:0x9aa0a8,roughness:.9}));
  rim.rotation.x=-Math.PI/2; rim.position.set(pcx,.30,pcz); rim.receiveShadow=true; scene.add(rim);
  colliders.push({x0:pcx-11.5,x1:pcx+11.5,z0:pcz-11.5,z1:pcz+11.5});
  const stone=new THREE.MeshStandardMaterial({color:0xb9bec6,roughness:.8});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.9,.9,18),stone);
  base.position.set(pcx,.24+.45,pcz); base.castShadow=true; scene.add(base);
  const colm=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,1.5,10),stone);
  colm.position.set(pcx,.24+1.65+.75,pcz); scene.add(colm);
  const bowl=new THREE.Mesh(new THREE.CylinderGeometry(.65,.35,.25,12),stone);
  bowl.position.set(pcx,.24+2.4+.12,pcz); scene.add(bowl);
  fountTop=.24+2.75; fountCenter={x:pcx,z:pcz};
  const FN=130; fountData={a:[],rs:[],ph:[],sp:[]};
  for(let i=0;i<FN;i++){
    fountData.a.push(rnd(Math.PI*2)); fountData.rs.push(rnd(.9,1.9));
    fountData.ph.push(Math.random()); fountData.sp.push(rnd(.7,1.1));
  }
  const fg=new THREE.BufferGeometry();
  fg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(FN*3),3));
  fountainPts=new THREE.Points(fg,new THREE.PointsMaterial({color:0xdff0ff,size:.13,transparent:true,opacity:.9}));
  fountainPts.frustumCulled=false; scene.add(fountainPts);
  const gcx=bC(3), gcz=bC(3);
  const wood=new THREE.MeshStandardMaterial({color:0xb9a184,roughness:.8});
  const white=new THREE.MeshStandardMaterial({color:0xf2efe6,roughness:.7});
  const roofM2=new THREE.MeshStandardMaterial({color:0x9a4a38,roughness:.6});
  const floor=new THREE.Mesh(new THREE.CylinderGeometry(5,5.2,.3,20),wood);
  floor.position.set(gcx,.24+.15,gcz); floor.receiveShadow=true; floor.castShadow=true; scene.add(floor);
  for(let k2=0;k2<6;k2++){
    const a=k2/6*Math.PI*2;
    const p=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,2.6,8),white);
    p.position.set(gcx+Math.cos(a)*4,.24+.3+1.3,gcz+Math.sin(a)*4); p.castShadow=true; scene.add(p);
  }
  const roof=new THREE.Mesh(new THREE.ConeGeometry(5.6,1.9,20),roofM2);
  roof.position.set(gcx,.24+.3+2.6+.95,gcz); roof.castShadow=true; scene.add(roof);
  for(let k2=0;k2<4;k2++){
    const a=k2*Math.PI/2+Math.PI/4;
    benchList.push({x:gcx+Math.cos(a)*8.5,z:gcz+Math.sin(a)*8.5,
      yaw:Math.atan2(-Math.cos(a),-Math.sin(a))});
  }
  const scx=bC(2), scz=bC(5);
  const bronze=new THREE.MeshStandardMaterial({color:0x8a734a,roughness:.35,metalness:.8});
  const ped=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.7,1.8),stone);
  ped.position.set(scx,.24+.85,scz); ped.castShadow=true; scene.add(ped);
  const body=new THREE.Mesh(new THREE.BoxGeometry(.75,1.5,.5),bronze);
  body.position.set(scx,.24+1.7+.75,scz); body.castShadow=true; scene.add(body);
  colliders.push({x0:scx-1.4,x1:scx+1.4,z0:scz-1.4,z1:scz+1.4});
  for(let k2=0;k2<8;k2++){
    const a=k2/8*Math.PI*2;
    hedgeList.push({x:scx+Math.cos(a)*4.5,z:scz+Math.sin(a)*4.5,
      yaw:Math.atan2(-Math.sin(a),Math.cos(a))});
    flowerClusters.push({x:scx+Math.cos(a)*6.4,z:scz+Math.sin(a)*6.4,r:1.1,n:8});
  }
}
function updateFountain(){
  if(!fountainPts)return;
  const pos=fountainPts.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const tau=((elapsed*fountData.sp[i])+fountData.ph[i])%1;
    const r=tau*fountData.rs[i];
    pos.array[i*3]=fountCenter.x+Math.cos(fountData.a[i])*r;
    pos.array[i*3+1]=fountTop+4*1.35*tau*(1-tau)-tau*1.0;
    pos.array[i*3+2]=fountCenter.z+Math.sin(fountData.a[i])*r;
  }
  pos.needsUpdate=true;
}
let benchSeatM,benchBackM,benchLegsM;
const dBench=new THREE.Object3D();
{
  const seatG=new THREE.BoxGeometry(1.7,.09,.48);
  const backG=new THREE.BoxGeometry(1.7,.45,.07);
  const legG=new THREE.BoxGeometry(.09,.45,.42);
  const wood=new THREE.MeshStandardMaterial({color:0x9a7748,roughness:.8});
  const metal=new THREE.MeshStandardMaterial({color:0x3a3d42,roughness:.6,metalness:.5});
  const n=benchList.length;
  benchSeatM=new THREE.InstancedMesh(seatG,wood,n);
  benchBackM=new THREE.InstancedMesh(backG,wood,n);
  benchLegsM=new THREE.InstancedMesh(legG,metal,n*2);
  benchSeatM.castShadow=benchBackM.castShadow=true;
  [benchSeatM,benchBackM,benchLegsM].forEach(m=>{m.frustumCulled=false;scene.add(m);});
  benchList.forEach((b,i)=>writeBench(i));
}
function writeBench(i){
  const b=benchList[i];
  dBench.rotation.set(0,b.yaw,0); dBench.position.set(b.x,sidewalkY(b.x,b.z)+.45,b.z); dBench.updateMatrix();
  benchSeatM.setMatrixAt(i,dBench.matrix);
  const mb=new THREE.Matrix4().makeTranslation(b.x,sidewalkY(b.x,b.z)+.45,b.z)
    .multiply(new THREE.Matrix4().makeRotationY(b.yaw))
    .multiply(new THREE.Matrix4().makeTranslation(0,.36,-.22))
    .multiply(new THREE.Matrix4().makeRotationX(-.12));
  benchBackM.setMatrixAt(i,mb);
  for(const [lx,li] of [[.7,0],[-.7,1]]){
    const ml=new THREE.Matrix4().makeTranslation(b.x,sidewalkY(b.x,b.z)+.45,b.z)
      .multiply(new THREE.Matrix4().makeRotationY(b.yaw))
      .multiply(new THREE.Matrix4().makeTranslation(lx,-.225,0));
    benchLegsM.setMatrixAt(i*2+li,ml);
  }
  benchSeatM.instanceMatrix.needsUpdate=true;
  benchBackM.instanceMatrix.needsUpdate=true;
  benchLegsM.instanceMatrix.needsUpdate=true;
}
{
  const n=lampSpots.length, m4=new THREE.Matrix4();
  const poleG=new THREE.CylinderGeometry(.05,.07,3,6); poleG.translate(0,1.5,0);
  const pole=new THREE.InstancedMesh(poleG,new THREE.MeshStandardMaterial({color:0x2f333b,roughness:.6,metalness:.5}),n);
  const globe=new THREE.InstancedMesh(new THREE.SphereGeometry(.22,10,8),
    new THREE.MeshStandardMaterial({color:0xfff6dc,emissive:0xffdf9e,emissiveIntensity:.5,roughness:.4}),n);
  pole.frustumCulled=globe.frustumCulled=false;
  lampSpots.forEach((s,i)=>{
    m4.makeTranslation(s[0],sidewalkY(s[0],s[1]),s[1]); pole.setMatrixAt(i,m4);
    m4.makeTranslation(s[0],sidewalkY(s[0],s[1])+3.05,s[1]); globe.setMatrixAt(i,m4);
  });
  scene.add(pole,globe);
}
{
  const n=hedgeList.length;
  const hg=new THREE.BoxGeometry(1.9,.75,.75);
  const hm=new THREE.InstancedMesh(hg,new THREE.MeshStandardMaterial({color:0x2c5a33,roughness:1}),n);
  hm.castShadow=true; hm.frustumCulled=false;
  const d=new THREE.Object3D();
  hedgeList.forEach((h,i)=>{
    d.position.set(h.x,sidewalkY(h.x,h.z)+.375,h.z); d.rotation.set(0,h.yaw,0); d.updateMatrix();
    hm.setMatrixAt(i,d.matrix);
  });
  scene.add(hm);
}
{
  const pts=[];
  const cols=['#ff4d5e','#ffd23f','#ff8fb2','#f5f5f0','#c05fff','#ff7a2f'];
  for(const c of flowerClusters)
    for(let i=0;i<c.n;i++){
      const a=rnd(Math.PI*2), r=Math.sqrt(Math.random())*c.r;
      pts.push([c.x+Math.cos(a)*r,c.z+Math.sin(a)*r,rnd(.8,1.4),cols[Math.floor(Math.random()*cols.length)]]);
    }
  const fg=new THREE.SphereGeometry(.12,6,5);
  const fm=new THREE.InstancedMesh(fg,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.7}),pts.length);
  fm.frustumCulled=false;
  const d=new THREE.Object3D(), cc=new THREE.Color();
  pts.forEach((p,i)=>{
    d.position.set(p[0],sidewalkY(p[0],p[1])+.12*p[2],p[1]); d.scale.setScalar(p[2]); d.updateMatrix();
    fm.setMatrixAt(i,d.matrix); fm.setColorAt(i,cc.set(p[3]));
  });
  fm.instanceColor.needsUpdate=true; scene.add(fm);
}
{
  const trunkG=new THREE.CylinderGeometry(.16,.24,1.7,6); trunkG.translate(0,.85,0);
  const crownG=new THREE.IcosahedronGeometry(1.5,0);
  const trunk=new THREE.InstancedMesh(trunkG,new THREE.MeshStandardMaterial({color:0x5a4632,roughness:1}),treeSpots.length);
  const crown=new THREE.InstancedMesh(crownG,new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),treeSpots.length);
  crown.castShadow=true; trunk.frustumCulled=crown.frustumCulled=false;
  const m4=new THREE.Matrix4(),c=new THREE.Color();
  const greens=['#3d7a3d','#2e6b33','#4a8a45'];
  treeSpots.forEach((s,idx)=>{
    m4.makeTranslation(s[0],sidewalkY(s[0],s[1]),s[1]); trunk.setMatrixAt(idx,m4);
    m4.compose(new THREE.Vector3(s[0],sidewalkY(s[0],s[1])+2.4*s[2],s[1]),new THREE.Quaternion(),new THREE.Vector3().setScalar(s[2]));
    crown.setMatrixAt(idx,m4);
    crown.setColorAt(idx,c.set(greens[idx%3]));
  });
  crown.instanceColor.needsUpdate=true; scene.add(trunk,crown);
  if(firSpots.length){
    const ftG=new THREE.CylinderGeometry(.13,.2,1.4,6); ftG.translate(0,.7,0);
    const fcG=new THREE.ConeGeometry(1.15,3.6,8); fcG.translate(0,2.9,0);
    const ft=new THREE.InstancedMesh(ftG,new THREE.MeshStandardMaterial({color:0x4a3a28,roughness:1}),firSpots.length);
    const fc=new THREE.InstancedMesh(fcG,new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),firSpots.length);
    fc.castShadow=true; ft.frustumCulled=fc.frustumCulled=false;
    const firG=['#1e4a2c','#245535','#1a4028'];
    firSpots.forEach((s,idx)=>{
      m4.compose(new THREE.Vector3(s[0],sidewalkY(s[0],s[1]),s[1]),new THREE.Quaternion(),new THREE.Vector3().setScalar(s[2]));
      ft.setMatrixAt(idx,m4); fc.setMatrixAt(idx,m4);
      fc.setColorAt(idx,c.set(firG[idx%3]));
    });
    fc.instanceColor.needsUpdate=true; scene.add(ft,fc);
  }
}

/* ================= машины (обычные) ================= */
function buildCar(paint){
  const g=new THREE.Group(), tilt=new THREE.Group(); g.add(tilt);
  const bodyM=new THREE.MeshStandardMaterial({color:paint,roughness:.3,metalness:.6});
  const dark=new THREE.MeshStandardMaterial({color:0x14161c,roughness:.6,metalness:.3});
  const glass=new THREE.MeshStandardMaterial({color:0x11182a,roughness:.12,metalness:.7});
  const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;tilt.add(m);return m;};
  add(new THREE.BoxGeometry(1.9,.5,4.4),bodyM,0,.55,0);
  add(new THREE.BoxGeometry(1.72,.34,1.25),bodyM,0,.92,1.35);
  add(new THREE.BoxGeometry(1.55,.52,2.1),glass,0,1.02,-.35);
  add(new THREE.BoxGeometry(1.6,.14,.55),bodyM,0,1.02,-1.55);
  add(new THREE.BoxGeometry(2,.3,.32),dark,0,.36,2.22);
  add(new THREE.BoxGeometry(2,.3,.32),dark,0,.36,-2.22);
  add(new THREE.BoxGeometry(1.7,.1,.5),dark,0,1.08,-2.05);
  const headM=new THREE.MeshStandardMaterial({color:0xfff2cc,emissive:0xffe9b0,emissiveIntensity:.4});
  const tailM=new THREE.MeshStandardMaterial({color:0x551111,emissive:0xff2a1a,emissiveIntensity:.9});
  add(new THREE.BoxGeometry(.44,.16,.08),headM,.6,.7,2.21);
  add(new THREE.BoxGeometry(.44,.16,.08),headM,-.6,.7,2.21);
  add(new THREE.BoxGeometry(.5,.14,.08),tailM,.62,.72,-2.21);
  add(new THREE.BoxGeometry(.5,.14,.08),tailM,-.62,.72,-2.21);
  const wG=new THREE.CylinderGeometry(.38,.38,.34,16); wG.rotateZ(Math.PI/2);
  const hubG=new THREE.CylinderGeometry(.17,.17,.36,10); hubG.rotateZ(Math.PI/2);
  const wM=new THREE.MeshStandardMaterial({color:0x0d0d11,roughness:.85});
  const hubM=new THREE.MeshStandardMaterial({color:0xb9bfc9,roughness:.35,metalness:.85});
  const wheels=[];
  [[.83,1.42],[-.83,1.42],[.83,-1.42],[-.83,-1.42]].forEach(([x,z])=>{
    const steerG=new THREE.Group(); steerG.position.set(x,.38,z);
    const spinG=new THREE.Group();
    const t=new THREE.Mesh(wG,wM); t.castShadow=true;
    spinG.add(t,new THREE.Mesh(hubG,hubM));
    steerG.add(spinG); g.add(steerG);
    wheels.push({steer:steerG,spin:spinG,front:z>0});
  });
  return {group:g,tilt,wheels,headM,tailM,bodyM};
}

/* ===== УНИКАЛЬНАЯ ГЕТТО-МАШИНА: низкопрофильный угловатый монстр ===== */
function buildGhettoCar(paint){
  const g=new THREE.Group(), tilt=new THREE.Group(); g.add(tilt);
  /* ржавый, матовый, с потёртостями */
  const bodyM=new THREE.MeshStandardMaterial({color:paint,roughness:.95,metalness:.08});
  const rust=new THREE.MeshStandardMaterial({color:0x4a2818,roughness:1,metalness:0});
  const dark=new THREE.MeshStandardMaterial({color:0x0a0a0d,roughness:.9,metalness:.1});
  const glass=new THREE.MeshStandardMaterial({color:0x221814,roughness:.2,metalness:.7,transparent:true,opacity:.7});
  const chrome=new THREE.MeshStandardMaterial({color:0x888888,roughness:.3,metalness:.9});
  const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;tilt.add(m);return m;};
  /* низкий плоский корпус */
  add(new THREE.BoxGeometry(2.05,.32,4.6),bodyM,0,.42,0);
  /* клиновидный капот */
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.9,.22,1.8),bodyM);
  hood.position.set(0,.68,1.35); hood.rotation.x=-.28; hood.castShadow=true; tilt.add(hood);
  /* низкая кабина, сдвинута назад */
  add(new THREE.BoxGeometry(1.75,.46,1.6),bodyM,0,.78,-.4);
  /* стёкла (тонкие, наклонные) */
  const windshield=new THREE.Mesh(new THREE.BoxGeometry(1.55,.4,0.08),glass);
  windshield.position.set(0,.96,.38); windshield.rotation.x=-.55; windshield.castShadow=true; tilt.add(windshield);
  const rearWin=new THREE.Mesh(new THREE.BoxGeometry(1.45,.32,0.08),glass);
  rearWin.position.set(0,.88,-1.15); rearWin.rotation.x=.38; rearWin.castShadow=true; tilt.add(rearWin);
  /* ржавые пятна */
  for(let i=0;i<6;i++){
    const rs=rnd(.3,.7);
    const p=add(new THREE.CircleGeometry(rs,8),rust,(rnd(-.9,.9)),.5+rnd(0,.2),rnd(-2,2));
    p.rotation.x=-Math.PI/2;
  }
  /* СПОЙЛЕР */
  const spoiler=new THREE.Mesh(new THREE.BoxGeometry(2.1,.06,.4),chrome);
  spoiler.position.set(0,1.2,-2.15); spoiler.castShadow=true; tilt.add(spoiler);
  const spL=new THREE.Mesh(new THREE.BoxGeometry(.08,.28,.08),chrome);
  spL.position.set(-.9,1.04,-2.15); tilt.add(spL);
  const spR=spL.clone(); spR.position.x=.9; tilt.add(spR);
  /* воздухозаборник на крыше */
  add(new THREE.BoxGeometry(.5,.14,.6),dark,0,1.02,-.4);
  /* ржавые бамперы */
  add(new THREE.BoxGeometry(2.1,.2,.28),rust,0,.3,2.3);
  add(new THREE.BoxGeometry(2.1,.2,.28),rust,0,.3,-2.3);
  /* фары: жёлтые, тусклые */
  const headM=new THREE.MeshStandardMaterial({color:0xd8b86a,emissive:0xb08840,emissiveIntensity:.3});
  const tailM=new THREE.MeshStandardMaterial({color:0x440808,emissive:0xaa2010,emissiveIntensity:.7});
  add(new THREE.BoxGeometry(.38,.14,.06),headM,.7,.62,2.26);
  add(new THREE.BoxGeometry(.38,.14,.06),headM,-.7,.62,2.26);
  add(new THREE.BoxGeometry(.5,.12,.06),tailM,.6,.6,-2.26);
  add(new THREE.BoxGeometry(.5,.12,.06),tailM,-.6,.6,-2.26);
  /* колёса: БОЛЬШЕ, с глубоким протектором */
  const wG=new THREE.CylinderGeometry(.44,.44,.4,16); wG.rotateZ(Math.PI/2);
  const hubG=new THREE.CylinderGeometry(.22,.22,.42,8); hubG.rotateZ(Math.PI/2);
  const wM=new THREE.MeshStandardMaterial({color:0x0a0a0e,roughness:.95});
  const hubM=new THREE.MeshStandardMaterial({color:0x3a3a3a,roughness:.6,metalness:.5});
  const wheels=[];
  [[.92,1.5],[-.92,1.5],[.92,-1.5],[-.92,-1.5]].forEach(([x,z])=>{
    const steerG=new THREE.Group(); steerG.position.set(x,.44,z);
    const spinG=new THREE.Group();
    const t=new THREE.Mesh(wG,wM); t.castShadow=true;
    spinG.add(t,new THREE.Mesh(hubG,hubM));
    steerG.add(spinG); g.add(steerG);
    wheels.push({steer:steerG,spin:spinG,front:z>0});
  });
  return {group:g,tilt,wheels,headM,tailM,bodyM};
}
const car=buildCar(0xe8402f);
scene.add(car.group);
const spareCar=buildCar(0xffffff);
scene.add(spareCar.group);
spareCar.group.visible=false;
const rig=new THREE.Group();
const hlL=new THREE.SpotLight(0xffe6b0,140,55,.5,.55,1.7);
hlL.position.set(-.55,.6,2.1); rig.add(hlL);
const hlT1=new THREE.Object3D(); hlT1.position.set(-.55,.1,14); rig.add(hlT1); hlL.target=hlT1;
const hlR=hlL.clone(); hlR.position.x=.55; rig.add(hlR);
const hlT2=new THREE.Object3D(); hlT2.position.set(.55,.1,14); rig.add(hlT2); hlR.target=hlT2;
const under=new THREE.PointLight(0x37e6ff,7,7,2); under.position.set(0,.28,0); rig.add(under);
car.group.add(rig);
let lightsOn=false;
function setRigParent(g){ if(rig.parent)rig.parent.remove(rig); g.add(rig); }
function applyLights(){
  hlL.visible=hlR.visible=under.visible=lightsOn;
  car.headM.emissiveIntensity=lightsOn?3:.4;
  spareCar.headM.emissiveIntensity=lightsOn?3:.4;
}
applyLights();

/* ================= транспорт ================= */
const T_N=51;
const tBodyG=new THREE.BoxGeometry(1.85,.55,4.2); tBodyG.translate(0,.55,0);
const tCabG=new THREE.BoxGeometry(1.55,.5,2.1); tCabG.translate(0,1.05,-.25);
const tFrG=new THREE.BoxGeometry(1.5,.14,.08); tFrG.translate(0,.62,2.12);
const tReG=new THREE.BoxGeometry(1.5,.14,.08); tReG.translate(0,.62,-2.12);
const twG=new THREE.CylinderGeometry(.32,.32,.26,10); twG.rotateZ(Math.PI/2);
const tBody=new THREE.InstancedMesh(tBodyG,new THREE.MeshStandardMaterial({roughness:.4,metalness:.5}),T_N);
tBody.castShadow=true;
const tCab=new THREE.InstancedMesh(tCabG,new THREE.MeshStandardMaterial({color:0x18202c,roughness:.15,metalness:.7}),T_N);
const tFr=new THREE.InstancedMesh(tFrG,new THREE.MeshStandardMaterial({color:0xfff4d0,emissive:0xfff0b8,emissiveIntensity:.3}),T_N);
const tRe=new THREE.InstancedMesh(tReG,new THREE.MeshStandardMaterial({color:0x661111,emissive:0xff3322,emissiveIntensity:.7}),T_N);
const tWh=new THREE.InstancedMesh(twG,new THREE.MeshStandardMaterial({color:0x111216,roughness:.9}),T_N*4);
[tBody,tCab,tFr,tRe,tWh].forEach(m=>{m.frustumCulled=false;scene.add(m);});
/* гетто-модели instanced: используем ту же геометрию корпуса/кабины но отдельный материал
   + спойлеры и ржавые пятна как отдельные instanced меши. Для простоты: одна общая форма. */
const GH_CAR_N=10;
const gMat=new THREE.MeshStandardMaterial({roughness:.95,metalness:.08,color:0xffffff});
const gCabMat=new THREE.MeshStandardMaterial({color:0x20242a,roughness:.7,metalness:.15});
const gFrMat=new THREE.MeshStandardMaterial({color:0xd8b86a,emissive:0xb08840,emissiveIntensity:.3});
const gReMat=new THREE.MeshStandardMaterial({color:0x440808,emissive:0xaa2010,emissiveIntensity:.7});
/* используем чуть другую геометрию — сплюснутая, с капотом-клином */
const gBodyG=new THREE.BoxGeometry(2.05,.32,4.6); gBodyG.translate(0,.42,0);
const gCabG=new THREE.BoxGeometry(1.75,.46,1.6); gCabG.translate(0,.78,-.4);
const gHoodG=new THREE.BoxGeometry(1.9,.22,1.8); gHoodG.translate(0,.68,1.35); /* будет наклонён отдельно */
const gFrG=new THREE.BoxGeometry(.38,.14,.06); gFrG.translate(0,.62,2.26);
const gReG=new THREE.BoxGeometry(.5,.12,.06); gReG.translate(0,.6,-2.26);
const gSpG=new THREE.BoxGeometry(2.1,.06,.4); gSpG.translate(0,1.2,-2.15);
const gtwG=new THREE.CylinderGeometry(.44,.44,.4,16); gtwG.rotateZ(Math.PI/2);
const gBody=new THREE.InstancedMesh(gBodyG,gMat,GH_CAR_N); gBody.castShadow=true;
const gCab=new THREE.InstancedMesh(gCabG,gCabMat,GH_CAR_N);
const gHood=new THREE.InstancedMesh(gHoodG,gMat,GH_CAR_N);
const gFr=new THREE.InstancedMesh(gFrG,gFrMat,GH_CAR_N*2);
const gRe=new THREE.InstancedMesh(gReG,gReMat,GH_CAR_N*2);
const gSp=new THREE.InstancedMesh(gSpG,new THREE.MeshStandardMaterial({color:0x888888,roughness:.3,metalness:.9}),GH_CAR_N);
const gWh=new THREE.InstancedMesh(gtwG,new THREE.MeshStandardMaterial({color:0x0a0a0e,roughness:.95}),GH_CAR_N*4);
[gBody,gCab,gHood,gFr,gRe,gSp,gWh].forEach(m=>{m.frustumCulled=false;scene.add(m);});
const dummy=new THREE.Object3D(), tCol=new THREE.Color();
const zeroM=new THREE.Matrix4().makeScale(0,0,0);
const wOff=[[.85,1.42],[-.85,1.42],[.85,-1.42],[-.85,-1.42]];
const gwOff=[[.92,1.5],[-.92,1.5],[.92,-1.5],[-.92,-1.5]];
const hero={kind:'hero',mode:'parked',x:-71.4,z:2.6,heading:0,v:0};
const npcCars=[];
const ghCars=[];
function signedLat(c,dir){ return c.axis==='x'? c.off*dir : -c.off*dir; }
{
  const tCols=['#d9dde2','#8d949c','#b23b30','#3e6f92','#c9a24a','#2f3236','#77835c','#e0e3e6','#5a616a','#7a4a8a'];
  for(let i=0;i<48;i++){
    const axis=Math.random()<.5?'x':'z';
    const dir=Math.random()<.5?1:-1;
    const k=Math.floor(Math.random()*(GRID+1));
    const fast=Math.random()<.5;
    const cruise=fast?rnd(12,16):rnd(7,10.5);
    const colorHex=tCols[i%tCols.length];
    const c={kind:'npc',mode:'ai',idx:i,colorHex,hidden:false,
      axis,dir,road:-S+k*CELL,off:fast?2.3:6.6,
      p:-HALF+((i*97.3)%(HALF*2))+rnd(-8,8),v:cruise,cruise,
      x:0,z:0,heading:dir>0?(axis==='x'?Math.PI/2:0):(axis==='x'?-Math.PI/2:Math.PI),
      turn:-1,turnOldDir:1,turnBaseH:0,latOff:0,pMin:-(HALF-6),pMax:HALF-6,
      customRoute:null,crI:0};
    c.latOff=signedLat(c,dir);
    npcCars.push(c);
    tBody.setColorAt(i,tCol.set(colorHex));
  }
  const gCols=['#2fbf9f','#d4527e','#f0f0f0'];
  [0,3,5].forEach((si,gi)=>{
    const s=garageSlots[si];
    npcCars.push({kind:'npc',mode:'parked',idx:48+gi,colorHex:gCols[gi],hidden:false,
      axis:'x',dir:1,road:0,off:0,p:0,v:0,cruise:0,
      x:s.x,z:s.z-s.dz*0.4,heading:s.dz>0?Math.PI:0,
      turn:-1,turnOldDir:1,turnBaseH:0,latOff:0,pMin:0,pMax:0,
      customRoute:null,crI:0});
    tBody.setColorAt(48+gi,tCol.set(gCols[gi]));
  });
  tBody.instanceColor.needsUpdate=true;

  /* гетто-тачки: ржавые, низкие, угловатые */
  const rustC=['#6a4a35','#55544e','#7a5a42','#43474d','#8a6a52','#5d4a52','#6e5638','#4e5a4a','#705040','#585048'];
  const parkSpots=[
    {x:166,z:148+6.4,h:Math.PI/2},{x:205,z:148+6.4,h:Math.PI/2},{x:252,z:148-6.4,h:-Math.PI/2},
    {x:148+6.4,z:205,h:0},{x:222-6.4,z:252,h:Math.PI},{x:296-6.4,z:190,h:Math.PI}];
  parkSpots.forEach((s,i)=>{
    ghCars.push({kind:'gh',mode:'parked',ghIdx:i,colorHex:rustC[i],hidden:false,
      axis:'x',dir:1,road:0,off:0,p:0,v:0,cruise:0,
      x:s.x,z:s.z,heading:s.h,turn:-1,turnOldDir:1,turnBaseH:0,latOff:0,pMin:0,pMax:0,
      customRoute:null,crI:0});
    gBody.setColorAt(i,tCol.set(rustC[i]));
    gHood.setColorAt(i,tCol.set(rustC[i]));
  });
  const aiDefs=[
    {axis:'x',road:222,dir:1,p:170,cruise:9},
    {axis:'x',road:148,dir:-1,p:250,cruise:8},
    {axis:'z',road:222,dir:1,p:170,cruise:9},
    {axis:'z',road:296,dir:-1,p:240,cruise:7}];
  aiDefs.forEach((a,i)=>{
    const c={kind:'gh',mode:'ai',ghIdx:6+i,colorHex:rustC[6+i],hidden:false,
      axis:a.axis,dir:a.dir,road:a.road,off:3.4,
      p:a.p,v:a.cruise,cruise:a.cruise,
      x:0,z:0,heading:a.dir>0?(a.axis==='x'?Math.PI/2:0):(a.axis==='x'?-Math.PI/2:Math.PI),
      turn:-1,turnOldDir:1,turnBaseH:0,latOff:0,
      pMin:150,pMax:296,customRoute:null,crI:0};
    c.latOff=signedLat(c,a.dir);
    ghCars.push(c);
    gBody.setColorAt(6+i,tCol.set(rustC[6+i]));
    gHood.setColorAt(6+i,tCol.set(rustC[6+i]));
  });
  gBody.instanceColor.needsUpdate=true;
  gHood.instanceColor.needsUpdate=true;
}
const vehicles=[hero,...npcCars,...ghCars];

/* ================= светофоры ================= */
const G_T=8, Y_T=2.5, CYC=2*(G_T+Y_T);
const sigPhase=[];
const apprList=[];
{
  for(let k=0;k<=GRID;k++)for(let j=0;j<=GRID;j++){
    sigPhase.push(R()*CYC);
    const rx=-S+k*CELL, rz=-S+j*CELL, o=ROAD/2+1.1;
    apprList.push({k,j,axis:'x',px:rx-o,pz:rz+o});
    apprList.push({k,j,axis:'x',px:rx+o,pz:rz-o});
    apprList.push({k,j,axis:'z',px:rx-o,pz:rz-o});
    apprList.push({k,j,axis:'z',px:rx+o,pz:rz+o});
  }
}
function signalColor(k,j,axis){
  let t=(elapsed+sigPhase[k*(GRID+1)+j])%CYC;
  if(axis==='x')t=(t+G_T+Y_T)%CYC;
  if(t<G_T)return'green';
  if(t<G_T+Y_T)return'yellow';
  return'red';
}
const lampMesh=(()=>{
  const poleG=new THREE.CylinderGeometry(.09,.11,5.4,6); poleG.translate(0,2.7,0);
  const headG=new THREE.BoxGeometry(.34,1.05,.24);
  const lampG=new THREE.BoxGeometry(.18,.18,.07); lampG.translate(0,0,.14);
  const nA=apprList.length;
  const poles=new THREE.InstancedMesh(poleG,new THREE.MeshStandardMaterial({color:0x2f333b,roughness:.6,metalness:.5}),nA);
  const heads=new THREE.InstancedMesh(headG,new THREE.MeshStandardMaterial({color:0x1c1f26,roughness:.7}),nA);
  const lamps=new THREE.InstancedMesh(lampG,new THREE.MeshBasicMaterial({color:0xffffff}),nA*3);
  [poles,heads,lamps].forEach(m=>{m.frustumCulled=false;scene.add(m);});
  apprList.forEach((a,idx)=>{
    dummy.rotation.set(0,0,0);
    dummy.position.set(a.px,0,a.pz); dummy.rotation.y=0; dummy.updateMatrix();
    poles.setMatrixAt(idx,dummy.matrix);
    dummy.position.set(a.px,5.55,a.pz); dummy.updateMatrix();
    heads.setMatrixAt(idx,dummy.matrix);
    for(let l=0;l<3;l++){
      dummy.position.set(a.px,5.55+(0.3-l*0.3),a.pz); dummy.updateMatrix();
      lamps.setMatrixAt(idx*3+l,dummy.matrix);
    }
  });
  return lamps;
})();
const C_RED_ON=new THREE.Color('#ff3b30'), C_RED_OFF=new THREE.Color('#4a1a16');
const C_YEL_ON=new THREE.Color('#ffc23a'), C_YEL_OFF=new THREE.Color('#4a3a12');
const C_GRN_ON=new THREE.Color('#3fe06a'), C_GRN_OFF=new THREE.Color('#143a20');
function updateLamps(){
  apprList.forEach((a,idx)=>{
    const st=signalColor(a.k,a.j,a.axis);
    lampMesh.setColorAt(idx*3+0, st==='red'?C_RED_ON:C_RED_OFF);
    lampMesh.setColorAt(idx*3+1, st==='yellow'?C_YEL_ON:C_YEL_OFF);
    lampMesh.setColorAt(idx*3+2, st==='green'?C_GRN_ON:C_GRN_OFF);
  });
  lampMesh.instanceColor.needsUpdate=true;
}

/* ================= пешеходы ================= */
const PED_N=56, GH_PED_N=20, TOTAL_PEDS=PED_N+GH_PED_N;
const pedLegG=new THREE.BoxGeometry(.15,.72,.15); pedLegG.translate(0,-.36,0);
const pedArmG=new THREE.BoxGeometry(.12,.56,.12); pedArmG.translate(0,-.28,0);
const pedTorG=new THREE.BoxGeometry(.42,.56,.24); pedTorG.translate(0,.28,0);
const pedHeadG=new THREE.BoxGeometry(.26,.26,.26); pedHeadG.translate(0,.13,0);
const pedMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9});
const pedTorso=new THREE.InstancedMesh(pedTorG,pedMat,TOTAL_PEDS);
const pedHead=new THREE.InstancedMesh(pedHeadG,pedMat.clone(),TOTAL_PEDS);
const pedArmL=new THREE.InstancedMesh(pedArmG,pedMat.clone(),TOTAL_PEDS);
const pedArmR=new THREE.InstancedMesh(pedArmG,pedMat.clone(),TOTAL_PEDS);
const pedLegL=new THREE.InstancedMesh(pedLegG,pedMat.clone(),TOTAL_PEDS);
const pedLegR=new THREE.InstancedMesh(pedLegG,pedMat.clone(),TOTAL_PEDS);
pedTorso.castShadow=true; pedLegL.castShadow=pedLegR.castShadow=true;
[pedTorso,pedHead,pedArmL,pedArmR,pedLegL,pedLegR].forEach(m=>{m.frustumCulled=false;scene.add(m);});
const ghGunG=new THREE.BoxGeometry(.06,.1,.42); ghGunG.translate(0,.04,.2);
const ghGun=new THREE.InstancedMesh(ghGunG,new THREE.MeshStandardMaterial({color:0x1a1c22,roughness:.5,metalness:.6}),GH_PED_N);
ghGun.frustumCulled=false; scene.add(ghGun);
const ghBatG=new THREE.BoxGeometry(.06,.06,1.0); ghBatG.translate(0,0,.5);
const ghBat=new THREE.InstancedMesh(ghBatG,new THREE.MeshStandardMaterial({color:0x5a3a22,roughness:.9}),GH_PED_N);
ghBat.frustumCulled=false; scene.add(ghBat);

const peds=[], pDummy=new THREE.Object3D(); pDummy.rotation.order='YXZ';
const decals=[];
{
  const dg=new THREE.CircleGeometry(.65,12);
  for(let i=0;i<24;i++){
    const m=new THREE.Mesh(dg,new THREE.MeshBasicMaterial({color:0x6a1414,transparent:true,opacity:.75,depthWrite:false}));
    m.rotation.x=-Math.PI/2; m.visible=false; scene.add(m); decals.push(m);
  }
}
let decalIdx=0;
{
  const shirts=['#c94f3f','#3f6dc9','#4fae5c','#e0b23f','#8a4fc9','#e0e0e0','#3fbec9','#e8783f','#2e3440','#d4527e'];
  const pants=['#2e3440','#4a4f5a','#6a5a48','#31435c'];
  const skin=['#e8b48c','#c98d5f','#8a5a3a','#f0c8a0'];
  for(let i=0;i<PED_N;i++){
    const p={pid:i,bx:0,bz:0,d:0,dir:1,speed:1.4,mode:'walk',px:0,pz:0,yaw:0,phase:rnd(7),calm:0,
             dead:false,deadT:0,fall:0,decal:null,ph:26,hp:100,
             kind:'civil',hostile:false,aggro:0,attackT:0,gunType:null,stag:0,
             customPath:null,cpI:0};
    respawnPed(p); peds.push(p);
    const sh=shirts[i%shirts.length], pa=pants[i%pants.length], sk=skin[i%skin.length];
    pedTorso.setColorAt(i,tCol.set(sh)); pedArmL.setColorAt(i,tCol.set(sh)); pedArmR.setColorAt(i,tCol.set(sh));
    pedLegL.setColorAt(i,tCol.set(pa));  pedLegR.setColorAt(i,tCol.set(pa));
    pedHead.setColorAt(i,tCol.set(sk));
  }
  [pedTorso,pedArmL,pedArmR,pedLegL,pedLegR,pedHead].forEach(m=>m.instanceColor.needsUpdate=true);
}
const ghPeds=[];
{
  const ghShirts=['#2a2420','#3a2a22','#1e1a18','#4a2a22','#2a2a2a','#3a3028'];
  const ghPants=['#1a1614','#2a241e','#302820'];
  const ghSkin=['#8a5a3a','#6a4a2a','#a07050','#5a3a20'];
  for(let i=0;i<GH_PED_N;i++){
    const p={pid:PED_N+i,bx:0,bz:0,d:0,dir:1,speed:1.2,mode:'walk',px:0,pz:0,yaw:0,phase:rnd(7),calm:0,
             dead:false,deadT:0,fall:0,decal:null,ph:20,hp:130,
             kind:'ghetto',hostile:false,aggro:0,attackT:0,stag:0,everConfront:false,dragCar:null,
             gunType:Math.random()<.4?'bat':(Math.random()<.5?'pistol':'rifle'),
             gang:i%4,customPath:null,cpI:0};
    respawnGhetto(p); ghPeds.push(p); peds.push(p);
    const idx=PED_N+i;
    const sh=ghShirts[i%ghShirts.length], pa=ghPants[i%ghPants.length], sk=ghSkin[i%ghSkin.length];
    pedTorso.setColorAt(idx,tCol.set(sh)); pedArmL.setColorAt(idx,tCol.set(sh)); pedArmR.setColorAt(idx,tCol.set(sh));
    pedLegL.setColorAt(idx,tCol.set(pa)); pedLegR.setColorAt(idx,tCol.set(pa));
    pedHead.setColorAt(idx,tCol.set(sk));
  }
  [pedTorso,pedArmL,pedArmR,pedLegL,pedLegR,pedHead].forEach(m=>m.instanceColor.needsUpdate=true);
}
{
  const stroll=[['2,4',13],['3,4',13],['2,5',12],['3,5',12],['3,3',15],['2,3',14]];
  for(let s=0;s<12;s++){
    const p=peds[(s*5)%PED_N];
    const [key,ph]=stroll[s%stroll.length];
    const [i,j]=key.split(',').map(Number);
    p.bx=bC(i); p.bz=bC(j); p.ph=ph+rnd(-1.5,1.5);
    p.d=rnd(8*p.ph); p.mode='walk'; p.calm=0;
    const pt=perimPoint(p.bx,p.bz,p.ph,p.d); p.px=pt.x; p.pz=pt.z;
    p.yaw=Math.atan2(pt.hx*p.dir,pt.hz*p.dir);
  }
  const workerIdx=[1,7,13,19,25,31];
  const wc=['#3f6dc9','#e8783f','#3f6dc9','#e8783f','#8a8f98','#3f6dc9'];
  workerIdx.forEach((pi,sIdx)=>{
    const p=peds[pi];
    p.bx=garC.x; p.bz=garC.z; p.ph=8+rnd(-1,1);
    p.d=rnd(8*p.ph); p.mode='walk'; p.calm=0; p.speed=rnd(1.0,1.5);
    const pt=perimPoint(p.bx,p.bz,p.ph,p.d); p.px=pt.x; p.pz=pt.z;
    p.yaw=Math.atan2(pt.hx*p.dir,pt.hz*p.dir);
    pedTorso.setColorAt(pi,tCol.set(wc[sIdx]));
    pedArmL.setColorAt(pi,tCol.set(wc[sIdx]));
    pedArmR.setColorAt(pi,tCol.set(wc[sIdx]));
  });
  [pedTorso,pedArmL,pedArmR].forEach(m=>m.instanceColor.needsUpdate=true);
}
function respawnPed(p){
  let i,j,key,tries=0;
  do{ i=Math.floor(Math.random()*GRID); j=Math.floor(Math.random()*GRID); key=i+','+j; tries++; }
  while(GH.has(key)&&tries<40);
  p.bx=-S+i*CELL+CELL/2; p.bz=-S+j*CELL+CELL/2;
  p.ph=26; p.dead=false; p.fall=0; p.decal=null; p.hp=100;
  p.d=Math.random()*8*p.ph; p.dir=Math.random()<.5?1:-1;
  p.speed=rnd(1.1,1.9); p.mode='walk'; p.calm=0;
  p.hostile=false; p.aggro=0; p.attackT=0;
  const pt=perimPoint(p.bx,p.bz,p.ph,p.d); p.px=pt.x; p.pz=pt.z;
  p.yaw=Math.atan2(pt.hx*p.dir,pt.hz*p.dir);
}
function respawnGhetto(p){
  const keys=[...GH];
  const key=keys[Math.floor(Math.random()*keys.length)];
  const [i,j]=key.split(',').map(Number);
  p.bx=bC(i); p.bz=bC(j);
  p.ph=26; p.dead=false; p.fall=0; p.decal=null; p.hp=130;
  p.d=Math.random()*8*p.ph; p.dir=Math.random()<.5?1:-1;
  p.speed=rnd(.9,1.6); p.mode='walk'; p.calm=0;
  p.hostile=false; p.aggro=0; p.attackT=0; p.everConfront=false; p.dragCar=null;
  /* ИСПРАВЛЕНО: гетто-бандиты теперь ходят по ПЕРИМЕТРУ блока (как обычные пешеходы),
     а не по внутреннему квадрату — это исключает прохождение сквозь дома. */
  const pt=perimPoint(p.bx,p.bz,p.ph,p.d); p.px=pt.x; p.pz=pt.z;
  p.yaw=Math.atan2(pt.hx*p.dir,pt.hz*p.dir);
}
function killPed(p){
  if(p.dead)return;
  p.dead=true; p.deadT=60; p.fall=0; p.mode='walk';
  p.yaw+=rnd(-.4,.4);
  const d=decals[decalIdx++%decals.length];
  d.visible=true; d.position.set(p.px,.27,p.pz); p.decal=d;
  for(let k=0;k<3;k++)puff(p.px+rnd(-.3,.3),p.pz+rnd(-.3,.3),.5);
}
function damagePed(p,dmg){
  if(p.dead)return;
  p.hp-=dmg; p.stag=.3;
  if(p.hp<=0){ killPed(p); return; }
  if(p.kind==='ghetto'){ p.aggro=Math.max(p.aggro,25); p.hostile=true; aggroGhetto(p.gang); }
  else p.mode='panic';
}
function perimPoint(bx,bz,half,d){
  const P=8*half; d=((d%P)+P)%P;
  if(d<2*half)return{x:bx-half+d,z:bz-half,hx:1,hz:0};
  d-=2*half;
  if(d<2*half)return{x:bx+half,z:bz-half+d,hx:0,hz:1};
  d-=2*half;
  if(d<2*half)return{x:bx+half-d,z:bz+half,hx:-1,hz:0};
  d-=2*half;
  return{x:bx-half,z:bz+half-d,hx:0,hz:-1};
}
function parkPathPoint(bx,bz,half,d){
  const innerHalf=half-2;
  const P=8*innerHalf; d=((d%P)+P)%P;
  if(d<2*innerHalf)return{x:bx-innerHalf+d,z:bz-innerHalf,hx:1,hz:0};
  d-=2*innerHalf;
  if(d<2*innerHalf)return{x:bx+innerHalf,z:bz-innerHalf+d,hx:0,hz:1};
  d-=2*innerHalf;
  if(d<2*innerHalf)return{x:bx+innerHalf-d,z:bz+innerHalf,hx:-1,hz:0};
  d-=2*innerHalf;
  return{x:bx-innerHalf,z:bz+innerHalf-d,hx:0,hz:-1};
}
function nearestPerimD(px,pz,bx,bz,half){
  const x0=bx-half,x1=bx+half,z0=bz-half,z1=bz+half;
  const cands=[{x:clamp(px,x0,x1),z:z0},{x:x1,z:clamp(pz,z0,z1)},
               {x:clamp(px,x0,x1),z:z1},{x:x0,z:clamp(pz,z0,z1)}];
  let bi=0,bd=1e18;
  cands.forEach((c,idx)=>{const dx=px-c.x,dz=pz-c.z,dd=dx*dx+dz*dz;if(dd<bd){bd=dd;bi=idx;}});
  const c=cands[bi];
  if(bi===0)return c.x-x0;
  if(bi===1)return 2*half+(c.z-z0);
  if(bi===2)return 4*half+(x1-c.x);
  return 6*half+(z1-c.z);
}
function collidePed(p){
  const r=.35;
  for(const b of colliders){
    if(p.px<b.x0-r||p.px>b.x1+r||p.pz<b.z0-r||p.pz>b.z1+r)continue;
    const cx=clamp(p.px,b.x0,b.x1), cz=clamp(p.pz,b.z0,b.z1);
    const dx=p.px-cx, dz=p.pz-cz, d2=dx*dx+dz*dz;
    if(d2>=r*r||d2<1e-8)continue;
    const d=Math.sqrt(d2);
    p.px+=dx/d*(r-d); p.pz+=dz/d*(r-d);
  }
}
function scarePeds(cx,cz,r){
  const r2=r*r;
  for(const p of peds){ if(p.dead||p.kind==='ghetto')continue;
    const dx=p.px-cx,dz=p.pz-cz;
    if(dx*dx+dz*dz<r2)p.mode='panic';
  }
}
function aggroGhetto(gang){
  for(const p of ghPeds){ if(p.dead)continue; if(p.gang===gang){p.aggro=30;p.hostile=true;} }
}
function attackPlayer(p,dt){
  if(cutState)return;
  const pp=playerPos();
  const dx=pp.x-p.px, dz=pp.z-p.pz, d=Math.hypot(dx,dz)||1;
  if(d<2.2){
    if(p.attackT>0)return;
    if(p.gunType==='bat'){
      playerHP-=12; shake=Math.min(2,shake+.4); flashVal=Math.max(flashVal,.4);
      AudioSys.thud(.5); jolt=Math.max(jolt,.7);
    }else{
      playerHP-=p.gunType==='pistol'?14:20;
      shake=Math.min(2,shake+.3); flashVal=Math.max(flashVal,.35);
      AudioSys.shot(p.gunType==='pistol'?'p':'s');
      spawnTracer(p.px+Math.sin(p.yaw)*.4,p.pz+Math.cos(p.yaw)*.4,p.yaw,2);
    }
    if(playerHP<=0){playerHP=0;respawnPlayer();}
    p.attackT=1.0;
  }else{
    p.px+=dx/d*3.5*dt; p.pz+=dz/d*3.5*dt;
    p.yaw=Math.atan2(dx,dz);
  }
}
function writePed(i,p){
  const bob=Math.abs(Math.sin(p.phase))*.05;
  const lean=(p.mode==='panic'?.22:(p.hostile?.15:.06));
  const sw=Math.sin(p.phase)*(p.hostile?1.1:(p.mode==='panic'?.9:.55));
  const yaw=p.yaw, cy=Math.cos(yaw), sy=Math.sin(yaw);
  const baseY=sidewalkY(p.px,p.pz);
  pDummy.position.set(p.px,baseY+.72+bob,p.pz); pDummy.rotation.set(lean,yaw,0);
  pDummy.updateMatrix(); pedTorso.setMatrixAt(i,pDummy.matrix);
  pDummy.position.set(p.px,baseY+1.30+bob*1.4,p.pz); pDummy.rotation.set(-lean*.4,yaw,0);
  pDummy.updateMatrix(); pedHead.setMatrixAt(i,pDummy.matrix);
  const parts=[[pedLegL,.11,sw],[pedLegR,-.11,-sw],[pedArmL,.27,-sw*.7],[pedArmR,-.27,sw*.7]];
  for(const [mesh,ox,rg] of parts){
    const oy=(mesh===pedLegL||mesh===pedLegR)?baseY+.72:baseY+1.24+bob;
    pDummy.position.set(p.px+ox*cy,oy,p.pz-ox*sy);
    pDummy.rotation.set(rg,yaw,0);
    pDummy.updateMatrix(); mesh.setMatrixAt(i,pDummy.matrix);
  }
}
function writePedDead(i,p){
  const f=p.fall, yaw=p.yaw;
  const dx=Math.sin(yaw),dz=Math.cos(yaw),pxp=Math.cos(yaw),pzp=-Math.sin(yaw);
  const baseY=sidewalkY(p.px,p.pz);
  const part=(mesh,along,side,ys,yl)=>{
    pDummy.position.set(p.px+dx*along*f+pxp*side, baseY+ys*(1-f)+yl*f, p.pz+dz*along*f+pzp*side);
    pDummy.rotation.set(f*Math.PI/2,yaw,0);
    pDummy.updateMatrix(); mesh.setMatrixAt(i,pDummy.matrix);
  };
  part(pedTorso,.28,0,.72,.18);
  part(pedHead,.75,0,1.30,.17);
  part(pedLegL,-.36,.11,.72,.12);
  part(pedLegR,-.36,-.11,.72,.12);
  part(pedArmL,.15,.32,1.24,.12);
  part(pedArmR,.15,-.32,1.24,.12);
}
function updatePeds(dt){
  const driving=mode==='play'&&ctrl==='car'&&!paused;
  const pSpd=driving?Math.hypot(state.vx,state.vz):0;
  const pp=playerPos();
  for(let i=0;i<TOTAL_PEDS;i++){
    const p=peds[i];
    if(p.dead){
      p.deadT-=dt; p.fall=Math.min(1,p.fall+dt*2.6);
      if(p.deadT<=0){ if(p.decal)p.decal.visible=false; p.kind==='ghetto'?respawnGhetto(p):respawnPed(p); }
      else writePedDead(i,p);
      continue;
    }
    p.stag=Math.max(0,p.stag-dt);
    p.attackT=Math.max(0,p.attackT-dt);
    if(cutState&&cutState.actor===p){
      const dx=pp.x-p.px,dz=pp.z-p.pz;
      p.yaw=dampAngle(p.yaw,Math.atan2(dx,dz),10,dt);
      p.phase+=dt*2;
      writePed(i,p); continue;
    }
    let threat=null, td=1e9;
    if(driving){
      const dx=p.px-pp.x,dz=p.pz-pp.z,d2=dx*dx+dz*dz;
      if(d2<2.6&&pSpd>3){killPed(p);AudioSys.thud(.4);shake=Math.min(2,shake+.3);continue;}
      if(pSpd>4&&d2<100){threat={x:pp.x,z:pp.z};td=d2;}
    }
    for(const c of vehicles){
      if(c.v<1.5)continue;
      const dx=p.px-c.x,dz=p.pz-c.z,d2=dx*dx+dz*dz;
      if(d2<30&&d2<td){td=d2;threat={x:c.x,z:c.z};}
    }
    if(p.kind==='ghetto'){
      if(p.dragCar){
        const v=p.dragCar;
        if(vehDriven!==v||ctrl!=='car'){p.dragCar=null;}
        else{
          const dx=v.x-p.px,dz=v.z-p.pz,d=Math.hypot(dx,dz)||1;
          const spd=Math.hypot(state.vx,state.vz);
          if(d<2.6&&spd<5){p.dragCar=null;ghettoDragScene(v,p);}
          else if(d>70){p.dragCar=null;p.aggro=10;}
          else{p.px+=dx/d*4.8*dt;p.pz+=dz/d*4.8*dt;p.yaw=Math.atan2(dx,dz);p.phase+=6*dt;}
          collidePed(p); writePed(i,p); continue;
        }
      }
      if(p.aggro>0){
        p.hostile=true;
        const dx=pp.x-p.px, dz=pp.z-p.pz, d=Math.hypot(dx,dz)||1;
        p.px+=dx/d*3.2*dt; p.pz+=dz/d*3.2*dt;
        p.yaw=Math.atan2(dx,dz);
        p.phase+=5*dt;
        p.aggro-=dt;
        attackPlayer(p,dt);
        p.px=clamp(p.px,GH_MIN-20,GH_MAX+20);
        p.pz=clamp(p.pz,GH_MIN-20,GH_MAX+20);
        collidePed(p);
        writePed(i,p);
        continue;
      }else p.hostile=false;
    }
    if(p.customPath&&p.customPath.length>1){
      const t=p.customPath[p.cpI%p.customPath.length];
      const dx=t.x-p.px,dz=t.z-p.pz,d=Math.hypot(dx,dz);
      if(d<.5)p.cpI=(p.cpI+1)%p.customPath.length;
      else{p.px+=dx/d*p.speed*dt;p.pz+=dz/d*p.speed*dt;p.yaw=Math.atan2(dx,dz);p.phase+=p.speed*dt*3.4;}
      writePed(i,p); continue;
    }
    if(p.mode==='walk'){
      p.d+=p.dir*p.speed*dt;
      const bk=blockAt(p.px,p.pz);
      let pt;
      if(bk&&parks.has(bk)&&p.kind!=='ghetto')pt=parkPathPoint(p.bx,p.bz,p.ph,p.d);
      else pt=perimPoint(p.bx,p.bz,p.ph,p.d);
      p.px=pt.x; p.pz=pt.z;
      if(pt.hx||pt.hz)p.yaw=Math.atan2(pt.hx*p.dir,pt.hz*p.dir);
      p.phase+=p.speed*dt*3.4;
      if(threat&&td<81&&p.kind!=='ghetto')p.mode='panic';
    }else{
      if(!threat){
        p.calm+=dt;
        if(p.calm>1.2){p.mode='walk';p.calm=0;p.d=nearestPerimD(p.px,p.pz,p.bx,p.bz,p.ph);}
        else{
          p.px+=Math.sin(p.yaw)*3*dt; p.pz+=Math.cos(p.yaw)*3*dt;
          p.px=clamp(p.px,p.bx-27,p.bx+27); p.pz=clamp(p.pz,p.bz-27,p.bz+27);
          collidePed(p); p.phase+=6*dt;
        }
      }else{
        p.calm=0;
        const dx=p.px-threat.x,dz=p.pz-threat.z,dl=Math.hypot(dx,dz)||1;
        p.px+=dx/dl*4.3*dt; p.pz+=dz/dl*4.3*dt;
        p.yaw=Math.atan2(dx,dz); p.phase+=4.3*dt*4.4;
        p.px=clamp(p.px,p.bx-27,p.bx+27); p.pz=clamp(p.pz,p.bz-27,p.bz+27);
        collidePed(p);
      }
    }
    writePed(i,p);
  }
  [pedTorso,pedHead,pedArmL,pedArmR,pedLegL,pedLegR].forEach(m=>m.instanceMatrix.needsUpdate=true);
  const dDum=new THREE.Object3D();
  for(let i=0;i<GH_PED_N;i++){
    const p=ghPeds[i];
    if(p.dead||!p.hostile){
      dDum.scale.set(0,0,0); dDum.updateMatrix();
      ghGun.setMatrixAt(i,dDum.matrix); ghBat.setMatrixAt(i,dDum.matrix);
      continue;
    }
    const cy=Math.cos(p.yaw), sy=Math.sin(p.yaw);
    const ox=-.27, oy=sidewalkY(p.px,p.pz)+1.15;
    const wx=p.px+ox*cy, wz=p.pz-ox*sy;
    if(p.gunType==='bat'){
      const swing=p.attackT>0?Math.sin(p.attackT*8)*1.5:0;
      dDum.position.set(wx,oy,wz);
      dDum.rotation.set(-.4+swing,p.yaw,0);
      dDum.scale.set(1,1,1); dDum.updateMatrix();
      ghBat.setMatrixAt(i,dDum.matrix);
      dDum.scale.set(0,0,0); dDum.updateMatrix();
      ghGun.setMatrixAt(i,dDum.matrix);
    }else{
      dDum.position.set(wx+Math.sin(p.yaw)*.3,oy+.05,wz+Math.cos(p.yaw)*.3);
      dDum.rotation.set(0,p.yaw,0);
      const s=p.gunType==='rifle'?1.3:.8;
      dDum.scale.set(s,s,s); dDum.updateMatrix();
      ghGun.setMatrixAt(i,dDum.matrix);
      dDum.scale.set(0,0,0); dDum.updateMatrix();
      ghBat.setMatrixAt(i,dDum.matrix);
    }
  }
  ghGun.instanceMatrix.needsUpdate=true;
  ghBat.instanceMatrix.needsUpdate=true;
}

/* ================= персонаж игрока ================= */
const foot={x:-70,z:8,yaw:Math.PI/2,camYaw:Math.PI/2,phase:0};
let playerHP=100;
let batSwing=0, jolt=0;
const playerPed=(()=>{
  const g=new THREE.Group();
  const M=c=>new THREE.MeshStandardMaterial({color:c,roughness:.9});
  const torso=new THREE.Mesh(pedTorG,M('#e8402f')); torso.castShadow=true;
  const head=new THREE.Mesh(pedHeadG,M('#e8b48c')); head.castShadow=true;
  torso.position.set(0,.72,0); head.position.set(0,1.30,0);
  const mk=(geo,c,x,y)=>{const gr=new THREE.Group();gr.position.set(x,y,0);
    const m=new THREE.Mesh(geo,M(c));m.castShadow=true;gr.add(m);g.add(gr);return gr;};
  const legL=mk(pedLegG,'#26303e',.11,.72), legR=mk(pedLegG,'#26303e',-.11,.72);
  const armL=mk(pedArmG,'#e8402f',.27,1.24), armR=mk(pedArmG,'#e8402f',-.27,1.24);
  const gunM=new THREE.MeshStandardMaterial({color:0x1a1c22,roughness:.4,metalness:.6});
  const gunM2=new THREE.MeshStandardMaterial({color:0x3a3d42,roughness:.5,metalness:.5});
  const pistol=new THREE.Group();
  { const slide=new THREE.Mesh(new THREE.BoxGeometry(.05,.08,.26),gunM); slide.position.z=.1;
    const grip=new THREE.Mesh(new THREE.BoxGeometry(.05,.14,.07),gunM); grip.position.set(0,-.09,-.02); grip.rotation.x=.25;
    pistol.add(slide,grip);}
  const smg=new THREE.Group();
  { const recv=new THREE.Mesh(new THREE.BoxGeometry(.06,.1,.42),gunM2); recv.position.z=.08;
    const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.34,8),gunM);
    barrel.rotation.x=Math.PI/2; barrel.position.z=.44;
    const stock=new THREE.Mesh(new THREE.BoxGeometry(.05,.08,.2),gunM); stock.position.z=-.22;
    const mag=new THREE.Mesh(new THREE.BoxGeometry(.05,.2,.08),gunM); mag.position.set(0,-.14,.1); mag.rotation.x=.3;
    smg.add(recv,barrel,stock,mag);}
  const awp=new THREE.Group();
  { const bodyM3=new THREE.MeshStandardMaterial({color:0x3a5a3a,roughness:.6});
    const recv=new THREE.Mesh(new THREE.BoxGeometry(.06,.1,.55),bodyM3); recv.position.z=.05;
    const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.6,8),gunM);
    barrel.rotation.x=Math.PI/2; barrel.position.z=.6;
    const stock=new THREE.Mesh(new THREE.BoxGeometry(.05,.1,.28),bodyM3); stock.position.z=-.3;
    const scope=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.22,10),gunM);
    scope.rotation.x=Math.PI/2; scope.position.set(0,.09,.05);
    awp.add(recv,barrel,stock,scope);}
  const bat=new THREE.Group();
  { const stick=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.95,10),new THREE.MeshStandardMaterial({color:0x5a3a22,roughness:.9}));
    stick.rotation.x=Math.PI/2; stick.position.z=.5;
    const tip=new THREE.Mesh(new THREE.CylinderGeometry(.045,.025,.14,10),new THREE.MeshStandardMaterial({color:0x7a5030,roughness:.8}));
    tip.rotation.x=Math.PI/2; tip.position.z=.98;
    bat.add(stick,tip);
  }
  pistol.visible=smg.visible=awp.visible=bat.visible=false;
  const gun=new THREE.Group();
  gun.add(pistol,smg,awp,bat); gun.position.set(0,-.52,.1); gun.rotation.x=Math.PI/2;
  armR.add(gun);
  g.add(torso,head); scene.add(g); g.visible=false;
  return {g,torso,head,legL,legR,armL,armR,pistol,smg,awp,bat};
})();
function setWeaponModels(){
  playerPed.pistol.visible=wep===1;
  playerPed.smg.visible=wep===2;
  playerPed.awp.visible=wep===3;
  playerPed.bat.visible=wep===4;
}
function footVisual(){
  const by=sidewalkY(foot.x,foot.z);
  playerPed.g.position.set(foot.x,by,foot.z);
  playerPed.g.rotation.y=foot.yaw;
  const bob=Math.abs(Math.sin(foot.phase))*.05;
  const sw=Math.sin(foot.phase)*.55;
  playerPed.legL.rotation.x=sw; playerPed.legR.rotation.x=-sw;
  /* НОВОЕ: руки опускаются вниз когда держим оружие без прицеливания,
     поднимаются только при ads. Для бита при ударе — взмах. */
  const holdingWeapon=wep>0;
  const aiming=holdingWeapon&&ads;
  if(wep===4&&batSwing>0){
    /* взмах битой */
    playerPed.armL.rotation.x=-1.45;
    playerPed.armR.rotation.x=-1.0+Math.sin(batSwing*12)*1.4;
  }else if(aiming){
    /* прицеливание: руки вперёд */
    playerPed.armL.rotation.x=-1.45;
    playerPed.armR.rotation.x=-1.45;
  }else if(holdingWeapon){
    /* держим оружие, но не целимся: руки опущены */
    playerPed.armL.rotation.x=0;
    playerPed.armR.rotation.x=0;
  }else{
    /* пустые руки: обычная ходьба */
    playerPed.armL.rotation.x=-sw*.7;
    playerPed.armR.rotation.x=sw*.7;
  }
  playerPed.torso.position.y=.72+bob; playerPed.torso.rotation.x=.06;
  playerPed.head.position.y=1.30+bob*1.4;
}

/* ================= эффекты ================= */
const puffs=[];
{
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const gr=g.createRadialGradient(32,32,2,32,32,30);
  gr.addColorStop(0,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr;g.fillRect(0,0,64,64);
  const tex=new THREE.CanvasTexture(c), geo=new THREE.PlaneGeometry(1,1);
  for(let i=0;i<46;i++){
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0,depthWrite:false,color:0xb9bcc2}));
    m.rotation.x=-Math.PI/2; m.visible=false; scene.add(m);
    puffs.push({m,life:0});
  }
}
function puff(x,z,s=1){
  const p=puffs.find(p=>p.life<=0); if(!p)return;
  p.life=1; p.m.visible=true; p.m.position.set(x+rnd(-.3,.3),.25,z+rnd(-.3,.3));
  p.m.scale.setScalar(.8*s); p.m.rotation.z=rnd(Math.PI*2);
}
function updatePuffs(dt){
  for(const p of puffs){ if(p.life<=0)continue;
    p.life-=dt*1.3;
    if(p.life<=0){p.m.visible=false;continue;}
    p.m.material.opacity=p.life*.33;
    p.m.scale.addScalar(dt*3.2); p.m.position.y+=dt*1.3;
  }
}
const tracers=[];
{
  const tg=new THREE.BoxGeometry(.035,.035,1);
  for(let i=0;i<12;i++){
    const m=new THREE.Mesh(tg,new THREE.MeshBasicMaterial({color:0xffd58a,transparent:true,opacity:0,
      blending:THREE.AdditiveBlending,depthWrite:false}));
    m.visible=false; scene.add(m); tracers.push({m,life:0});
  }
}
function spawnTracer(ox,oz,dir,dist){
  const t=tracers.find(t=>t.life<=0); if(!t)return;
  t.life=.08; t.m.visible=true;
  t.m.position.set(ox+Math.sin(dir)*dist/2,1.25,oz+Math.cos(dir)*dist/2);
  t.m.rotation.set(0,dir,0); t.m.scale.set(1,1,dist);
  t.m.material.opacity=.9;
}
const flashes=[];
{
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const gr=g.createRadialGradient(32,32,0,32,32,30);
  gr.addColorStop(0,'rgba(255,240,190,1)');gr.addColorStop(1,'rgba(255,180,80,0)');
  g.fillStyle=gr;g.fillRect(0,0,64,64);
  const tex=new THREE.CanvasTexture(c);
  for(let i=0;i<4;i++){
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0,
      blending:THREE.AdditiveBlending,depthWrite:false}));
    sp.scale.setScalar(.7); scene.add(sp); flashes.push({sp,life:0});
  }
}
function spawnFlash(x,z){
  const f=flashes.find(f=>f.life<=0); if(!f)return;
  f.life=.05; f.sp.position.set(x,1.3,z); f.sp.material.opacity=1;
}
function updateFx(dt){
  for(const t of tracers){ if(t.life<=0)continue;
    t.life-=dt;
    if(t.life<=0){t.m.visible=false;continue;}
    t.m.material.opacity=t.life/.08*.9;
  }
  for(const f of flashes){ if(f.life<=0)continue;
    f.life-=dt;
    if(f.life<=0)f.sp.material.opacity=0;
  }
}

/* ================= радар ================= */
const MM_WORLD=HALF*2+120, MMC=512, MMS=MMC/MM_WORLD;
const mapCanvas=document.createElement('canvas'); mapCanvas.width=mapCanvas.height=MMC;
{
  const g=mapCanvas.getContext('2d');
  g.fillStyle='#0a0e16'; g.fillRect(0,0,MMC,MMC);
  const w2m=v=>(v+HALF+60)*MMS;
  for(let i=0;i<GRID;i++)for(let j=0;j<GRID;j++){
    const bx=-S+i*CELL+ROAD/2, bz=-S+j*CELL+ROAD/2;
    g.fillStyle=GH.has(i+','+j)?'#3a2420':parks.has(i+','+j)?'#1c3a22':'#151b26';
    g.fillRect(w2m(bx),w2m(bz),BLOCK*MMS,BLOCK*MMS);
  }
  g.fillStyle='#3c4552';
  for(let i=0;i<=GRID;i++){
    const r=-S+i*CELL;
    g.fillRect(w2m(r-ROAD/2),w2m(-HALF),ROAD*MMS,(HALF*2)*MMS);
    g.fillRect(w2m(-HALF),w2m(r-ROAD/2),(HALF*2)*MMS,ROAD*MMS);
  }
}
const radarC=document.getElementById('radar'), rctx=radarC.getContext('2d');
function drawRadar(){
  const RS=220,C=RS/2,RR=C-6,pp=playerPos(),ph=playerHeading();
  rctx.clearRect(0,0,RS,RS);
  rctx.save();
  rctx.beginPath(); rctx.arc(C,C,RR,0,Math.PI*2); rctx.clip();
  rctx.fillStyle='#0a0e16'; rctx.fillRect(0,0,RS,RS);
  rctx.translate(C,C); rctx.rotate(ph-Math.PI);
  const s=RR/150; rctx.scale(s,s);
  rctx.drawImage(mapCanvas,-(HALF+60)-pp.x,-(HALF+60)-pp.z,MM_WORLD,MM_WORLD);
  rctx.fillStyle='#ffb03a';
  for(const c of vehicles){
    if(c===vehDriven)continue;
    const dx=c.x-pp.x,dz=c.z-pp.z;
    if(dx*dx+dz*dz<160*160) rctx.fillRect(dx-1.6,dz-1.6,3.2,3.2);
  }
  rctx.fillStyle='#8fe8c0';
  for(let i=0;i<PED_N;i++){
    const p=peds[i]; if(p.dead)continue;
    const dx=p.px-pp.x,dz=p.pz-pp.z;
    if(dx*dx+dz*dz<120*120) rctx.fillRect(dx-1,dz-1,2,2);
  }
  rctx.fillStyle='#ff8080';
  for(let i=PED_N;i<TOTAL_PEDS;i++){
    const p=peds[i]; if(p.dead)continue;
    const dx=p.px-pp.x,dz=p.pz-pp.z;
    if(dx*dx+dz*dz<150*150) rctx.fillRect(dx-1.3,dz-1.3,2.6,2.6);
  }
  const o=missionBlip();
  if(o){
    let dx=(o.x-pp.x)*s, dz=(o.z-pp.z)*s;
    const dl=Math.hypot(dx,dz), max=RR-9;
    if(dl>max){dx*=max/dl;dz*=max/dl;}
    rctx.fillStyle=o.col;
    rctx.fillRect(dx-4,dz-4,8,8);
  }
  rctx.restore();
  rctx.save(); rctx.translate(C,C);
  rctx.beginPath(); rctx.moveTo(0,-10); rctx.lineTo(6.5,8); rctx.lineTo(0,3.5); rctx.lineTo(-6.5,8); rctx.closePath();
  rctx.fillStyle='#fff'; rctx.fill(); rctx.lineWidth=2; rctx.strokeStyle='rgba(255,176,58,.9)'; rctx.stroke();
  rctx.restore();
}

/* ================= звук ================= */
const AudioSys={
  ctx:null,master:null,muted:false,
  init(){
    if(this.ctx)return;
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return;
    const ctx=this.ctx=new AC();
    this.master=ctx.createGain(); this.master.gain.value=.8; this.master.connect(ctx.destination);
    this.osc1=ctx.createOscillator(); this.osc1.type='sawtooth';
    this.osc2=ctx.createOscillator(); this.osc2.type='square';
    this.filt=ctx.createBiquadFilter(); this.filt.type='lowpass'; this.filt.frequency.value=400; this.filt.Q.value=1.1;
    this.engGain=ctx.createGain(); this.engGain.gain.value=0;
    const g2=ctx.createGain();g2.gain.value=.5; const g3=ctx.createGain();g3.gain.value=.22;
    this.osc1.connect(g2); this.osc2.connect(g3); g2.connect(this.filt); g3.connect(this.filt);
    this.filt.connect(this.engGain); this.engGain.connect(this.master);
    const lfo=ctx.createOscillator();lfo.frequency.value=11; const lg=ctx.createGain();lg.gain.value=4;
    lfo.connect(lg); lg.connect(this.osc1.frequency); lfo.start();
    this.osc1.start(); this.osc2.start();
    const buf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    this.noiseBuf=buf;
    const ns=ctx.createBufferSource(); ns.buffer=buf; ns.loop=true;
    const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=850; bp.Q.value=.9;
    this.skidGain=ctx.createGain(); this.skidGain.gain.value=0;
    ns.connect(bp); bp.connect(this.skidGain); this.skidGain.connect(this.master); ns.start();
  },
  engine(rpm,load){
    if(!this.ctx)return; const t=this.ctx.currentTime, f=55+rpm*130+load*25;
    this.osc1.frequency.setTargetAtTime(f,t,.05);
    this.osc2.frequency.setTargetAtTime(f*.5,t,.05);
    this.filt.frequency.setTargetAtTime(250+rpm*1400,t,.08);
    this.engGain.gain.setTargetAtTime(mode==='play'&&paused?0:.09+load*.16+rpm*.06,t,.1);
  },
  skid(v){ if(this.ctx)this.skidGain.gain.setTargetAtTime(v,this.ctx.currentTime,.06); },
  thud(p){
    if(!this.ctx)return; const ctx=this.ctx,t=ctx.currentTime;
    const o=ctx.createOscillator();o.type='sine';
    o.frequency.setValueAtTime(90,t); o.frequency.exponentialRampToValueAtTime(38,t+.18);
    const g=ctx.createGain(); g.gain.setValueAtTime(Math.min(.9,p),t);
    g.gain.exponentialRampToValueAtTime(.001,t+.25);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.3);
    const n=ctx.createBufferSource();n.buffer=this.noiseBuf;
    const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=700;
    const ng=ctx.createGain();ng.gain.setValueAtTime(Math.min(.6,p*.7),t);
    ng.gain.exponentialRampToValueAtTime(.001,t+.15);
    n.connect(f);f.connect(ng);ng.connect(this.master);n.start(t);n.stop(t+.2);
  },
  batHit(){
    if(!this.ctx)return; const ctx=this.ctx,t=ctx.currentTime;
    const o=ctx.createOscillator();o.type='triangle';
    o.frequency.setValueAtTime(220,t); o.frequency.exponentialRampToValueAtTime(60,t+.12);
    const g=ctx.createGain(); g.gain.setValueAtTime(.5,t);
    g.gain.exponentialRampToValueAtTime(.001,t+.18);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.2);
    const n=ctx.createBufferSource();n.buffer=this.noiseBuf;
    const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=1800; f.Q.value=.6;
    const ng=ctx.createGain();ng.gain.setValueAtTime(.3,t);
    ng.gain.exponentialRampToValueAtTime(.001,t+.08);
    n.connect(f);f.connect(ng);ng.connect(this.master);n.start(t);n.stop(t+.12);
  },
  horn(){
    if(!this.ctx)return; const ctx=this.ctx,t=ctx.currentTime;
    [400,480].forEach(fq=>{
      const o=ctx.createOscillator();o.type='square';o.frequency.value=fq;
      const g=ctx.createGain();
      g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.11,t+.02);
      g.gain.setValueAtTime(.11,t+.22); g.gain.exponentialRampToValueAtTime(.0001,t+.38);
      o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.42);
    });
  },
  shot(kind){
    if(!this.ctx)return; const ctx=this.ctx,t=ctx.currentTime;
    const n=ctx.createBufferSource();n.buffer=this.noiseBuf;
    const f=ctx.createBiquadFilter();
    const g=ctx.createGain();
    if(kind==='a'){
      f.type='highpass'; f.frequency.value=500;
      g.gain.setValueAtTime(.6,t); g.gain.exponentialRampToValueAtTime(.001,t+.3);
      const o=ctx.createOscillator();o.type='sine';
      o.frequency.setValueAtTime(110,t); o.frequency.exponentialRampToValueAtTime(35,t+.25);
      const og=ctx.createGain();og.gain.setValueAtTime(.4,t);
      og.gain.exponentialRampToValueAtTime(.001,t+.3);
      o.connect(og);og.connect(this.master);o.start(t);o.stop(t+.32);
    }else{
      f.type=kind==='s'?'bandpass':'highpass'; f.frequency.value=kind==='s'?1800:900;
      g.gain.setValueAtTime(kind==='s'?.25:.4,t);
      g.gain.exponentialRampToValueAtTime(.001,t+(kind==='s'?.07:.13));
      const o=ctx.createOscillator();o.type='square';
      o.frequency.setValueAtTime(kind==='s'?240:160,t);
      o.frequency.exponentialRampToValueAtTime(60,t+.06);
      const og=ctx.createGain();og.gain.setValueAtTime(.16,t);
      og.gain.exponentialRampToValueAtTime(.001,t+.07);
      o.connect(og);og.connect(this.master);o.start(t);o.stop(t+.08);
    }
    n.connect(f);f.connect(g);g.connect(this.master); n.start(t); n.stop(t+.32);
  },
  chime(){
    if(!this.ctx)return; const ctx=this.ctx,t=ctx.currentTime;
    [660,880,1320].forEach((fq,i)=>{
      const o=ctx.createOscillator();o.type='sine';o.frequency.value=fq;
      const g=ctx.createGain();
      const t0=t+i*.11;
      g.gain.setValueAtTime(.0001,t0); g.gain.exponentialRampToValueAtTime(.14,t0+.02);
      g.gain.exponentialRampToValueAtTime(.0001,t0+.25);
      o.connect(g);g.connect(this.master);o.start(t0);o.stop(t0+.3);
    });
  },
  failS(){
    if(!this.ctx)return; const ctx=this.ctx,t=ctx.currentTime;
    const o=ctx.createOscillator();o.type='sawtooth';
    o.frequency.setValueAtTime(220,t); o.frequency.exponentialRampToValueAtTime(90,t+.4);
    const g=ctx.createGain();g.gain.setValueAtTime(.12,t);
    g.gain.exponentialRampToValueAtTime(.001,t+.45);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+.5);
  },
  toggle(){ this.muted=!this.muted; if(this.master)this.master.gain.value=this.muted?0:.8; return this.muted; }
};

/* ================= катсцены / речь ================= */
let cutState=null;
const subsEl=document.getElementById('subs');
const fadeEl=document.getElementById('fade');
let ruVoice=null;
function findVoice(){
  if(!('speechSynthesis' in window))return null;
  const all=speechSynthesis.getVoices();
  return all.find(v=>/ru/i.test(v.lang))||null;
}
if('speechSynthesis' in window){
  ruVoice=findVoice();
  speechSynthesis.onvoiceschanged=()=>{ruVoice=findVoice();};
}
function speak(text,onEnd){
  if(!('speechSynthesis' in window)){onEnd&&setTimeout(onEnd,1200);return;}
  try{
    speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);
    u.lang='ru-RU'; u.rate=.95; u.pitch=.85; u.volume=1;
    if(ruVoice)u.voice=ruVoice;
    u.onend=()=>onEnd&&onEnd();
    u.onerror=()=>onEnd&&onEnd();
    speechSynthesis.speak(u);
  }catch(e){onEnd&&setTimeout(onEnd,1200);}
}
function showSubs(text){subsEl.textContent=text;subsEl.classList.add('on');}
function hideSubs(){subsEl.classList.remove('on');}
function startCutscene(lines,onDone,cameraTarget,actor){
  if(cutState)return;
  cutState={lines,i:0,onDone,cameraTarget:cameraTarget||playerPos(),actor:actor||null,fb:0};
  document.body.classList.add('cut');
  fadeEl.classList.add('on');
  setTimeout(()=>fadeEl.classList.remove('on'),120);
  nextCutLine();
}
function nextCutLine(){
  const cs=cutState; if(!cs)return;
  if(cs.i>=cs.lines.length){endCutscene();return;}
  const ln=cs.lines[cs.i];
  showSubs(ln.text);
  let advanced=false;
  const adv=()=>{
    if(advanced||cutState!==cs)return;
    advanced=true; clearTimeout(cs.fb);
    hideSubs(); cs.i++;
    setTimeout(()=>{if(cutState===cs)nextCutLine();},140);
  };
  cs.fb=setTimeout(adv,ln.duration||3500);
  speak(ln.text,()=>setTimeout(adv,450));
}
function endCutscene(){
  const cs=cutState; if(!cs)return;
  clearTimeout(cs.fb);
  document.body.classList.remove('cut');
  hideSubs();
  const cb=cs.onDone;
  cutState=null;
  cb&&cb();
}

/* ================= оружие ================= */
const weapons=[
  {name:'РУКИ',rate:0,auto:false,spread:0,slug:null,speed:1.0,adsFov:0,kind:'fist',dmg:15},
  {name:'ПИСТОЛЕТ',rate:.28,auto:false,spread:.012,slug:'p',speed:.95,adsFov:40,kind:'gun',dmg:40},
  {name:'АВТОМАТ',rate:.095,auto:true,spread:.05,slug:'s',speed:.85,adsFov:34,kind:'gun',dmg:30},
  {name:'AWP',rate:1.15,auto:false,spread:.002,slug:'a',speed:.72,adsFov:20,kind:'gun',dmg:70},
  {name:'БИТА',rate:.55,auto:false,spread:0,slug:null,speed:.9,adsFov:0,kind:'bat',dmg:40}];
let wep=0, fireCd=0, gunEdge=false, gunHeldK=false, gunHeldM=false, ads=false, zoom=20;
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousedown',e=>{
  if(mode!=='play'||paused||cutState||constr.on)return;
  if(e.button===2){ if(ctrl==='foot'&&wep>0&&wep<4)ads=true; }
  else if(e.button===0&&ctrl==='foot'){ gunEdge=true; gunHeldM=true; }
});
addEventListener('mouseup',e=>{
  if(e.button===2)ads=false;
  if(e.button===0)gunHeldM=false;
});
addEventListener('wheel',e=>{
  if(mode==='play'&&!paused&&ctrl==='foot'&&wep===3&&ads)
    zoom=clamp(zoom+e.deltaY*0.02,8,32);
},{passive:true});
function confrontGhetto(g){
  g.everConfront=true;
  const pp=playerPos();
  g.yaw=Math.atan2(pp.x-g.px,pp.z-g.pz);
  shake=Math.min(2.6,shake+2.2); jolt=1.4; flashVal=Math.max(flashVal,.5);
  AudioSys.batHit();
  startCutscene(
    [{text:'Ты чё ахуел, нарываешься?',duration:3200}],
    ()=>{aggroGhetto(g.gang);toast('БАНДА АТАКУЕТ!');},
    {x:g.px,z:g.pz}, g);
}
function shoot(){
  if(wep===0||cutState)return;
  const w=weapons[wep];
  const pp=playerPos();
  if(w.kind==='bat'){
    batSwing=1; jolt=Math.max(jolt,.9);
    shake=Math.min(2.4,shake+1.1);
    AudioSys.batHit();
    let hitP=null,hitD=2.4;
    const dir=foot.camYaw;
    for(let i=0;i<TOTAL_PEDS;i++){
      const p=peds[i];
      if(p.dead)continue;
      const dx=p.px-pp.x,dz=p.pz-pp.z,d=Math.hypot(dx,dz);
      if(d>hitD||d<0.3)continue;
      if(Math.abs(angleDiff(Math.atan2(dx,dz),dir))<0.9){hitP=p;hitD=d;}
    }
    if(hitP){
      if(hitP.kind==='ghetto'&&!hitP.everConfront)confrontGhetto(hitP);
      else damagePed(hitP,w.dmg);
      if(mission.type==='contract'&&mission.state==='active'&&mission.target===hitP&&hitP.dead)mission.success=true;
    }
    return;
  }
  let sp=w.spread;
  if(wep===3)sp=ads?0.0008:0.07;
  else if(ads)sp*=0.3;
  let dir=foot.camYaw+rnd(-sp,sp);
  let hitP=null,hitD=40;
  for(let i=0;i<TOTAL_PEDS;i++){
    const p=peds[i];
    if(p.dead)continue;
    const dx=p.px-pp.x,dz=p.pz-pp.z,d=Math.hypot(dx,dz);
    if(d>60||d<0.5)continue;
    if(Math.abs(angleDiff(Math.atan2(dx,dz),dir))<(ads?0.14:0.1) && d<hitD){hitD=d;hitP=p;}
  }
  if(hitP){
    dir=Math.atan2(hitP.px-pp.x,hitP.pz-pp.z);
    damagePed(hitP,w.dmg);
    if(mission.type==='contract'&&mission.state==='active'&&mission.target===hitP&&hitP.dead)mission.success=true;
  }
  const fx=Math.sin(dir),fz=Math.cos(dir);
  spawnTracer(pp.x+fx*.7,pp.z+fz*.7,dir,hitP?hitD:34);
  spawnFlash(pp.x+fx*.9,pp.z+fz*.9);
  AudioSys.shot(w.slug);
  if(wep===3)lookPitch=clamp(lookPitch+0.012,-.3,.75);
  scarePeds(pp.x,pp.z,26);
}
function updateWeapon(dt){
  fireCd-=dt;
  batSwing=Math.max(0,batSwing-dt*2);
  const w=weapons[wep];
  const held=gunHeldK||gunHeldM;
  if(wep>0&&(w.auto?held:gunEdge)&&fireCd<=0){ shoot(); fireCd=w.rate; }
  gunEdge=false;
}

/* ================= миссии ================= */
let money=0;
const mission={state:'idle',type:null,phase:0,timer:0,reward:0,msgT:0,success:false,
  pickup:null,drop:null,packs:[],packI:0,cps:[],cpI:0,target:null,carTarget:null,dist:0};
let startPt=null;
const TYPE_NAMES={courier:'КУРЬЕР',contract:'КОНТРАКТ',cargo:'ГРУЗ',race:'ГОНКА',carjob:'ПЕРЕГОН'};
const markerG=new THREE.Group();
const ringMat=new THREE.MeshBasicMaterial({color:0xffb03a,transparent:true,opacity:.5,
  blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
const beamMat=new THREE.MeshBasicMaterial({color:0xffb03a,transparent:true,opacity:.22,
  blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
const ring=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.2,.8,24,1,true),ringMat);
ring.position.y=.4;
const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.6,70,12,1,true),beamMat);
beam.position.y=35;
markerG.add(ring,beam); markerG.visible=false; scene.add(markerG);
const followG=new THREE.Group();
const fRingMat=new THREE.MeshBasicMaterial({color:0xff3b30,transparent:true,opacity:.6,
  blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
const fBeamMat=new THREE.MeshBasicMaterial({color:0xff3b30,transparent:true,opacity:.3,
  blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
const fRing=new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.4,.5,16,1,true),fRingMat);
fRing.position.y=.3;
const fBeam=new THREE.Mesh(new THREE.CylinderGeometry(.4,.7,22,10,1,true),fBeamMat);
fBeam.position.y=11;
followG.add(fRing,fBeam); followG.visible=false; scene.add(followG);
const caseG=new THREE.Group();
{
  const m1=new THREE.MeshStandardMaterial({color:0x8a6a3c,roughness:.7});
  const m2=new THREE.MeshStandardMaterial({color:0x5a4228,roughness:.6});
  const b=new THREE.Mesh(new THREE.BoxGeometry(.55,.4,.35),m1); b.castShadow=true;
  const lid=new THREE.Mesh(new THREE.BoxGeometry(.56,.07,.36),m2); lid.position.y=.17;
  const s1=new THREE.Mesh(new THREE.BoxGeometry(.06,.41,.36),m2); s1.position.x=-.15;
  const s2=s1.clone(); s2.position.x=.15;
  caseG.add(b,lid,s1,s2); caseG.visible=false; scene.add(caseG);
}
function roadPoint(){
  let k,i,j;
  do{
    k=Math.floor(Math.random()*(GRID+1));
    if(Math.random()<.5){ i=k; j=Math.floor(Math.random()*GRID); }
    else{ j=k; i=Math.floor(Math.random()*GRID); }
  }while(GH.has(i+','+j));
  const r=-S+k*CELL;
  const t=rnd(-HALF+30,HALF-30);
  return Math.random()<.5?{x:t,z:r}:{x:r,z:t};
}
function roadPointFar(from,min){
  let p=roadPoint(),tries=0;
  while(Math.hypot(p.x-from.x,p.z-from.z)<min&&tries++<25)p=roadPoint();
  return p;
}
function setMarker(x,z,hex){
  markerG.visible=true; markerG.position.set(x,0,z);
  ringMat.color.setHex(hex); beamMat.color.setHex(hex);
}
function setFollow(x,z,hex){
  followG.visible=true; followG.position.set(x,0,z);
  fRingMat.color.setHex(hex); fBeamMat.color.setHex(hex);
}
function addMoney(v){
  money+=v;
  moneyEl.textContent='$ '+String(money).padStart(6,'0');
  moneyEl.classList.add('pop');
  setTimeout(()=>moneyEl.classList.remove('pop'),200);
}
function beginMission(type){
  mission.type=type; mission.state='active'; mission.phase=0; mission.success=false;
  const pp=playerPos();
  if(type==='courier'){
    mission.pickup=roadPointFar(pp,80);
    mission.drop=roadPointFar(mission.pickup,160);
    mission.dist=Math.hypot(mission.drop.x-mission.pickup.x,mission.drop.z-mission.pickup.z);
    mission.reward=Math.round((120+mission.dist*1.8)/5)*5;
    mission.timer=mission.dist/16+22;
  }else if(type==='contract'){
    const cands=peds.filter(p=>!p.dead&&p.kind!=='ghetto'&&Math.hypot(p.px-pp.x,p.pz-pp.z)>60);
    mission.target=cands[Math.floor(Math.random()*cands.length)]||peds[0];
    mission.reward=400; mission.timer=90;
  }else if(type==='cargo'){
    mission.packs=[]; let from=pp;
    for(let i=0;i<4;i++){ const p=roadPointFar(from,70); mission.packs.push(p); from=p; }
    mission.packI=0; mission.reward=350; mission.timer=140;
  }else if(type==='race'){
    mission.cps=[]; let from=pp;
    for(let i=0;i<5;i++){ const p=roadPointFar(from,60); mission.cps.push(p); from=p; }
    mission.cpI=0; mission.reward=300; mission.timer=80;
  }else if(type==='carjob'){
    const ai=npcCars.filter(c=>c.mode==='ai');
    mission.carTarget=ai[Math.floor(Math.random()*ai.length)];
    mission.carTarget.mode='parked'; mission.carTarget.v=0;
    mission.drop=roadPointFar(mission.carTarget,140);
    mission.reward=450; mission.timer=120;
  }
  toast('МИССИЯ: '+TYPE_NAMES[type]);
}
function missionBlip(){
  if(mission.state==='idle')return startPt?{x:startPt.x,z:startPt.z,col:'#ffb03a'}:null;
  if(mission.state!=='active')return null;
  switch(mission.type){
    case 'courier': return mission.phase===0
      ?{x:mission.pickup.x,z:mission.pickup.z,col:'#35e0ff'}
      :{x:mission.drop.x,z:mission.drop.z,col:'#ff8c2f'};
    case 'contract': return mission.target?{x:mission.target.px,z:mission.target.pz,col:'#ff3b30'}:null;
    case 'cargo': {const p=mission.packs[mission.packI];return{x:p.x,z:p.z,col:'#35e0ff'};}
    case 'race': {const p=mission.cps[mission.cpI];return{x:p.x,z:p.z,col:'#3fe06a'};}
    case 'carjob': return (vehDriven!==mission.carTarget||role!=='driver')
      ?{x:mission.carTarget.x,z:mission.carTarget.z,col:'#ffb03a'}
      :{x:mission.drop.x,z:mission.drop.z,col:'#ff8c2f'};
  }
  return null;
}
function updateMission(dt){
  const pp=playerPos();
  if(mission.state==='idle'){
    if(!startPt)startPt=roadPointFar(pp,60);
    setMarker(startPt.x,startPt.z,0xffb03a);
    followG.visible=false;
    const d=Math.hypot(pp.x-startPt.x,pp.z-startPt.z);
    missionEl.textContent='★ НА МИССИЮ — '+Math.round(d)+' м';
    missionEl.className='m-start';
    if(d<3.4){
      const types=['courier','contract','cargo','race','carjob'];
      beginMission(types[Math.floor(Math.random()*types.length)]);
    }
    return;
  }
  if(mission.state!=='active'){
    markerG.visible=false; followG.visible=false;
    mission.msgT-=dt;
    if(mission.msgT<=0){mission.state='idle';startPt=null;}
    return;
  }
  mission.timer-=dt;
  const tm=Math.max(0,mission.timer);
  const tstr=Math.floor(tm/60)+':'+String(Math.floor(tm%60)).padStart(2,'0');
  let done=false;
  if(mission.type==='courier'){
    if(mission.phase===0){
      setMarker(mission.pickup.x,mission.pickup.z,0x35e0ff); followG.visible=false;
      const d=Math.hypot(pp.x-mission.pickup.x,pp.z-mission.pickup.z);
      missionEl.textContent='📦 КУРЬЕР: забери кейс — '+Math.round(d)+' м · '+tstr;
      missionEl.className='m-pick';
      if(d<3.4){mission.phase=1;AudioSys.chime();}
    }else{
      setMarker(mission.drop.x,mission.drop.z,0xff8c2f); followG.visible=false;
      const d=Math.hypot(pp.x-mission.drop.x,pp.z-mission.drop.z);
      missionEl.textContent='📦 КУРЬЕР: доставь кейс — '+Math.round(d)+' м · '+tstr;
      missionEl.className='m-del';
      if(d<3.4)done=true;
    }
  }else if(mission.type==='contract'){
    markerG.visible=false;
    const t=mission.target;
    if(t&&!t.dead)setFollow(t.px,t.pz,0xff3b30); else followG.visible=false;
    missionEl.textContent='🎯 КОНТРАКТ: устрани цель · '+tstr;
    missionEl.className='m-del';
    if(mission.success||(t&&t.dead))done=true;
  }else if(mission.type==='cargo'){
    const p=mission.packs[mission.packI];
    setMarker(p.x,p.z,0x35e0ff); followG.visible=false;
    const d=Math.hypot(pp.x-p.x,pp.z-p.z);
    missionEl.textContent='📦 ГРУЗ '+(mission.packI+1)+'/4 — '+Math.round(d)+' м · '+tstr;
    missionEl.className='m-pick';
    if(d<3.2){mission.packI++;AudioSys.chime();
      if(mission.packI>=4)done=true;}
  }else if(mission.type==='race'){
    const p=mission.cps[mission.cpI];
    setMarker(p.x,p.z,0x3fe06a); followG.visible=false;
    const d=Math.hypot(pp.x-p.x,pp.z-p.z);
    missionEl.textContent='🏁 ГОНКА '+(mission.cpI+1)+'/5 — '+Math.round(d)+' м · '+tstr;
    missionEl.className='m-ok';
    if(d<4.5){mission.cpI++;AudioSys.chime();
      if(mission.cpI>=5)done=true;}
  }else if(mission.type==='carjob'){
    if(vehDriven!==mission.carTarget||role!=='driver'){
      markerG.visible=false;
      setFollow(mission.carTarget.x,mission.carTarget.z,0xffb03a);
      const d=Math.hypot(pp.x-mission.carTarget.x,pp.z-mission.carTarget.z);
      missionEl.textContent='🔑 ПЕРЕГОН: угни помеченную машину — '+Math.round(d)+' м · '+tstr;
      missionEl.className='m-start';
    }else{
      followG.visible=false;
      setMarker(mission.drop.x,mission.drop.z,0xff8c2f);
      const d=Math.hypot(pp.x-mission.drop.x,pp.z-mission.drop.z);
      missionEl.textContent='🔑 ПЕРЕГОН: доставь машину — '+Math.round(d)+' м · '+tstr;
      missionEl.className='m-del';
      if(d<4.5)done=true;
    }
  }
  if(done){
    addMoney(mission.reward);
    mission.state='done'; mission.msgT=3;
    missionEl.textContent='✔ МИССИЯ ВЫПОЛНЕНА  +$'+mission.reward;
    missionEl.className='m-ok';
    AudioSys.chime();
  }else if(mission.timer<=0){
    mission.state='fail'; mission.msgT=3;
    missionEl.textContent='✖ ВРЕМЯ ВЫШЛО';
    missionEl.className='m-fail';
    AudioSys.failS();
  }
  markerG.rotation.y+=dt*1.2;
  ring.scale.setScalar(1+Math.sin(elapsed*3)*.08);
}

/* ================= состояние ================= */
const state={x:hero.x,z:hero.z,vx:0,vz:0,heading:hero.heading,steer:0,steerVis:0,lat:0,aFsm:0,spin:0,drifting:false};
let mode='attract', ctrl='car', role='driver', passCar=null, paused=false, camMode=0;
let shake=0, flashVal=0, elapsed=0, lastDistrict='', smokeAcc=0, eCooldown=0, toastT=null;
let vehDriven=hero;
let lookYaw=hero.heading, lookPitch=.18;
let inGhettoEntered=false;
let carGY=0;
const finePointer=matchMedia('(pointer:fine)').matches;
const input={up:false,down:false,left:false,right:false,hand:false,run:false};
function playerPos(){ return (mode==='play'&&ctrl==='foot')?{x:foot.x,z:foot.z}:{x:state.x,z:state.z}; }
function playerHeading(){ return (mode==='play'&&ctrl==='foot')?foot.yaw:state.heading; }
function lockPointer(){
  if(finePointer&&document.pointerLockElement!==renderer.domElement)
    renderer.domElement.requestPointerLock&&renderer.domElement.requestPointerLock();
}
document.addEventListener('pointerlockchange',()=>{
  if(!document.pointerLockElement&&mode==='play'&&!paused&&finePointer&&!constr.on)setPause(true);
});
addEventListener('mousemove',e=>{
  if(document.pointerLockElement!==renderer.domElement||cutState||constr.on)return;
  lookYaw-=e.movementX*0.0026;
  lookPitch=clamp(lookPitch-e.movementY*0.0022,-.3,.75);
});
renderer.domElement.addEventListener('pointerdown',()=>{
  if(mode==='play'&&!paused&&finePointer&&document.pointerLockElement!==renderer.domElement&&!constr.on)lockPointer();
});

const keymap={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',
  KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',
  ShiftLeft:'run',ShiftRight:'run'};
addEventListener('keydown',e=>{
  if(e.code==='F2'&&mode==='play'){ e.preventDefault(); setConstr(!constr.on); return; }
  if(constr.on){ constrKey(e); return; }
  if(keymap[e.code]!==undefined)input[keymap[e.code]]=true;
  if(e.code==='Space'){
    if(mode==='play'&&!paused&&ctrl==='foot'&&!cutState){ if(!e.repeat)gunEdge=true; gunHeldK=true; }
    else input.hand=true;
    e.preventDefault();
  }
  if(e.code==='Enter'){ if(mode==='attract')startGame(); else if(paused)setPause(false); }
  if(e.code==='Escape'&&mode==='play'&&!paused&&!document.pointerLockElement)setPause(true);
  if(mode!=='play'||paused||cutState)return;
  if(e.code==='KeyE'&&eCooldown<=0){ ctrl==='car'?exitCar():tryEnter(); }
  if(e.code==='KeyC'&&ctrl==='car')camMode=(camMode+1)%3;
  if(e.code==='KeyF'&&ctrl==='car'){lightsOn=!lightsOn;applyLights();}
  if(e.code==='KeyH'&&ctrl==='car'){AudioSys.horn();scarePeds(playerPos().x,playerPos().z,15);}
  if(e.code==='KeyM')AudioSys.toggle();
  if(e.code==='KeyR'&&ctrl==='car'&&role==='driver')towTruck();
  if(e.code.startsWith('Digit')){
    const n=parseInt(e.code.slice(-1));
    if(n>=1&&n<=5){ wep=n-1; if(wep===0||wep===4)ads=false; setWeaponModels(); updateWepHud(); }
  }
});
addEventListener('keyup',e=>{
  if(keymap[e.code]!==undefined)input[keymap[e.code]]=false;
  if(e.code==='Space'){input.hand=false;gunHeldK=false;}
});
document.querySelectorAll('#touch button').forEach(b=>{
  const k=b.dataset.k;
  if(k==='fire'){
    b.addEventListener('pointerdown',e=>{e.preventDefault();gunEdge=true;gunHeldK=true;});
    b.addEventListener('pointerup',e=>{e.preventDefault();gunHeldK=false;});
    return;
  }
  const on=e=>{e.preventDefault();input[k]=true;}, off=e=>{e.preventDefault();input[k]=false;};
  b.addEventListener('pointerdown',on); b.addEventListener('pointerup',off);
  b.addEventListener('pointerleave',off); b.addEventListener('pointercancel',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());
});

/* ================= посадка ================= */
const $=id=>document.getElementById(id);
const modeHint=$('modeHint'), speedo=$('speedo'), moneyEl=$('money'),
      missionEl=$('mission'), wepEl=$('wep'),
      w1=$('w1'), w2=$('w2'), w3=$('w3'), w4=$('w4'), w5=$('w5'),
      hpBar=$('hpBar');
function updateWepHud(){
  [w1,w2,w3,w4,w5].forEach((el,i)=>el.classList.toggle('on',wep===i));
}
function hudMode(){
  speedo.classList.toggle('off',ctrl!=='car');
  wepEl.classList.toggle('off',ctrl!=='foot');
  if(ctrl==='car')
    modeHint.innerHTML=role==='passenger'
      ? '<kbd>E</kbd> выйти · ты пассажир'
      : '<kbd>E</kbd> выйти из машины';
  else
    modeHint.innerHTML='<kbd>1‑5</kbd> оружие · <kbd>ПКМ</kbd> прицел · <kbd>ЛКМ</kbd> огонь · <kbd>E</kbd> сесть · <kbd>SHIFT</kbd> бег';
}
function toast(html){
  modeHint.innerHTML=html; modeHint.classList.add('hot');
  clearTimeout(toastT);
  toastT=setTimeout(()=>{modeHint.classList.remove('hot');hudMode();},1500);
}
function ejectDriver(v){
  let best=null,bd=-1;
  for(let i=0;i<TOTAL_PEDS;i++){ const p=peds[i]; if(p.dead)continue;
    const dx=p.px-v.x,dz=p.pz-v.z,d2=dx*dx+dz*dz;
    if(d2>bd){bd=d2;best=p;} }
  if(!best)return;
  const fwd={x:Math.sin(v.heading),z:Math.cos(v.heading)};
  const left={x:fwd.z,z:-fwd.x};
  best.px=v.x+left.x*2.4; best.pz=v.z+left.z*2.4;
  const i=clamp(Math.round((best.px+S-CELL/2)/CELL),0,GRID-1);
  const j=clamp(Math.round((best.pz+S-CELL/2)/CELL),0,GRID-1);
  best.bx=-S+i*CELL+CELL/2; best.bz=-S+j*CELL+CELL/2; best.ph=26;
  best.mode='panic'; best.calm=0; best.phase=0;
  best.yaw=Math.atan2(left.x,left.z)+rnd(-.5,.5);
}
function forceExitToFoot(){
  const v=vehDriven||passCar;
  if(!v)return;
  if(role==='driver'){
    v.x=state.x; v.z=state.z; v.heading=state.heading; v.v=0; v.mode='parked';
    if(v.kind!=='hero'){ v.hidden=false; spareCar.group.visible=false; }
    setRigParent(car.group);
  }
  const fwd={x:Math.sin(state.heading),z:Math.cos(state.heading)};
  foot.x=state.x+fwd.z*2.4; foot.z=state.z-fwd.x*2.4;
  foot.yaw=state.heading; foot.camYaw=lookYaw; foot.phase=0;
  vehDriven=null; passCar=null; role='driver'; ctrl='foot'; eCooldown=.8;
  ads=false; playerPed.g.visible=true;
  applyLights(); hudMode();
}
function ghettoDragScene(v,g){
  state.vx=0;state.vz=0;
  startCutscene(
    [{text:'А ну вылезай, быстро!',duration:2400},
     {text:'Я тебе покажу, как тачки воровать!',duration:2600}],
    ()=>{
      if(ctrl==='car')forceExitToFoot();
      playerHP=Math.max(10,playerHP-30);
      shake=Math.min(2.5,shake+1.6); jolt=1.2; flashVal=Math.max(flashVal,.6);
      AudioSys.batHit();
      aggroGhetto(g.gang);
    },
    {x:v.x,z:v.z}, g);
}
function ghettoPassengerScene(v){
  let g=null,bd=1e9;
  for(const p of ghPeds){ if(p.dead)continue;
    const dx=p.px-v.x,dz=p.pz-v.z,d2=dx*dx+dz*dz;
    if(d2<bd){bd=d2;g=p;} }
  if(!g){return false;}
  state.vx=0;state.vz=0;
  startCutscene(
    [{text:'Эй, вылезай из моей машины!',duration:2400},
     {text:'Последний раз говорю по‑хорошему!',duration:2400}],
    ()=>{
      if(ctrl==='car'){
        forceExitToFoot();
        playerHP=Math.max(10,playerHP-20);
        shake=Math.min(2,shake+1); jolt=1; flashVal=Math.max(flashVal,.5);
        AudioSys.batHit();
      }
      aggroGhetto(g.gang);
    },
    {x:v.x,z:v.z}, g);
  return true;
}
function tryEnter(){
  let best=null,bd=3.6*3.6;
  for(const v of vehicles){
    const dx=v.x-foot.x,dz=v.z-foot.z,d2=dx*dx+dz*dz;
    if(d2<bd){bd=d2;best=v;}
  }
  if(!best)return;
  const fwd={x:Math.sin(best.heading),z:Math.cos(best.heading)};
  const left={x:fwd.z,z:-fwd.x};
  const rel={x:foot.x-best.x,z:foot.z-best.z};
  const driverSide=(rel.x*left.x+rel.z*left.z)>0;
  ads=false;
  if(driverSide){
    if(best.kind==='npc'&&best.mode==='ai')ejectDriver(best);
    let owner=null;
    if(best.kind==='gh'&&best.mode==='parked'){
      let obd=1e9;
      for(const p of ghPeds){ if(p.dead)continue;
        const d2=(p.px-best.x)**2+(p.pz-best.z)**2;
        if(d2<obd){obd=d2;owner=p;} }
      if(owner&&obd<30*30){owner.dragCar=best;owner.hostile=true;owner.aggro=999;}
    }
    best.mode='player'; vehDriven=best; role='driver'; passCar=null;
    state.x=best.x; state.z=best.z; state.heading=best.heading;
    const vF=best.v||0;
    state.vx=fwd.x*vF; state.vz=fwd.z*vF;
    state.steer=0;state.steerVis=0;state.lat=0;state.aFsm=0;state.spin=0;state.drifting=false;
    lookYaw=best.heading; lookPitch=.18;
    if(best.kind!=='hero'){
      best.hidden=true;
      spareCar.bodyM.color.set(best.colorHex);
      spareCar.group.visible=true;
      setRigParent(spareCar.group);
    }else setRigParent(car.group);
    ctrl='car'; eCooldown=.7;
    playerPed.g.visible=false;
    applyLights(); hudMode();
    if(best.kind==='gh')toast(owner?'УГОН! ХОЗЯИН БЕЖИТ — ГАЗУЙ!':'УГОН! МАШИНА ТВОЯ');
    else if(best.kind==='npc')toast('УГОН! МАШИНА ТВОЯ');
  }else{
    if(best.kind==='gh'){
      if(ghettoPassengerScene(best))return;
    }
    vehDriven=best; role='passenger'; passCar=best;
    ctrl='car'; eCooldown=.7;
    playerPed.g.visible=false;
    hudMode(); toast('ТЫ ПАССАЖИР');
  }
}
function exitCar(){
  const v=vehDriven;
  if(role==='driver'){
    v.x=state.x; v.z=state.z; v.heading=state.heading; v.v=0; v.mode='parked';
    if(v.kind!=='hero'){ v.hidden=false; spareCar.group.visible=false; }
    setRigParent(car.group);
  }
  const fwd={x:Math.sin(state.heading),z:Math.cos(state.heading)};
  foot.x=state.x+fwd.z*2.4; foot.z=state.z-fwd.x*2.4;
  foot.yaw=state.heading; foot.camYaw=lookYaw; foot.phase=0;
  collideFoot();
  foot.x=clamp(foot.x,-EDGE,EDGE); foot.z=clamp(foot.z,-EDGE,EDGE);
  vehDriven=null; passCar=null; role='driver'; ctrl='foot'; eCooldown=.7;
  ads=false;
  playerPed.g.visible=true;
  applyLights(); hudMode();
}
function respawnPlayer(){
  foot.x=garC.x; foot.z=garC.z+6; foot.yaw=0; foot.camYaw=0; foot.phase=0;
  playerHP=100;
  if(ctrl==='car')forceExitToFoot();
  ctrl='foot'; playerPed.g.visible=true;
  hudMode();
  toast('ТЫ ОТКЛЮЧИЛСЯ. РЕСПАВН У ГАРАЖЕЙ');
  for(const p of ghPeds){p.aggro=0;p.hostile=false;p.dragCar=null;}
}

/* ================= физика машины ================= */
function physics(dt){
  const fwd={x:Math.sin(state.heading),z:Math.cos(state.heading)};
  const right={x:-fwd.z,z:fwd.x};
  let vF=state.vx*fwd.x+state.vz*fwd.z;
  state.lat=state.vx*right.x+state.vz*right.z;
  const gas=input.up, brake=input.down;
  let aF=0;
  if(gas)aF+=vF<-0.5?30:13;
  if(brake)aF+=vF>0.5?-26:-10;
  if(!gas&&!brake)aF+=-vF*0.35;
  if(input.hand)aF+=-vF*2.2;
  vF=clamp(vF+aF*dt,-13,47);
  let grip=input.hand?1.5:8;
  if(Math.abs(state.lat)>11)grip=Math.min(grip,3.2);
  state.lat*=Math.max(0,1-grip*dt);
  const steerIn=(input.right?1:0)-(input.left?1:0);
  state.steer=THREE.MathUtils.damp(state.steer,steerIn*(.5/(1+Math.abs(vF)*.028)),10,dt);
  state.steerVis=THREE.MathUtils.damp(state.steerVis,steerIn*.45,10,dt);
  state.heading-=Math.tan(state.steer)*(vF/7)*dt;
  state.vx=fwd.x*vF+right.x*state.lat;
  state.vz=fwd.z*vF+right.z*state.lat;
  state.x+=state.vx*dt; state.z+=state.vz*dt;
  collide();
  state.aFsm+=(aF-state.aFsm)*Math.min(1,dt*4);
  state.spin+=vF*dt/.38;
  state.drifting=(Math.abs(state.lat)>4.5&&Math.abs(vF)>7)||(input.hand&&Math.abs(vF)>10);
  if(state.drifting){
    smokeAcc+=dt*30;
    while(smokeAcc>1){smokeAcc--;
      const sgn=Math.random()<.5?-.85:.85;
      puff(state.x-fwd.x*1.5+right.x*sgn, state.z-fwd.z*1.5+right.z*sgn);
    }
  }
  carGY=THREE.MathUtils.damp(carGY,sidewalkY(state.x,state.z),10,dt);
}
function onImpact(v){
  shake=Math.min(2.2,shake+v*.09);
  flashVal=Math.min(.65,v*.05);
  AudioSys.thud(v*.12);
  if(v>9)for(let i=0;i<6;i++)puff(state.x+rnd(-1.5,1.5),state.z+rnd(-1.5,1.5),1.4);
}
function collide(){
  const r=CAR_R_WALL;
  for(const b of colliders){
    if(state.x<b.x0-r||state.x>b.x1+r||state.z<b.z0-r||state.z>b.z1+r)continue;
    const cx=clamp(state.x,b.x0,b.x1), cz=clamp(state.z,b.z0,b.z1);
    let dx=state.x-cx, dz=state.z-cz; const d2=dx*dx+dz*dz;
    if(d2>=r*r)continue;
    let d=Math.sqrt(d2),nx,nz;
    if(d<1e-4){
      const l=state.x-b.x0, rr=b.x1-state.x, t=state.z-b.z0, bt=b.z1-state.z;
      const m=Math.min(l,rr,t,bt);
      if(m===l){nx=-1;nz=0;}else if(m===rr){nx=1;nz=0;}else if(m===t){nx=0;nz=-1;}else{nx=0;nz=1;}
    } else {nx=dx/d;nz=dz/d;}
    state.x+=nx*(r-d); state.z+=nz*(r-d);
    const vn=state.vx*nx+state.vz*nz;
    if(vn<0){ state.vx-=nx*vn*1.7; state.vz-=nz*vn*1.7; if(-vn>2)onImpact(-vn); }
  }
  for(const v of vehicles){
    if(v===vehDriven)continue;
    const dx=state.x-v.x, dz=state.z-v.z, d2=dx*dx+dz*dz, rr=CAR_R_CAR;
    if(d2>=rr*rr||d2<1e-6)continue;
    const d=Math.sqrt(d2), nx=dx/d, nz=dz/d;
    state.x+=nx*(rr-d); state.z+=nz*(rr-d);
    const vn=state.vx*nx+state.vz*nz;
    if(vn<0){ state.vx-=nx*vn*1.4; state.vz-=nz*vn*1.4; if(-vn>2)onImpact(-vn*.8); }
  }
  const L=EDGE;
  if(state.x<-L){state.x=-L;if(state.vx<0){onImpact(Math.abs(state.vx)*.4);state.vx*=-.3;}}
  if(state.x>L){state.x=L;if(state.vx>0){onImpact(state.vx*.4);state.vx*=-.3;}}
  if(state.z<-L){state.z=-L;if(state.vz<0){onImpact(Math.abs(state.vz)*.4);state.vz*=-.3;}}
  if(state.z>L){state.z=L;if(state.vz>0){onImpact(state.vz*.4);state.vz*=-.3;}}
}
function towTruck(){
  let best=null,bd=1e9;
  for(let i=0;i<=GRID;i++){
    const r=-S+i*CELL;
    const dx=Math.abs(state.x-r); if(dx<bd){bd=dx;best={axis:'z',line:r};}
    const dz=Math.abs(state.z-r); if(dz<bd){bd=dz;best={axis:'x',line:r};}
  }
  const fwd={x:Math.sin(state.heading),z:Math.cos(state.heading)};
  if(best.axis==='x'){ state.z=best.line+2.6*Math.sign(fwd.x||1); state.heading=fwd.x>=0?Math.PI/2:-Math.PI/2; }
  else{ state.x=best.line-2.6*Math.sign(fwd.z||1); state.heading=fwd.z>=0?0:Math.PI; }
  state.vx=state.vz=0;
  for(let i=0;i<8;i++)puff(state.x+rnd(-2,2),state.z+rnd(-2,2),1.6);
}

/* ================= ходьба ================= */
function collideFoot(){
  const r=.35;
  for(const b of colliders){
    const cx=clamp(foot.x,b.x0,b.x1), cz=clamp(foot.z,b.z0,b.z1);
    const dx=foot.x-cx, dz=foot.z-cz, d2=dx*dx+dz*dz;
    if(d2>=r*r||d2<1e-8)continue;
    const d=Math.sqrt(d2);
    foot.x+=dx/d*(r-d); foot.z+=dz/d*(r-d);
  }
}
function updateFoot(dt){
  foot.camYaw=lookYaw;
  const sp=(input.run?7.4:4.3)*weapons[wep].speed*(ads?0.55:1);
  const ix=(input.right?1:0)-(input.left?1:0);
  const iz=(input.up?1:0)-(input.down?1:0);
  const f={x:Math.sin(foot.camYaw),z:Math.cos(foot.camYaw)};
  const r={x:-f.z,z:f.x};
  let mx=f.x*iz+r.x*ix, mz=f.z*iz+r.z*ix;
  const l=Math.hypot(mx,mz);
  if(l>0.01){
    mx/=l;mz/=l;
    foot.x+=mx*sp*dt; foot.z+=mz*sp*dt;
    foot.yaw=dampAngle(foot.yaw,Math.atan2(mx,mz),12,dt);
    foot.phase+=sp*dt*2.4;
  }
  collideFoot();
  for(const v of vehicles){
    const dx=foot.x-v.x,dz=foot.z-v.z,d2=dx*dx+dz*dz,rr=FOOT_R_CAR;
    if(d2<rr*rr&&d2>1e-6){const d=Math.sqrt(d2);foot.x+=dx/d*(rr-d);foot.z+=dz/d*(rr-d);}
  }
  foot.x=clamp(foot.x,-EDGE,EDGE); foot.z=clamp(foot.z,-EDGE,EDGE);
  updateWeapon(dt);
}

/* ================= ИИ транспорта ================= */
function signalAhead(c){
  const kIdx=c.dir>0?Math.ceil((c.p+0.01+S)/CELL):Math.floor((c.p-0.01+S)/CELL);
  if(kIdx<0||kIdx>GRID)return null;
  const cross=-S+kIdx*CELL;
  const stopP=cross-c.dir*(ROAD/2+5.0);
  const dist=(stopP-c.p)*c.dir;
  if(dist<-3||dist>60)return null;
  const jIdx=Math.round((c.road+S)/CELL);
  return {dist,col:signalColor(kIdx,jIdx,c.axis)};
}
function obstacleAhead(c){
  const sh=Math.sin(c.heading),ch=Math.cos(c.heading);
  let best=-1;
  for(const v of vehicles){
    if(v===c)continue;
    const dx=v.x-c.x,dz=v.z-c.z;
    const fw=dx*sh+dz*ch, lt=dx*(-ch)+dz*sh;
    if(fw>0.5&&fw<9&&Math.abs(lt)<2.1&&(best<0||fw<best))best=fw;
  }
  return best;
}
function writeCarMesh(c,i,B,C,F,Rr,W,offArr){
  dummy.position.set(c.x,sidewalkY(c.x,c.z),c.z); dummy.rotation.set(0,c.heading,0); dummy.updateMatrix();
  B.setMatrixAt(i,dummy.matrix); C.setMatrixAt(i,dummy.matrix);
  /* наклон капота для гетто-тачки */
  if(B===gBody){
    const hoodM=new THREE.Matrix4().multiplyMatrices(dummy.matrix,new THREE.Matrix4().makeRotationX(-.28));
    gHood.setMatrixAt(i,hoodM);
    /* спойлер — без наклона капота */
    const spM=new THREE.Matrix4().copy(dummy.matrix).multiply(new THREE.Matrix4().makeTranslation(0,0,0));
    gSp.setMatrixAt(i,spM);
  }
  F.setMatrixAt(i,dummy.matrix); Rr.setMatrixAt(i,dummy.matrix);
  const cy=Math.cos(c.heading), sy=Math.sin(c.heading);
  for(let k2=0;k2<4;k2++){
    const o=offArr[k2];
    dummy.position.set(c.x+o[0]*cy+o[1]*sy, sidewalkY(c.x,c.z)+.38, c.z-o[0]*sy+o[1]*cy);
    dummy.rotation.set(0,c.heading,0); dummy.updateMatrix();
    W.setMatrixAt(i*4+k2,dummy.matrix);
  }
  if(B===gBody){
    /* передние фары — две штуки */
    const fwd={x:Math.sin(c.heading),z:Math.cos(c.heading)};
    const left={x:-fwd.z,z:fwd.x};
    dummy.position.set(c.x+left.x*.7+fwd.x*2.26, sidewalkY(c.x,c.z)+.62, c.z+left.z*.7+fwd.z*2.26);
    dummy.rotation.set(0,c.heading,0); dummy.updateMatrix();
    gFr.setMatrixAt(i*2,dummy.matrix);
    dummy.position.set(c.x-left.x*.7+fwd.x*2.26, sidewalkY(c.x,c.z)+.62, c.z-left.z*.7+fwd.z*2.26);
    dummy.rotation.set(0,c.heading,0); dummy.updateMatrix();
    gFr.setMatrixAt(i*2+1,dummy.matrix);
    /* задние фонари */
    dummy.position.set(c.x+left.x*.6-fwd.x*2.26, sidewalkY(c.x,c.z)+.6, c.z+left.z*.6-fwd.z*2.26);
    dummy.rotation.set(0,c.heading,0); dummy.updateMatrix();
    gRe.setMatrixAt(i*2,dummy.matrix);
    dummy.position.set(c.x-left.x*.6-fwd.x*2.26, sidewalkY(c.x,c.z)+.6, c.z-left.z*.6-fwd.z*2.26);
    dummy.rotation.set(0,c.heading,0); dummy.updateMatrix();
    gRe.setMatrixAt(i*2+1,dummy.matrix);
  }
}
function updateVehicles(dt){
  const EDGEZ=HALF-12;
  const footActive=mode==='play'&&ctrl==='foot'&&!paused;
  if(vehDriven&&role==='driver'){
    vehDriven.x=state.x; vehDriven.z=state.z; vehDriven.heading=state.heading;
    vehDriven.v=Math.hypot(state.vx,state.vz);
  }
  const step=(c)=>{
    if(c.mode!=='ai')return;
    /* кастомный маршрут из конструктора */
    if(c.customRoute&&c.customRoute.length>1){
      const t=c.customRoute[c.crI%c.customRoute.length];
      const dx=t.x-c.x,dz=t.z-c.z,d=Math.hypot(dx,dz);
      if(d<3)c.crI=(c.crI+1)%c.customRoute.length;
      else{
        c.heading=dampAngle(c.heading,Math.atan2(dx,dz),2.5,dt);
        c.v=c.cruise||9;
        c.x+=Math.sin(c.heading)*c.v*dt; c.z+=Math.cos(c.heading)*c.v*dt;
      }
      return;
    }
    let target=c.cruise;
    const sig=signalAhead(c);
    if(sig){
      if(sig.col==='red'){
        if(sig.dist<26)target=Math.min(target,Math.max(0,(sig.dist-1.0)*0.4));
        if(sig.dist<0.8)target=0;
      }else if(sig.col==='yellow'){
        if(sig.dist>5&&sig.dist<26)target=0;
      }
    }
    const ob=obstacleAhead(c);
    if(ob>0&&ob<9)target=Math.min(target,Math.max(0,(ob-5.0)*0.5));
    const atEdge=(c.dir>0&&c.p>c.pMax)||(c.dir<0&&c.p<c.pMin);
    if(atEdge)target=0;
    if(footActive){
      const sh=Math.sin(c.heading),ch=Math.cos(c.heading);
      const dx=foot.x-c.x,dz=foot.z-c.z;
      const fw=dx*sh+dz*ch, lt=dx*(-ch)+dz*sh;
      if(fw>0&&fw<12&&Math.abs(lt)<2.3)target=0;
      if(fw<1.6&&Math.abs(lt)<1.2&&c.v>4){
        const dl=Math.hypot(dx,dz)||1;
        foot.x+=dx/dl*.5; foot.z+=dz/dl*.5;
        c.v*=.25; shake=Math.min(1.5,shake+.3); flashVal=Math.max(flashVal,.2);
        AudioSys.thud(.3);
      }
    }
    if(c.v<target)c.v=Math.min(target,c.v+6*dt);
    else c.v=Math.max(target,c.v-20*dt);
    if(sig&&sig.col==='red'&&sig.dist<0.8)c.v=Math.min(c.v,0);
    /* РАЗВОРОТ: когда доехали до края и скорость 0 — делаем U-turn */
    if(c.turn>=0){
      c.turn=Math.min(1,c.turn+dt/1.3);
      const e2=c.turn*c.turn*(3-2*c.turn);
      const from=signedLat(c,c.turnOldDir), to=signedLat(c,-c.turnOldDir);
      c.latOff=from+(to-from)*e2;
      c.heading=c.turnBaseH+Math.PI*e2;
      c.v=0;
      if(c.turn>=1){c.dir=-c.turnOldDir;c.turn=-1;c.latOff=signedLat(c,c.dir);}
    }else{
      c.latOff=signedLat(c,c.dir);
      if(c.v<0.05&&atEdge){c.turn=0;c.turnOldDir=c.dir;c.turnBaseH=c.heading;}
    }
    c.p+=c.v*c.dir*dt;
    c.p=clamp(c.p,c.pMin,c.pMax);
    if(c.axis==='x'){c.x=c.p;c.z=c.road+c.latOff;}
    else{c.z=c.p;c.x=c.road+c.latOff;}
    if(c.turn<0)
      c.heading=c.dir>0?(c.axis==='x'?Math.PI/2:0):(c.axis==='x'?-Math.PI/2:Math.PI);
  };
  for(let i=0;i<npcCars.length;i++){
    const c=npcCars[i];
    if(c.hidden){
      tBody.setMatrixAt(i,zeroM); tCab.setMatrixAt(i,zeroM);
      tFr.setMatrixAt(i,zeroM);   tRe.setMatrixAt(i,zeroM);
      for(let k2=0;k2<4;k2++)tWh.setMatrixAt(i*4+k2,zeroM);
      continue;
    }
    step(c);
    writeCarMesh(c,i,tBody,tCab,tFr,tRe,tWh,wOff);
  }
  for(let i=0;i<ghCars.length;i++){
    const c=ghCars[i];
    if(c.hidden){
      gBody.setMatrixAt(i,zeroM); gCab.setMatrixAt(i,zeroM); gHood.setMatrixAt(i,zeroM);
      gFr.setMatrixAt(i*2,zeroM); gFr.setMatrixAt(i*2+1,zeroM);
      gRe.setMatrixAt(i*2,zeroM); gRe.setMatrixAt(i*2+1,zeroM);
      gSp.setMatrixAt(i,zeroM);
      for(let k2=0;k2<4;k2++)gWh.setMatrixAt(i*4+k2,zeroM);
      continue;
    }
    step(c);
    writeCarMesh(c,i,gBody,gCab,gFr,gRe,gWh,gwOff);
  }
  tBody.instanceMatrix.needsUpdate=tCab.instanceMatrix.needsUpdate=
  tFr.instanceMatrix.needsUpdate=tRe.instanceMatrix.needsUpdate=tWh.instanceMatrix.needsUpdate=true;
  gBody.instanceMatrix.needsUpdate=gCab.instanceMatrix.needsUpdate=gHood.instanceMatrix.needsUpdate=
  gFr.instanceMatrix.needsUpdate=gRe.instanceMatrix.needsUpdate=gSp.instanceMatrix.needsUpdate=
  gWh.instanceMatrix.needsUpdate=true;
}

/* ================= камера ================= */
const camPos=new THREE.Vector3(150,55,0), lookT=new THREE.Vector3();
function updateCamera(dt){
  if(mode==='attract'){
    const a=elapsed*.07;
    camera.position.set(Math.sin(a)*150,55,Math.cos(a)*150);
    camera.lookAt(0,25,0);
    if(Math.abs(camera.fov-56)>.1){camera.fov=56;camera.updateProjectionMatrix();}
    return;
  }
  if(constr.on){
    const pp=playerPos();
    const a=elapsed*.15;
    camera.position.set(pp.x+Math.sin(a)*26,13,pp.z+Math.cos(a)*26);
    camera.lookAt(pp.x,1,pp.z);
    camera.fov=60; camera.updateProjectionMatrix();
    return;
  }
  if(cutState&&cutState.cameraTarget){
    const ct=cutState.cameraTarget;
    const tx=ct.x+Math.sin(elapsed*.3)*8, tz=ct.z+Math.cos(elapsed*.3)*8;
    camPos.lerp(new THREE.Vector3(tx,3.5,tz),1-Math.exp(-dt*4));
    camera.position.copy(camPos);
    camera.lookAt(ct.x,1.4,ct.z);
    camera.fov=THREE.MathUtils.damp(camera.fov,46,6,dt);
    camera.updateProjectionMatrix();
    if(jolt>0){camera.rotateZ(Math.sin(elapsed*34)*.06*jolt);camera.rotateX(Math.cos(elapsed*29)*.04*jolt);}
    return;
  }
  if(ctrl==='car'){
    const kmh=Math.hypot(state.vx,state.vz)*3.6;
    if(camMode===2){
      const fx=Math.sin(state.heading),fz=Math.cos(state.heading);
      camPos.lerp(new THREE.Vector3(state.x+fx*.5,1.4+carGY,state.z+fz*.5),1-Math.exp(-dt*30));
      shake*=Math.exp(-5*dt);
      camera.position.copy(camPos);
      const cp2=Math.cos(lookPitch);
      lookT.set(camPos.x+Math.sin(lookYaw)*cp2*40, camPos.y+Math.sin(lookPitch)*40, camPos.z+Math.cos(lookYaw)*cp2*40);
      camera.lookAt(lookT);
    }else{
      const dist=[8.6,13.5][camMode], h=[3.2,5.8][camMode]+lookPitch*3;
      const dx=Math.sin(lookYaw),dz=Math.cos(lookYaw);
      const desired=new THREE.Vector3(state.x-dx*dist,h+carGY,state.z-dz*dist);
      camPos.lerp(desired,1-Math.exp(-dt*9));
      shake*=Math.exp(-5*dt);
      const sh=shake*.25;
      camera.position.set(camPos.x+rnd(-sh,sh),camPos.y+rnd(-sh,sh),camPos.z+rnd(-sh,sh));
      camera.lookAt(state.x,1.3+carGY,state.z);
    }
    const tFov=(camMode===2?70:60)+Math.min(16,kmh*.16);
    camera.fov=THREE.MathUtils.damp(camera.fov,tFov,6,dt);
  }else{
    const dx=Math.sin(lookYaw),dz=Math.cos(lookYaw);
    if(ads&&wep>0&&wep<4){
      camPos.lerp(new THREE.Vector3(foot.x-dx*1.9+Math.cos(lookYaw)*.7,1.75,foot.z-dz*1.9-Math.sin(lookYaw)*.7),1-Math.exp(-dt*16));
      shake*=Math.exp(-5*dt);
      camera.position.copy(camPos);
      const cp2=Math.cos(lookPitch);
      lookT.set(foot.x+Math.sin(lookYaw)*cp2*30, 1.5+Math.sin(lookPitch)*30, foot.z+Math.cos(lookYaw)*cp2*30);
      camera.lookAt(lookT);
      const zFov=wep===3?zoom:weapons[wep].adsFov;
      camera.fov=THREE.MathUtils.damp(camera.fov,zFov,10,dt);
    }else{
      const h=3.0+lookPitch*2.2;
      camPos.lerp(new THREE.Vector3(foot.x-dx*5.6,h,foot.z-dz*5.6),1-Math.exp(-dt*12));
      shake*=Math.exp(-5*dt);
      const sh=shake*.2;
      camera.position.set(camPos.x+rnd(-sh,sh),camPos.y+rnd(-sh,sh),camPos.z+rnd(-sh,sh));
      camera.lookAt(foot.x,1.45,foot.z);
      camera.fov=THREE.MathUtils.damp(camera.fov,58,6,dt);
    }
  }
  if(jolt>0){camera.rotateZ(Math.sin(elapsed*34)*.05*jolt);camera.rotateX(Math.cos(elapsed*29)*.03*jolt);}
  camera.updateProjectionMatrix();
  const pp=playerPos();
  sunLight.position.set(pp.x+sunDir.x*180,sunDir.y*180,pp.z+sunDir.z*180);
  sunLight.target.position.set(pp.x,0,pp.z);
}

/* ================= HUD ================= */
const speedNum=$('speedNum'),gearEl=$('gear'),rpmBar=document.querySelector('#rpm i'),
      driftEl=$('drift'),flashEl=$('flash'),districtEl=$('district');
let districtTimer=null;
function districtName(x,z){
  if(x>garC.x-28&&x<garC.x+28&&z>garC.z-28&&z<garC.z+28)return{t:'Гаражный Район',g:false};
  if(inGhetto(x,z))return{t:'Гетто · Район Блоков',g:true};
  if(x>-143&&x<-5&&z>-143&&z<69)return{t:'Центральный Парк',g:false};
  if(Math.hypot(x,z)<120)return{t:'Даунтаун',g:false};
  if(x<0&&z<0)return{t:'Северные Высотки',g:false};
  if(x>=0&&z<0)return{t:'Проспект Восход',g:false};
  if(x<0&&z>=0)return{t:'Портовый Район',g:false};
  return{t:'Южные Террасы',g:false};
}
function hud(dt,dtRaw){
  if(ctrl==='car'){
    const kmh=Math.hypot(state.vx,state.vz)*3.6;
    speedNum.textContent=Math.round(kmh);
    const vF=state.vx*Math.sin(state.heading)+state.vz*Math.cos(state.heading);
    let gear='N';
    if(vF<-.5)gear='R';
    else if(kmh>.8)gear='D'+Math.min(6,1+Math.floor(kmh/27));
    gearEl.textContent=gear;
    const gN=Math.max(1,parseInt(gear.slice(1))||1);
    const frac=gear==='N'?0:clamp((kmh-(gN-1)*27)/27,0,1);
    rpmBar.style.width=(gear==='N'?12:gear==='R'?22:15+frac*85)+'%';
    driftEl.classList.toggle('on',state.drifting&&role==='driver');
    AudioSys.engine(.15+frac*.85,(input.up&&role==='driver')?1:.25);
    AudioSys.skid(state.drifting?Math.min(.3,Math.abs(state.lat)*.03):0);
  }else{
    AudioSys.engine(0,0); AudioSys.skid(0);
  }
  const footMode=ctrl==='foot';
  document.body.classList.toggle('aim',footMode&&wep>0);
  document.body.classList.toggle('ads',footMode&&ads&&wep>0);
  document.body.classList.toggle('scope',footMode&&ads&&wep===3);
  flashVal*=Math.exp(-4*dtRaw); flashEl.style.opacity=flashVal;
  hpBar.style.width=playerHP+'%';
  hpBar.classList.toggle('low',playerHP<30);
  const pp=playerPos(); const dn=districtName(pp.x,pp.z); const d=dn.t;
  if(d!==lastDistrict){
    lastDistrict=d; districtEl.textContent=d;
    districtEl.classList.toggle('ghetto',dn.g);
    districtEl.classList.remove('show'); void districtEl.offsetWidth; districtEl.classList.add('show');
    clearTimeout(districtTimer); districtTimer=setTimeout(()=>districtEl.classList.remove('show'),2600);
  }
  if(dn.g&&!inGhettoEntered&&ctrl==='car'){
    inGhettoEntered=true;
    state.vx*=0.02; state.vz*=0.02;
    setTimeout(()=>{
      startCutscene([{text:'Дом, милый дом...',duration:3400}],null,{x:pp.x,z:pp.z});
    },200);
  }
  if(!dn.g&&inGhettoEntered){
    if(Math.hypot(pp.x-GH_MIN,pp.z-GH_MIN)>120)inGhettoEntered=false;
  }
  drawRadar();
}

/* ================= визуал ================= */
function applyCarVisual(t,dt){
  t.group.position.set(state.x,carGY,state.z);
  t.group.rotation.y=state.heading;
  t.tilt.rotation.z=THREE.MathUtils.damp(t.tilt.rotation.z,clamp(state.lat*.03,-.18,.18),8,dt);
  t.tilt.rotation.x=THREE.MathUtils.damp(t.tilt.rotation.x,clamp(-state.aFsm*.011,-.06,.06),8,dt);
  t.group.position.y=carGY+Math.sin(elapsed*28)*.006;
  for(const w of t.wheels){
    if(w.front)w.steer.rotation.y=-state.steerVis;
    w.spin.rotation.x=state.spin;
  }
  t.tailM.emissiveIntensity=(input.down||input.hand)?3.2:.9;
}
function parkHeroVisual(dt){
  car.group.position.set(hero.x,sidewalkY(hero.x,hero.z),hero.z);
  car.group.rotation.y=hero.heading;
  car.tilt.rotation.z=THREE.MathUtils.damp(car.tilt.rotation.z,0,6,dt);
  car.tilt.rotation.x=THREE.MathUtils.damp(car.tilt.rotation.x,0,6,dt);
  for(const w of car.wheels)
    if(w.front)w.steer.rotation.y=THREE.MathUtils.damp(w.steer.rotation.y,0,8,dt);
  car.tailM.emissiveIntensity=.6;
}
function updateCase(){
  if(mission.state!=='active'||mission.type!=='courier'||mission.phase!==1){caseG.visible=false;return;}
  caseG.visible=true;
  if(ctrl==='car'){
    const fx=Math.sin(state.heading),fz=Math.cos(state.heading);
    caseG.position.set(state.x-fx*1.55,.98+carGY,state.z-fz*1.55);
    caseG.rotation.y=state.heading;
  }else{
    const fx=Math.sin(foot.yaw),fz=Math.cos(foot.yaw);
    caseG.position.set(foot.x-fz*.45+fx*.1,
      .55+Math.abs(Math.sin(foot.phase))*.05, foot.z+fx*.45+fz*.1);
    caseG.rotation.y=foot.yaw;
  }
}

/* ================= КОНСТРУКТОР v2 ================= */
const constr={on:false,tool:'bench',selB:-1,selP:-1,selC:-1,ground:null};
const constrEl=$('constr'), cToolEl=$('cTool'), cInfoEl=$('cInfo'), cOutEl=$('cOut');
const pathLine=new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),
  new THREE.LineBasicMaterial({color:0x35e0ff,transparent:true,opacity:.9}));
pathLine.visible=false; pathLine.frustumCulled=false; pathLine.renderOrder=100; scene.add(pathLine);
/* дефолтные траектории всех НПС и машин на земле — тонкие линии */
const defaultLines=new THREE.Group();
defaultLines.renderOrder=50; scene.add(defaultLines);
function rebuildDefaultLines(){
  while(defaultLines.children.length)defaultLines.remove(defaultLines.children[0]);
  /* обычные НПС: периметр их блока */
  for(let i=0;i<PED_N;i++){
    const p=peds[i];
    const pts=[];
    for(let t=0;t<=32;t++){
      const pt=perimPoint(p.bx,p.bz,p.ph,t*(8*p.ph)/32);
      pts.push(new THREE.Vector3(pt.x,sidewalkY(pt.x,pt.z)+.1,pt.z));
    }
    const geo=new THREE.BufferGeometry().setFromPoints(pts);
    const mat=new THREE.LineBasicMaterial({color:0x4aa8c0,transparent:true,opacity:.45});
    const ln=new THREE.LineLoop(geo,mat);
    defaultLines.add(ln);
  }
  /* гетто-НПС: тоже периметр */
  for(let i=0;i<GH_PED_N;i++){
    const p=ghPeds[i];
    const pts=[];
    for(let t=0;t<=32;t++){
      const pt=perimPoint(p.bx,p.bz,p.ph,t*(8*p.ph)/32);
      pts.push(new THREE.Vector3(pt.x,sidewalkY(pt.x,pt.z)+.1,pt.z));
    }
    const geo=new THREE.BufferGeometry().setFromPoints(pts);
    const mat=new THREE.LineBasicMaterial({color:0xff8080,transparent:true,opacity:.5});
    const ln=new THREE.LineLoop(geo,mat);
    defaultLines.add(ln);
  }
  /* обычные машины: прямые линии по их дороге */
  npcCars.forEach((c,idx)=>{
    if(c.mode!=='ai')return;
    const y=sidewalkY(c.road,-HALF)+.12;
    const a=c.axis==='x'?
      [new THREE.Vector3(-HALF,y,c.road+c.latOff),new THREE.Vector3(HALF,y,c.road+c.latOff)]:
      [new THREE.Vector3(c.road+c.latOff,y,-HALF),new THREE.Vector3(c.road+c.latOff,y,HALF)];
    const geo=new THREE.BufferGeometry().setFromPoints(a);
    const mat=new THREE.LineBasicMaterial({color:0xffb03a,transparent:true,opacity:.3});
    defaultLines.add(new THREE.Line(geo,mat));
  });
  /* гетто-машины AI */
  ghCars.forEach((c,idx)=>{
    if(c.mode!=='ai')return;
    const y=sidewalkY(c.pMin,c.road)+.12;
    const a=c.axis==='x'?
      [new THREE.Vector3(c.pMin,y,c.road+c.latOff),new THREE.Vector3(c.pMax,y,c.road+c.latOff)]:
      [new THREE.Vector3(c.road+c.latOff,y,c.pMin),new THREE.Vector3(c.road+c.latOff,y,c.pMax)];
    const geo=new THREE.BufferGeometry().setFromPoints(a);
    const mat=new THREE.LineBasicMaterial({color:0xff6a5a,transparent:true,opacity:.45});
    defaultLines.add(new THREE.Line(geo,mat));
  });
  defaultLines.visible=constr.on;
}
function setConstr(on){
  if(mode!=='play')return;
  constr.on=on;
  constrEl.classList.toggle('hidden',!on);
  defaultLines.visible=on;
  if(on){
    if(document.pointerLockElement)document.exitPointerLock();
    ads=false;
  }else{
    lockPointer();
  }
  refreshPathLine();
  updateConstrInfo();
  updateConstrButtons();
}
function screenToGround(e){
  const r=renderer.domElement.getBoundingClientRect();
  const nx=((e.clientX-r.left)/r.width)*2-1, ny=-((e.clientY-r.top)/r.height)*2+1;
  const v=new THREE.Vector3(nx,ny,.5).unproject(camera);
  const dir=v.sub(camera.position).normalize();
  if(Math.abs(dir.y)<1e-4)return null;
  const t=-camera.position.y/dir.y;
  if(t<0)return null;
  return {x:camera.position.x+dir.x*t, z:camera.position.z+dir.z*t};
}
renderer.domElement.addEventListener('click',e=>{
  if(!constr.on)return;
  const g=screenToGround(e);
  if(!g)return;
  constr.ground=g;
  if(constr.tool==='bench'){
    let bi=-1,bd=16;
    benchList.forEach((b,i)=>{const d=(b.x-g.x)**2+(b.z-g.z)**2;if(d<bd){bd=d;bi=i;}});
    constr.selB=bi;
  }else if(constr.tool==='ped'){
    let pi=-1,bd=9;
    peds.forEach((p,i)=>{if(i>=PED_N)return;const d=(p.px-g.x)**2+(p.pz-g.z)**2;if(d<bd){bd=d;pi=i;}});
    if(pi>=0){constr.selP=pi;const p=peds[pi];if(!p.customPath)p.customPath=[];}
  }else{
    let ci=-1,bd=25;
    ghCars.forEach((c,i)=>{const d=(c.x-g.x)**2+(c.z-g.z)**2;if(d<bd){bd=d;ci=i;}});
    if(ci>=0){constr.selC=ci;const c=ghCars[ci];if(!c.customRoute)c.customRoute=[];}
  }
  refreshPathLine(); updateConstrInfo();
});
function refreshPathLine(){
  let pts=null;
  if(constr.on&&constr.tool==='ped'&&constr.selP>=0){
    const p=peds[constr.selP];
    if(p.customPath&&p.customPath.length)pts=p.customPath;
  }
  if(constr.on&&constr.tool==='car'&&constr.selC>=0){
    const c=ghCars[constr.selC];
    if(c.customRoute&&c.customRoute.length)pts=c.customRoute;
  }
  if(!pts||pts.length<1){pathLine.visible=false;return;}
  const arr=pts.map(q=>new THREE.Vector3(q.x,.6,q.z));
  if(arr.length>1)arr.push(arr[0].clone());
  pathLine.geometry.setFromPoints(arr);
  pathLine.visible=true;
}
function constrAdd(){
  if(!constr.ground)return;
  if(constr.tool==='ped'&&constr.selP>=0){
    const p=peds[constr.selP]; if(!p.customPath)p.customPath=[];
    p.customPath.push({x:+constr.ground.x.toFixed(1),z:+constr.ground.z.toFixed(1)});
  }else if(constr.tool==='car'&&constr.selC>=0){
    const c=ghCars[constr.selC]; if(!c.customRoute)c.customRoute=[];
    c.customRoute.push({x:+constr.ground.x.toFixed(1),z:+constr.ground.z.toFixed(1)});
  }
  refreshPathLine(); updateConstrInfo();
}
function constrDel(){
  if(constr.tool==='ped'&&constr.selP>=0){
    const p=peds[constr.selP]; if(p.customPath&&p.customPath.length)p.customPath.pop();
  }
  if(constr.tool==='car'&&constr.selC>=0){
    const c=ghCars[constr.selC]; if(c.customRoute&&c.customRoute.length)c.customRoute.pop();
  }
  refreshPathLine(); updateConstrInfo();
}
function constrNext(delta=1){
  if(constr.tool==='bench')constr.selB=((constr.selB+delta)%benchList.length+benchList.length)%benchList.length;
  if(constr.tool==='ped')constr.selP=((constr.selP+delta)%PED_N+PED_N)%PED_N;
  if(constr.tool==='car')constr.selC=((constr.selC+delta)%ghCars.length+ghCars.length)%ghCars.length;
  refreshPathLine(); updateConstrInfo();
}
function updateConstrButtons(){
  document.querySelectorAll('#cbtns .ctools button').forEach(b=>{
    b.classList.toggle('on',b.dataset.t===constr.tool);
  });
}
function updateConstrInfo(){
  const t={bench:'ЛАВКИ',ped:'ПЕШИЕ',car:'ТАЧКИ'}[constr.tool];
  cToolEl.textContent=t;
  let info='— кликни по объекту —';
  if(constr.tool==='bench'&&constr.selB>=0){
    const b=benchList[constr.selB];
    info=`лавка #${constr.selB}\nпозиция: (${b.x.toFixed(1)}, ${b.z.toFixed(1)})\nповорот: ${(b.yaw*57.3).toFixed(0)}°\n\nWASD — двигать\nQE — вращать`;
  }
  if(constr.tool==='ped'&&constr.selP>=0){
    const p=peds[constr.selP];
    const np=(p.customPath||[]).length;
    info=`пешеход #${constr.selP}\nточек пути: ${np}\nпозиция: (${p.px.toFixed(1)}, ${p.pz.toFixed(1)})\n\nG — добавить точку\nR — удалить точку`;
  }
  if(constr.tool==='car'&&constr.selC>=0){
    const c=ghCars[constr.selC];
    const np=(c.customRoute||[]).length;
    info=`гетто-тачка #${constr.selC}\nточек маршрута: ${np}\nпозиция: (${c.x.toFixed(1)}, ${c.z.toFixed(1)})\n\nG — добавить точку\nR — удалить точку`;
  }
  cInfoEl.textContent=info;
}
function exportConstr(){
  const data={
    benches:benchList.map(b=>({x:+b.x.toFixed(2),z:+b.z.toFixed(2),yaw:+b.yaw.toFixed(2)})),
    pedPaths:peds.filter(p=>p.customPath&&p.customPath.length>1).map(p=>({
      ped:p.pid, points:p.customPath.map(q=>[+q.x.toFixed(1),+q.z.toFixed(1)])})),
    carRoutes:ghCars.filter(c=>c.customRoute&&c.customRoute.length>1).map(c=>({
      car:c.ghIdx, points:c.customRoute.map(q=>[+q.x.toFixed(1),+q.z.toFixed(1)])}))
  };
  const json=JSON.stringify(data);
  cOutEl.value=json;
  try{navigator.clipboard&&navigator.clipboard.writeText(json).then(()=>{
    toast('ЭКСПОРТ В БУФЕРЕ · пришли мне этот JSON');
  }).catch(()=>{});}catch(e){}
  console.log('ВЕКТОР-СИТИ конструктор:',json);
}
function constrKey(e){
  if(e.code==='F2')return;
  e.preventDefault();
  if(constr.tool==='bench'&&constr.selB>=0){
    const b=benchList[constr.selB], s=.6;
    if(e.code==='KeyW')b.z-=s; if(e.code==='KeyS')b.z+=s;
    if(e.code==='KeyA')b.x-=s; if(e.code==='KeyD')b.x+=s;
    if(e.code==='KeyQ')b.yaw+=Math.PI/12; if(e.code==='KeyE')b.yaw-=Math.PI/12;
    writeBench(constr.selB);
  }
  if(e.code==='KeyG')constrAdd();
  if(e.code==='KeyR')constrDel();
  if(e.code==='KeyN')constrNext(1);
  if(e.code==='KeyP')constrNext(-1);
  if(e.code==='KeyX')exportConstr();
  updateConstrInfo();
}
document.querySelectorAll('#cside button').forEach(b=>{
  b.addEventListener('click',()=>{
    const t=b.dataset.t;
    if(t){
      constr.tool=t;
      constr.selB=-1;constr.selP=-1;constr.selC=-1;
      updateConstrButtons();
      refreshPathLine(); updateConstrInfo();
      return;
    }
    if(b.id==='cAdd')constrAdd();
    if(b.id==='cDel')constrDel();
    if(b.id==='cNext')constrNext(1);
    if(b.id==='cPrev')constrNext(-1);
    if(b.id==='cExp')exportConstr();
    if(b.id==='cClose')setConstr(false);
  });
});

/* ================= пауза / старт ================= */
const intro=$('intro'),pauseEl=$('pause'),hudEl=$('hud');
function startGame(){
  if(mode==='play')return;
  AudioSys.init(); AudioSys.ctx&&AudioSys.ctx.resume();
  mode='play'; ctrl='car'; role='driver'; vehDriven=hero; hero.mode='player';
  state.x=hero.x;state.z=hero.z;state.heading=hero.heading;state.vx=0;state.vz=0;
  lookYaw=hero.heading; lookPitch=.18;
  intro.classList.add('off'); hudEl.classList.add('on'); hudMode(); updateWepHud();
  rebuildDefaultLines();
  lockPointer();
}
function setPause(on){
  paused=on; pauseEl.classList.toggle('hidden',!on);
  if(on){
    AudioSys.engine(0,0);AudioSys.skid(0);
    ads=false;
    if(document.pointerLockElement)document.exitPointerLock&&document.exitPointerLock();
  }else{
    lockPointer();
  }
}
$('startBtn').addEventListener('click',startGame);
$('resumeBtn').addEventListener('click',()=>setPause(false));
$('restartBtn').addEventListener('click',()=>location.reload());
addEventListener('blur',()=>{if(mode==='play'&&!paused&&!constr.on)setPause(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play'&&!paused)setPause(true);});
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});

/* ================= главный цикл ================= */
const clock=new THREE.Clock();
renderer.setAnimationLoop(()=>{
  const dtRaw=clock.getDelta(), dt=Math.min(.05,dtRaw);
  jolt=Math.max(0,jolt-dt*1.5);
  if(!paused&&!constr.on){
    elapsed+=dt;
    if(mode==='play'&&!cutState){
      if(ctrl==='car'){
        if(role==='driver'){
          physics(dt);
          if(vehDriven===hero)applyCarVisual(car,dt);
          else {applyCarVisual(spareCar,dt); parkHeroVisual(dt);}
        }else{
          if(passCar===hero)parkHeroVisual(dt);
        }
      }else{
        updateFoot(dt); footVisual();
        parkHeroVisual(dt);
      }
      updateMission(dt);
    }
    updateVehicles(dt);
    if(mode==='play'&&ctrl==='car'&&role==='passenger'&&passCar){
      state.x=passCar.x; state.z=passCar.z; state.heading=passCar.heading;
      state.vx=Math.sin(passCar.heading)*passCar.v; state.vz=Math.cos(passCar.heading)*passCar.v;
    }
    updateLamps();
    updatePeds(dt);
    updatePuffs(dt);
    updateFx(dt);
    updateFountain();
    updateCase();
    for(const cl of clouds){ cl.s.position.x+=cl.v*dt; if(cl.s.position.x>1000)cl.s.position.x=-1000; }
    beacons.forEach(b=>{b.material.opacity=.3+.7*Math.max(0,Math.sin(elapsed*2.2+b.userData.ph));});
    if(sparkSpr){
      const v=Math.sin(elapsed*21)*Math.sin(elapsed*7.7);
      sparkSpr.material.opacity=v>.82?1:0;
    }
    if(mode==='play')hud(dt,dtRaw);
    else {AudioSys.engine(0,0);AudioSys.skid(0);}
    eCooldown-=dt;
  }
  updateCamera(dt);
  renderer.render(scene,camera);
});

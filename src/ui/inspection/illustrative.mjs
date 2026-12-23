const vertex = `
attribute vec3 point;
attribute vec3 tone;
attribute float roof;
uniform vec3 target;
uniform vec3 axesX;
uniform vec3 axesY;
uniform vec3 axesZ;
uniform float distance;
uniform float zoom;
uniform float ratio;
uniform float lift;
varying vec3 color;
void main() {
  vec3 local = point + vec3(0.0, roof * lift, 0.0) - target;
  float depth = distance - dot(local, axesZ);
  gl_Position = vec4(dot(local, axesX) * zoom / ratio, dot(local, axesY) * zoom,
    depth * 1.01258 - 2.01258, depth);
  color = tone;
}`;
const fragment = `precision mediump float;
varying vec3 color;
void main(){gl_FragColor=vec4(color,1.0);}`;

const tones = {
  concrete:[.69,.73,.69], boundary:[.61,.65,.55], lawn:[.52,.60,.45], darkGrass:[.33,.46,.34],
  road:[.35,.44,.46], marking:[.91,.88,.72], dock:[.28,.44,.46], blue:[.31,.46,.49],
  wall:[.72,.75,.69], roof:[.60,.70,.68], frame:[.31,.47,.48], glass:[.36,.53,.56],
  deck:[.78,.75,.61], usable:[.60,.74,.54], light:[.87,.88,.77], clay:[.69,.28,.13],
  truck:[.85,.86,.79], cab:[.25,.38,.43], tyre:[.14,.22,.24], shadow:[.46,.53,.48],
};

function compile(gl,type,source) {
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    throw new Error('Interactive view could not initialize.');
  }
  return shader;
}

function geometry({chapter,kind,overlay,roofOpen,measurements,selected}) {
  const data=[];
  const shade = (c,k) => tones[c].map(v=>v*k);
  const quad = (a,b,c,d,tone,amount=1,roof=0) => {
    const color=shade(tone,amount);
    for(const p of [a,b,c,a,c,d]) data.push(...p,...color,roof);
  };
  const box = (x,y,z,w,h,d,color,roof=0) => {
    const a=[x,y,z], b=[x+w,y,z], c=[x+w,y,z+d], e=[x,y,z+d];
    const f=[x,y+h,z], g=[x+w,y+h,z], i=[x+w,y+h,z+d], j=[x,y+h,z+d];
    quad(f,g,i,j,color,1,roof);quad(a,b,g,f,color,.78,roof);quad(c,e,j,i,color,.91,roof);
    quad(b,c,i,g,color,.67,roof);quad(e,a,f,j,color,.85,roof);
  };
  const flat = (x,z,w,d,tone,y=.015) => quad([x,y,z],[x+w,y,z],[x+w,y,z+d],[x,y,z+d],tone);
  const line = (x,z,w,d,tone,y=.035) => flat(x,z,w,d,tone,y);
  const outline = (x,z,w,d,color,y=.105) => {
    line(x,z,w,.15,color,y);line(x,z+d-.15,w,.15,color,y);line(x,z,.15,d,color,y);line(x+w-.15,z,.15,d,color,y);
  };
  const dimension = (x1,z1,x2,z2,alongX) => {
    if(alongX) {
      line(x1,z1,x2-x1,.12,'clay',.21);
      line(x1-.05,z1-.26,.1,.64,'clay',.21);line(x2-.05,z1-.26,.1,.64,'clay',.21);
    } else {
      line(x1,z1,.12,z2-z1,'clay',.21);
      line(x1-.26,z1-.05,.64,.1,'clay',.21);line(x1-.26,z2-.05,.64,.1,'clay',.21);
    }
  };
  const tree=(x,z)=>{
    flat(x-1,z-.3,2.3,1.65,'shadow',.045);
    box(x-.15,0,z-.15,.3,.85,.3,'deck');
    box(x-.9,.62,z-.72,1.65,1.2,1.48,'darkGrass');
    box(x-.55,1.48,z-.48,1,0.66,.96,'lawn');
  };
  const truck=(x,z)=>{
    flat(x-.25,z-.2,5,1.55,'shadow',.06);
    box(x,.39,z,3.5,1.2,1.38,'truck');
    box(x+3.52,.4,z,1.2,.92,1.38,'cab');
    box(x+4.58,.91,z+.11,.14,.29,1.16,'glass');
    for(const [offset,side] of [[.57,-.12],[2.95,-.12],[4.15,-.12],[.57,1.25],[2.95,1.25],[4.15,1.25]]) {
      box(x+offset,.05,z+side,.45,.47,.25,'tyre');
    }
  };
  flat(-36,-28,72,56,'boundary',-.025);
  flat(-28,-21,56,43,'lawn',-.014);
  flat(-17,-14,41,29,'concrete',.029);
  flat(-27,14,56,5.4,'road',.039);
  flat(-20,-19,3.38,34,'road',.045);
  for (let x=-26;x<27;x+=2.2) line(x,16.64,1.12,.085,'marking',.053);
  for (let z=-19;z<15;z+=2.25) line(-18.38,z,.08,1.12,'marking',.055);
  for (const [x,z] of [[-26,-12],[-25,-5],[-25,3],[25,-14],[25,-8],[25,1],[26,8],[23,-19],[15,-20],[-25,22],[17,22]]) tree(x,z);
  const anchors=[];

  if(kind==='plot') {
    flat(-13,-10,11,15,overlay?'usable':'deck',.1);
    flat(4,-10,11,15,overlay?'boundary':'deck',.1);
    outline(-13,-10,11,15,'clay',.15);
    outline(4,-10,11,15,overlay?'frame':'clay',.15);
    anchors.push(['Parcel A · 1,200 m²',[-8,.2,-2]],['Parcel B · 1,200 m²',[10,.2,-2]]);
  } else {
    const roofClosed = !roofOpen;
    const lowWalls = roofClosed ? 4.2 : .32;
    flat(-13.6,-7.05,28.4,14.08,'shadow',.057);
    box(-13,.03,-6,26,.16,12,'deck');
    if (chapter!=='access' && overlay) flat(-13,-6,23.4,12,'usable',.222);
    outline(-13,-6,26,12,'clay',.235);
    if (chapter!=='access' && overlay) outline(-13,-6,23.4,12,'frame',.242);
    box(-13,.16,-6,26,lowWalls,.22,'wall');
    box(-13,.16,-5.78,.22,lowWalls,11.6,'wall');
    box(12.78,.16,-5.78,.22,lowWalls,11.6,'wall');
    box(-13,.16,5.78,3,lowWalls,.22,'wall');
    box(7,.16,5.78,6,lowWalls,.22,'wall');
    if (roofClosed) box(-10,.17,5.83,17,3.95,.18,'wall');
    for(let bay=0;bay<4;bay++) {
      const x=-9+bay*4.3;
      box(x,.18,5.92,2.75,roofClosed?2.65:.48,.26,'dock');
      box(x+.23,.095,6.16,2.25,.12,1.15,'shadow');
    }
    for(const x of [-11,-5,1,7,11]) {
      for(const z of [-4.8,4.8]) box(x,.17,z,.18,3.92,.175,'frame');
      if(!roofClosed) for(const z of [-1.9,1.6]) line(x,z,.12,2.12,'light',.245);
    }
    if (chapter!=='cost') {
      quad([-13.4,4,-6.4],[13.4,4,-6.4],[13.4,5.35,0],[-13.4,5.35,0],'roof',.89,1);
      quad([-13.4,5.35,0],[13.4,5.35,0],[13.4,4,6.4],[-13.4,4,6.4],'roof',1,1);
      box(-13.5,5.29,-.1,27,.17,.2,'light',1);
      for(let x=-12.7;x<13.2;x+=1.17){
        quad([x,5.36,0],[x+.052,5.36,0],[x+.052,4.015,6.4],[x,4.015,6.4],'blue',.97,1);
        quad([x,5.36,0],[x+.052,5.36,0],[x+.052,4.015,-6.4],[x,4.015,-6.4],'blue',1,1);
      }
    }
    truck(-9,9.2);truck(2.6,11);
    if(chapter==='access'){
      dimension(6.5,14.04,6.5,19.4,false);
      dimension(-19.95,8.4,-16.7,8.4,true);
      anchors.push(['12 m road',[6.5,.28,17]],['7.5 m bottleneck',[-18,.28,8.4]]);
    } else {
      dimension(-13,-7.3,13,-7.3,true);
      if(chapter==='cost') anchors.push(['20,000 sq ft billed',[1.3,.25,-1]]);
      else anchors.push([overlay?'18,000 sq ft usable':'20,000 sq ft billed',[-3.9,.25,-3.1]]);
    }
  }
  const targets = kind==='plot' ? {parcelWest:[-13,-10,11,15],parcelEast:[4,-10,11,15],water:[3,6,16,1],approach:[-20,1,3.38,12],power:[18,-12,3,3]} :
    {approach:[-20,3,3.38,10],gate:[-20,7,3.38,2],dock:[-10,6,17,1.1],floor:[-13,-6,26,12],height:[8,-5,3,3],power:[-15,-5,2,3],parking:[-11,8,21,5]};
  if(targets[selected]) outline(...targets[selected],'clay',.31);
  return {vertices:new Float32Array(data),anchors:measurements ? anchors : [], targets};
}

const poses={
  access: { yaw:.76, pitch:.61, distance:54, x:-2.1, y:0, z:1.8, zoom:1.5, lift:0 },
  entrance: { yaw:.54, pitch:.48, distance:41, x:-10, y:.4, z:7, zoom:1.58, lift:0 },
  space: { yaw:.48, pitch:.75, distance:47, x:0, y:3.2, z:0, zoom:1.62, lift:6.2 },
  cost: { yaw:.03, pitch:1.51, distance:44, x:.2, y:0, z:1.7, zoom:1.72, lift:0 },
  plot: { yaw:.35, pitch:1.13, distance:48, x:0, y:0, z:0, zoom:1.73, lift:0 },
  ground: { yaw:.85, pitch:.16, distance:51, x:0, y:1.65, z:1.6, zoom:1.63, lift:0 },
  dock: { yaw:.08, pitch:.27, distance:32, x:-2, y:1.8, z:6.3, zoom:1.63, lift:0 },
};
const axes = ({yaw,pitch}) => {
  const s=Math.sin(yaw), c=Math.cos(yaw), up=Math.sin(pitch), flat=Math.cos(pitch);
  return [[c,0,-s],[-s*up,flat,-c*up],[s*flat,up,c*flat]];
};
const dot = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);

export function createModel(parent,onUnavailable,onSelect) {
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-label','Interactive illustrative industrial model');
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,powerPreference:'low-power'});
  if(!gl) throw new Error('WebGL is unavailable.');
  const vs=compile(gl,gl.VERTEX_SHADER,vertex), fs=compile(gl,gl.FRAGMENT_SHADER,fragment);
  const program=gl.createProgram();
  gl.attachShader(program,vs);
  gl.attachShader(program,fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    gl.deleteProgram(program);throw new Error('Interactive view could not link.');
  }
  const buffer=gl.createBuffer();
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.enable(gl.DEPTH_TEST);
  for(const [name,n,offset] of [['point',3,0],['tone',3,12],['roof',1,24]]) {
    const attribute=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,n,gl.FLOAT,false,28,offset);
  }
  const uniforms=Object.fromEntries(['target','axesX','axesY','axesZ','distance','zoom','ratio','lift'].map(name=>[name,gl.getUniformLocation(program,name)]));
  const marks=document.createElement('div');
  marks.className='measurement-labels';
  parent.append(canvas,marks);
  let pose={...poses.access}, start={...pose}, destination={...pose}, current, labels=[], geometryKey;
  let timer=0, frame=0, visible=true, active=true;
  let last=0,samples=[];

  function render(now) {
    frame=0;
    if(!active||!visible) return;
    const unit = timer ? Math.min(1,(now-timer)/760) : 1;
    const eased=unit*unit*(3-2*unit);
    for(const key of Object.keys(pose)) pose[key]=start[key]+(destination[key]-start[key])*eased;
    const [x,y,z]=axes(pose), target=[pose.x,pose.y,pose.z], aspect=canvas.width/Math.max(1,canvas.height);
    const zoom=pose.zoom*(aspect<1.58?aspect/1.58:1);
    gl.clearColor(.84,.88,.83,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(uniforms.target,target);
    gl.uniform3fv(uniforms.axesX,x);gl.uniform3fv(uniforms.axesY,y);gl.uniform3fv(uniforms.axesZ,z);
    for(const [name,value] of Object.entries({distance:pose.distance,zoom,ratio:aspect,lift:pose.lift})) gl.uniform1f(uniforms[name],value);
    gl.drawArrays(gl.TRIANGLES,0,current.vertices.length/7);
    current.anchors.forEach(([,position],i)=>{
      const q=position.map((n,j)=>n-target[j]);
      const d=pose.distance-dot(q,z);
      labels[i].style.left=Math.max(17,Math.min(83,50+dot(q,x)*zoom/aspect/d*50))+'%';
      labels[i].style.top=Math.max(13,Math.min(87,50-dot(q,y)*zoom/d*50))+'%';
    });
    if (unit<1) {
      if(last) samples.push(Math.round((now-last)*10)/10);
      last=now;
      frame=requestAnimationFrame(render);
    } else {
      if(samples.length) parent.dataset.frameMs=JSON.stringify(samples.slice(-60));
      last=0;samples=[];
    }
  }
  const schedule=()=>{if (!frame&&visible&&active&&current&&!document.hidden) frame=requestAnimationFrame(render);};
  const resize=()=>{
    const pixel=Math.min(devicePixelRatio||1,1.4), w=Math.max(1,Math.round(parent.clientWidth*pixel)),h=Math.max(1,Math.round(parent.clientHeight*pixel));
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
    schedule();
  };
  const resizeObserver=new ResizeObserver(resize);
  resizeObserver.observe(parent);
  const intersectionObserver=new IntersectionObserver(entries=>{
    visible=entries.some(entry=>entry.isIntersecting);
    if(visible) schedule();
    else if(frame){cancelAnimationFrame(frame);frame=0;}
  });
  intersectionObserver.observe(parent);
  const visibilityChanged = () => {
    if(document.hidden) { cancelAnimationFrame(frame);frame=0;last=0; }
    else schedule();
  };
  document.addEventListener('visibilitychange',visibilityChanged);

  function animate(to) {
    start={...pose};destination=to;last=0;samples=[];timer=performance.now();schedule();
  }
  const select = event => {
    if (!current) return;
    const bounds = canvas.getBoundingClientRect(), ratio = bounds.width / bounds.height;
    const [x,y,z]=axes(pose), target=[pose.x,pose.y,pose.z];
    const zoom=pose.zoom*Math.min(1,ratio/1.58);
    const hits=Object.entries(current.targets).map(([id,[left,front,width,depth]])=>{
      const q=[left+width/2-target[0],.35-target[1],front+depth/2-target[2]];
      const distance=pose.distance-dot(q,z);
      const dx=(.5+dot(q,x)*zoom/ratio/distance*.5)*bounds.width-(event.clientX-bounds.left);
      const dy=(.5-dot(q,y)*zoom/distance*.5)*bounds.height-(event.clientY-bounds.top);
      return [id,Math.hypot(dx,dy)];
    }).sort((a,b)=>a[1]-b[1]);
    if(hits[0]?.[1]<Math.max(35,bounds.width*.13)) onSelect(hits[0][0]);
  };
  canvas.addEventListener('click',select);
  const lost=event=>{event.preventDefault();onUnavailable();};
  canvas.addEventListener('webglcontextlost',lost);
  return {
    show(state, offsets) {
      const key=[state.kind,state.chapter,state.overlay,state.roofOpen,state.measurements,state.selected].join(':');
      if (geometryKey!==key) {
        geometryKey=key;
        current=geometry(state);
        gl.bufferData(gl.ARRAY_BUFFER,current.vertices,gl.STATIC_DRAW);
        labels=current.anchors.map(([label])=>{
          const node=document.createElement('span');node.textContent=label;return node;
        });
        marks.replaceChildren(...labels);
      }
      const goal=poses[state.preset==='plan'?'cost':state.preset==='ground'?'ground':state.preset==='truck'?'entrance':state.preset==='dock'?'dock':state.kind==='plot'?'plot':state.preset==='interior'?'space':'access'];
      animate({...goal,yaw:goal.yaw+offsets.yaw,pitch:Math.min(1.52,Math.max(.03,goal.pitch+offsets.pitch)),
        x:goal.x+offsets.x,z:goal.z+offsets.z,zoom:goal.zoom*offsets.zoom,lift:state.roofOpen?6.2:0});
      resize();
    },
    dispose(){
      active=false;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange',visibilityChanged);
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('click',select);
      gl.deleteBuffer(buffer);gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      parent.replaceChildren();
    },
  };
}

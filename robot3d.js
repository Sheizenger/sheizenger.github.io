/* A small 3D tennis court with an articulated humanoid, built on three.js (three.min.js next to this file).
   It only draws. The game logic (ball flight, policy, score) lives in index.html and is fed in through step().
   Units are metres. The court runs along X, the net stands at X = 0, the camera looks along -Z. */
(function(){
"use strict";
var T = window.THREE, V = T.Vector3, UP = new V(0,1,0);
function clamp(v,a,b){ return v < a ? a : (v > b ? b : v); }
function ease(t){ t = clamp(t,0,1); return t*t*(3-2*t); }
function mixA(a,b,t){ return a.map(function(v,i){ return v+(b[i]-v)*t; }); }
function canvasTex(w, h, draw){ var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

/* ---------- limbs ---------- */
function lathe(pts, seg){ return new T.LatheGeometry(pts.map(function(p){ return new T.Vector2(p[0],p[1]); }), seg||28); }
function tube(len, prof){ return lathe(prof.map(function(p){ return [p[0], (p[1]-.5)*len]; })); }
var q0 = new T.Quaternion(), v0 = new V(), v1 = new V(), v2 = new V(), m0 = new T.Matrix4();
function between(mesh, a, b){ v0.subVectors(b,a); mesh.position.addVectors(a,b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(UP, v0.normalize()); }
/* two-bone inverse kinematics: returns the joint, and moves t inside reach if it is too far */
function ik(s, t, a, b, pole){
  v0.subVectors(t,s); var d = v0.length(), mx = (a+b)*.998, mn = Math.abs(a-b)+.02; var dir = v0.clone().normalize();
  if (d > mx){ d = mx; t.copy(s).addScaledVector(dir,d); } else if (d < mn){ d = mn; t.copy(s).addScaledVector(dir,d); }
  var x = (a*a-b*b+d*d)/(2*d), h = Math.sqrt(Math.max(0,a*a-x*x)); v1.copy(pole).addScaledVector(dir,-pole.dot(dir)).normalize();
  return new V().copy(s).addScaledVector(dir,x).addScaledVector(v1,h);
}
var LEG = [.42,.42], ARM = [.27,.26], RK = .47;

/* ---------- humanoid ---------- */
/* face = +1 looks along +X, -1 along -X. The racket is always on the camera side, so both players read well. */
function Robot(scene, face, color, ghost){
  var g = new T.Group(); scene.add(g); this.g = g; this.f = face; this.ghost = ghost;
  var col = new T.Color(color), M;
  if (ghost){ var gm = new T.MeshBasicMaterial({color:col, transparent:true, opacity:.13, depthWrite:false}); M = {shell:gm, dark:gm, joint:gm, acc:gm, visor:gm, eye:gm, str:gm}; this.gm = gm; }
  else M = {
    shell:new T.MeshPhysicalMaterial({color:0xf3eee6, roughness:.32, metalness:.05, clearcoat:.6, clearcoatRoughness:.25}),
    dark:new T.MeshStandardMaterial({color:0x2b262f, roughness:.55, metalness:.35}),
    joint:new T.MeshStandardMaterial({color:0x8d8790, roughness:.3, metalness:.85}),
    acc:new T.MeshPhysicalMaterial({color:col, roughness:.35, metalness:.1, clearcoat:.5}),
    visor:new T.MeshPhysicalMaterial({color:0x120e15, roughness:.08, metalness:.2, clearcoat:1}),
    eye:new T.MeshBasicMaterial({color:col}),
    str:new T.MeshBasicMaterial({color:0xfffaf0, transparent:true, opacity:.8, side:T.DoubleSide, depthWrite:false, map:strings()})
  };
  this.M = M;
  function add(p, geo, mat, x, y, z){ var m = new T.Mesh(geo, mat); m.position.set(x||0,y||0,z||0); if (!ghost){ m.castShadow = true; m.receiveShadow = true; } p.add(m); return m; }
  this.pelvis = new T.Group(); this.chest = new T.Group(); this.head = new T.Group(); g.add(this.pelvis, this.chest, this.head);
  var m;
  /* pelvis and waist */
  m = add(this.pelvis, new T.SphereGeometry(.12,28,20), M.shell, 0,.02,0); m.scale.set(.85,.72,1.12);
  m = add(this.pelvis, new T.CylinderGeometry(.078,.088,.16,24), M.dark, 0,.12,0);
  m = add(this.pelvis, new T.TorusGeometry(.101,.012,10,36), M.acc, 0,.075,0); m.rotation.x = Math.PI/2; m.scale.set(.9,1.1,1);
  /* chest: a lathe squeezed front to back */
  m = add(this.chest, lathe([[0,0],[.085,.0],[.112,.03],[.142,.12],[.17,.22],[.176,.29],[.16,.35],[.115,.395],[.06,.415],[0,.415]],40), M.shell); m.scale.set(.74,1,1.08);
  m = add(this.chest, lathe([[.146,.115],[.158,.13],[.171,.18],[.168,.196],[.156,.19]],40), M.acc); m.scale.set(.76,1,1.09);
  if (!ghost){
    m = add(this.chest, new T.CylinderGeometry(.034,.034,.02,28), M.dark, .124,.285,0); m.rotation.z = -Math.PI/2+.12;
    m = add(this.chest, new T.CylinderGeometry(.021,.021,.024,28), M.eye, .126,.285,0); m.rotation.z = -Math.PI/2+.12;
    m = add(this.chest, new T.CapsuleGeometry(.055,.13,8,18), M.dark, -.115,.22,0); m.scale.set(.75,1,1.7);
  }
  add(this.chest, new T.CylinderGeometry(.042,.05,.09,20), M.dark, 0,.44,0);
  /* head */
  m = add(this.head, new T.SphereGeometry(.108,36,28), M.shell, 0,.02,0); m.scale.set(1.04,1.16,.92);
  m = add(this.head, new T.SphereGeometry(.108,36,24, -Math.PI*.5+Math.PI*.17+Math.PI/2, Math.PI*.66, Math.PI*.33, Math.PI*.3), M.visor, .009,.02,0); m.scale.set(1.06,1.16,.96); m.rotation.y = Math.PI; m.rotation.y = 0; this.visor = m;
  [1,-1].forEach(function(s){ m = add(this.head, new T.CylinderGeometry(.036,.036,.022,24), M.joint, -.005,.02,s*.1); m.rotation.x = Math.PI/2; m = add(this.head, new T.CylinderGeometry(.022,.022,.028,24), M.acc, -.005,.02,s*.101); m.rotation.x = Math.PI/2; }, this);
  this.eyes = [1,-1].map(function(s){ m = add(this.head, new T.CapsuleGeometry(.0105,.022,6,12), M.eye, .108,.032,s*.036); m.castShadow = false; return m; }, this);
  /* limbs */
  var thigh = tube(LEG[0], [[0,.0],[.045,.02],[.058,.12],[.079,.5],[.085,.75],[.075,.93],[.05,1],[0,1]]), shin = tube(LEG[1], [[0,0],[.034,.02],[.04,.12],[.06,.5],[.071,.74],[.06,.92],[.036,1],[0,1]]),
      uarm = tube(ARM[0], [[0,0],[.034,.03],[.042,.2],[.052,.62],[.05,.86],[.03,1],[0,1]]), farm = tube(ARM[1], [[0,0],[.026,.02],[.031,.15],[.046,.62],[.044,.86],[.027,1],[0,1]]);
  function hinge(r,w){ var h = new T.Group(); g.add(h); var a = add(h, new T.CylinderGeometry(r,r,w,26), M.dark); a.rotation.x = Math.PI/2; a = add(h, new T.CylinderGeometry(r*.62,r*.62,w*1.16,26), M.joint); a.rotation.x = Math.PI/2; return h; }
  this.legs = [1,-1].map(function(s){
    var ft = new T.Group(); g.add(ft); m = add(ft, new T.CapsuleGeometry(.047,.13,8,20), M.shell, .045,.052,0); m.rotation.z = Math.PI/2; m.scale.set(.82,1,1.02);
    m = add(ft, new T.CapsuleGeometry(.05,.145,8,20), M.dark, .046,.024,0); m.rotation.z = Math.PI/2; m.scale.set(.46,1,1.06); m = add(ft, new T.SphereGeometry(.043,20,16), M.joint, 0,.085,0);
    return {s:s, th:add(g, thigh, M.shell), sh:add(g, shin, M.shell), kn:hinge(.054,.1), hp:add(g, new T.SphereGeometry(.066,24,18), M.dark), ft:ft, x:0, z:0, y:0, t:-1, d:1, a:null, b:null};
  }, this);
  this.arms = [1,-1].map(function(s){ return {s:s, sd:add(g, new T.SphereGeometry(.07,28,20), M.shell), ring:add(g, new T.SphereGeometry(.058,24,18), M.dark), up:add(g, uarm, M.shell), lo:add(g, farm, M.shell), el:add(g, new T.SphereGeometry(.041,22,16), M.joint), hd:add(g, new T.SphereGeometry(.038,20,16), M.dark), p:new V()}; }, this);
  /* racket: local +Y runs from the grip to the head, +Z is the face normal */
  var r = this.racket = new T.Group(); g.add(r);
  add(r, new T.CylinderGeometry(.0165,.019,.2,16), M.dark, 0,.05,0);
  [1,-1].forEach(function(s){ m = add(r, new T.CylinderGeometry(.009,.011,.17,10), M.acc, s*.035,.225,0); m.rotation.z = -s*.42; });
  m = add(r, new T.TorusGeometry(.128,.0115,12,48), M.acc, 0,RK-.01,0); m.scale.set(1,1.24,1);
  m = add(r, new T.CircleGeometry(.125,40), M.str, 0,RK-.01,0); m.scale.set(1,1.24,1); m.castShadow = false;
  this.x = null; this.z = 0; this.vx = this.vz = 0; this.fol = 0; this.sl = 0; this.tm = Math.random()*9; this.hip = .86;
  this.hand = [.42,1.08,.1]; this.dir = [.35,.75,-.35]; this.off = [.4,1.08,-.05]; this.tw = 0; this.con = null; this.look = new V(3,1,0);
}
var strTex = null;
function strings(){ if (strTex) return strTex; strTex = canvasTex(128,128,function(c){ c.clearRect(0,0,128,128); c.strokeStyle = "#fff"; c.lineWidth = 1.7; for (var i=4;i<128;i+=9){ c.beginPath(); c.moveTo(i,0); c.lineTo(i,128); c.moveTo(0,i); c.lineTo(128,i); c.stroke(); } }); return strTex; }

/* poses in body space: [forward, height, towards the camera] */
var READY = {h:[.4,1.06,.12], d:[.38,.72,-.38], o:[.42,1.13,-.03], t:.05}, BACK = {h:[-.36,1.1,.5], d:[-.5,.72,.34], o:[.42,1.2,-.12], t:.85},
    FOLLOW = {h:[.3,1.5,-.24], d:[-.42,.3,-.86], o:[.12,1.12,-.36], t:-.75}, SLUMP = {h:[.1,.62,.27], d:[.16,-.98,.1], o:[.1,.62,-.27], t:0};
function mixP(a,b,t){ return {h:mixA(a.h,b.h,t), d:mixA(a.d,b.d,t), o:mixA(a.o,b.o,t), t:a.t+(b.t-a.t)*t}; }

Robot.prototype.place = function(x, z){ this.x = x; this.z = z; this.vx = this.vz = 0; this.fol = 0; this.legs.forEach(function(l){ l.x = x; l.z = z+l.s*.14; l.y = 0; l.t = -1; }); };
/* one 60 Hz tick. i = {x, z, ttc: ticks to contact or null, cx, cy, cz: contact point, slump: 0..1, bx, by, bz: where to look} */
Robot.prototype.step = function(i){
  var f = this.f, S = this; if (this.x === null || Math.abs(i.x-this.x) > 1.2) this.place(i.x, i.z);
  this.tm += 1/60; this.vx += ((i.x-this.x)-this.vx)*.35; this.x = i.x; var dz = clamp((i.z-this.z)*.1,-.045,.045); this.vz += (dz-this.vz)*.3; this.z += this.vz;
  this.sl += ((i.slump||0)-this.sl)*.06;
  var sp = Math.hypot(this.vx,this.vz), n = clamp(15-sp*150,6,15);
  /* feet stay planted until they lag behind the body, then take a step */
  var far = null, fd = 0;
  this.legs.forEach(function(l){ l.hx = S.x+S.vx*8+f*l.s*-.05*(1-S.sl); l.hz = S.z+l.s*(.15-.03*S.sl)+S.vz*8; var d = Math.hypot(l.x-l.hx,l.z-l.hz); if (l.t < 0 && d > fd){ fd = d; far = l; } });
  var busy = this.legs.filter(function(l){ return l.t >= 0 && l.t/l.d < (sp > .035 ? .72 : 1); }).length;
  if (far && !busy && fd > .1+sp*.6){ far.t = 0; far.d = n; far.a = [far.x,far.z]; far.b = [far.hx+this.vx*n*.55, far.hz+this.vz*n*.55]; }
  this.legs.forEach(function(l){ if (l.t < 0) return; l.t++; var u = l.t/l.d, e = ease(u); l.x = l.a[0]+(l.b[0]-l.a[0])*e; l.z = l.a[1]+(l.b[1]-l.a[1])*e; l.y = Math.sin(Math.PI*u)*(.05+Math.min(.13,sp*1.7)); l.u = u; if (u >= 1){ l.t = -1; l.y = 0; } });
  /* stroke: ready, backswing, contact, follow-through */
  var P = READY, snap = .3;
  if (i.ttc != null && i.ttc < 42 && !this.fol){
    this.con = [clamp((i.cx-this.x)*f,-.25,.75), clamp(i.cy,.35,1.9), clamp(i.cz-this.z,.2,1.05)];
    var cd = [.2,.1+(this.con[1]-1)*.45,.95], L = Math.hypot(cd[0],cd[1],cd[2]); cd = cd.map(function(v){ return v/L; });
    this.CP = {d:cd, h:[this.con[0]-cd[0]*RK, this.con[1]-cd[1]*RK, this.con[2]-cd[2]*RK], o:[.16,1.15,-.38], t:.02};
    if (i.ttc > 11) P = mixP(READY,BACK,ease((42-i.ttc)/20)); else { var u = 1-Math.max(0,i.ttc)/11; P = mixP(BACK,this.CP,u*u*(1.6-.6*u)); snap = .3+.7*u; }
    if (i.ttc <= 0) this.fol = 34;
  }
  if (this.fol){ var w = 1-this.fol/34; P = w < .42 ? mixP(this.CP,FOLLOW,ease(w/.42)) : mixP(FOLLOW,READY,ease((w-.42)/.58)); snap = .55; this.fol--; }
  if (this.sl > .01){ P = mixP(P,SLUMP,this.sl); snap = .2; }
  this.hand = mixA(this.hand,P.h,snap); this.dir = mixA(this.dir,P.d,snap); this.off = mixA(this.off,P.o,.25); this.tw += (P.t-this.tw)*snap;
  v0.set(i.bx,i.by,i.bz); this.look.lerp(v0,.25);
};
Robot.prototype.pose = function(){
  var f = this.f, S = this, sl = this.sl, br = Math.sin(this.tm*2.2)*.006, sp = Math.hypot(this.vx,this.vz);
  var hip = .845-.02*Math.min(1,sp*18)-.015*sl+br*.5-.03*(1-sl), P = new V(this.x,hip,this.z);
  this.legs.forEach(function(l){ var d = Math.hypot(l.x-S.x, l.z-(S.z+l.s*.085)), r = Math.sqrt(Math.max(.2,.83*.83-d*d))+.085+l.y; if (r < P.y) P.y = r; });
  this.hip += (P.y-this.hip)*.5; P.y = this.hip;
  var lean = clamp(.1+this.vx*f*3.2,-.22,.42)*(1-sl)+.34*sl, side = clamp(this.vz*3.5,-.25,.25)*(1-sl);
  var base = new T.Quaternion().setFromAxisAngle(UP, f > 0 ? 0 : Math.PI), ql = new T.Quaternion().setFromEuler(new T.Euler(side,0,-f*lean)), qy = new T.Quaternion().setFromAxisAngle(UP,-f*this.tw);
  this.pelvis.position.copy(P); this.pelvis.quaternion.copy(new T.Quaternion().setFromEuler(new T.Euler(side*.4,0,-f*lean*.35))).multiply(q0.setFromAxisAngle(UP,-f*this.tw*.3)).multiply(base);
  this.chest.quaternion.copy(ql).multiply(qy).multiply(base); this.chest.position.set(0,.15,0).applyQuaternion(this.pelvis.quaternion).add(P);
  /* head looks at the ball */
  var hp = new V(.012,.565,0).applyQuaternion(this.chest.quaternion).add(this.chest.position), to = v2.subVectors(this.look,hp), yaw = clamp(Math.atan2(-to.z*f,Math.abs(to.x)+.2),-.8,.8), pit = clamp(Math.atan2(to.y,Math.hypot(to.x,to.z)),-.45,.6);
  this.head.position.copy(hp); this.head.quaternion.copy(base).multiply(q0.setFromEuler(new T.Euler(0,yaw*(1-sl),(pit*(1-sl)-.55*sl),"YZX")));
  if (!this.ghost){ var bl = (this.tm%3.7) < .1 ? .15 : 1; this.eyes.forEach(function(e){ e.scale.set(1, sl > .5 ? .22 : bl, 1); }); }
  /* legs */
  var fwd = new V(f,0,0);
  this.legs.forEach(function(l){
    var h = new V(0,-.005,l.s*f*.088).applyQuaternion(S.pelvis.quaternion).add(P); if (f < 0) h = new V(0,-.005,-l.s*.088).applyQuaternion(S.pelvis.quaternion).add(P);
    var pitch = l.t >= 0 ? Math.sin(l.u*Math.PI*2)*-.42 : 0, a = new V(l.x,.085+l.y,l.z), k = ik(h,a,LEG[0],LEG[1],v2.set(f,0,l.s*.12));
    between(l.th,k,h); between(l.sh,a,k); l.hp.position.copy(h); l.kn.position.copy(k); l.kn.quaternion.copy(l.sh.quaternion);
    l.ft.position.set(a.x,a.y-.085,a.z); l.ft.rotation.set(0,f > 0 ? 0 : Math.PI,pitch);
  });
  /* arms and racket */
  function W(p){ return new V(S.x+p[0]*f, p[1]-(.86-S.hip), S.z+p[2]); }
  this.arms.forEach(function(a){
    var ls = a.s*f, sh = new V(0,.315,ls*.205).applyQuaternion(S.chest.quaternion).add(S.chest.position), t = W(a.s > 0 ? S.hand : S.off), e = ik(sh,t,ARM[0],ARM[1],v2.set(-f*.55,-1,a.s*.45));
    a.sd.position.copy(sh); a.ring.position.copy(sh).addScaledVector(v0.subVectors(e,sh).normalize(),.035); between(a.up,e,sh); between(a.lo,t,e); a.el.position.copy(e); a.hd.position.copy(t); a.p.copy(t);
  });
  var d = new V(this.dir[0]*f,this.dir[1],this.dir[2]).normalize(), nrm = new V(f,.08,0); nrm.addScaledVector(d,-nrm.dot(d)); if (nrm.lengthSq() < .02) nrm.set(0,0,1).addScaledVector(d,-d.z); nrm.normalize();
  m0.makeBasis(v2.crossVectors(d,nrm).normalize().clone(), d, nrm); this.racket.quaternion.setFromRotationMatrix(m0); this.racket.position.copy(this.arms[0].p);
};
Robot.prototype.show = function(v){ this.g.visible = v; };
Robot.prototype.head3 = function(){ return new V(0,RK,0).applyQuaternion(this.racket.quaternion).add(this.racket.position); };

/* ---------- court ---------- */
var PAL = {
  night:{top:"#120c17", mid:"#2b1d33", hor:"#573846", fog:0x2a1d31, key:0xffe7c4, keyI:2.9, rim:0xffb27a, rimI:1.5, hemi:[0x7a6680,0x6a4434,.7], wall:0x263b32, stand:0x2b2031, env:.55, exp:1.08},
  day:{top:"#f6e6cf", mid:"#f8dcc0", hor:"#fbe9d6", fog:0xf4dcc2, key:0xfff0d6, keyI:3.4, rim:0xffd2a0, rimI:.7, hemi:[0xfff1df,0xc08a62,1.5], wall:0x5f8a70, stand:0xcdb5a2, env:.9, exp:1.0}
};
var CAMS = {play:{p:[-4.9,1.62,5.1], t:[-1.05,.93,-.1], f:37}, wide:{p:[.2,1.85,8.7], t:[0,.86,0], f:34}, behind:{p:[-6.9,2.05,1.9], t:[.4,.85,-.3], f:42}, hero:{p:[-4.6,1.4,4.3], t:[-1.25,.98,-.1], f:35}};

window.Court3D = function(canvas, o){
  var R = new T.WebGLRenderer({canvas:canvas, antialias:true, powerPreference:"high-performance"}); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping;
  var sc = new T.Scene(), cam = new T.PerspectiveCamera(33,2,.1,80), rob = [], gh = [], camN = o.cam || "wide", cp = new V(), ct = new V(), first = true, tmr = 0;
  var hemi = new T.HemisphereLight(0xffffff,0x886644,1), key = new T.DirectionalLight(0xffffff,3), rim = new T.DirectionalLight(0xffffff,1); sc.add(hemi,key,key.target,rim);
  key.position.set(-3.2,8.5,6.2); key.castShadow = true; key.shadow.mapSize.set(2048,2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02; var c = key.shadow.camera; c.left = -7; c.right = 7; c.top = 6; c.bottom = -5; c.near = 1; c.far = 24; key.shadow.radius = 4; rim.position.set(5,4.5,-7);
  /* sky */
  var sky = new T.Mesh(new T.SphereGeometry(40,32,20), new T.MeshBasicMaterial({side:T.BackSide, fog:false})); sc.add(sky);
  /* clay */
  function speck(g,w,h,n,a){ for (var i=0;i<n;i++){ g.fillStyle = Math.random() < .5 ? "rgba(255,225,190,"+a*Math.random()+")" : "rgba(60,20,5,"+a*Math.random()+")"; g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*2,1+Math.random()); } }
  var gt = canvasTex(1024,1024,function(g,w,h){ g.fillStyle = "#6f493d"; g.fillRect(0,0,w,h); speck(g,w,h,42000,.16); }); gt.wrapS = gt.wrapT = T.RepeatWrapping; gt.repeat.set(7,5);
  var ground = new T.Mesh(new T.PlaneGeometry(44,30), new T.MeshStandardMaterial({map:gt, roughness:.96})); ground.rotation.x = -Math.PI/2; ground.position.z = 2; ground.receiveShadow = true; sc.add(ground);
  var ctx = canvasTex(2048,1100,function(g,w,h){
    var k = w/11.6, X = function(m){ return w/2+m*k; }, Z = function(m){ return h/2+m*k; };
    g.fillStyle = "#875a49"; g.fillRect(0,0,w,h); speck(g,w,h,90000,.15);
    for (var i=0;i<26;i++){ g.strokeStyle = "rgba(255,220,185,"+(.03+Math.random()*.05)+")"; g.lineWidth = 6+Math.random()*26; g.beginPath(); var y = Math.random()*h; g.moveTo(0,y); g.bezierCurveTo(w*.3,y+30*Math.random(),w*.7,y-30*Math.random(),w,y+20*Math.random()); g.stroke(); }
    g.strokeStyle = "#fbf3e6"; g.lineWidth = .055*k; function box(a,b,c2,d){ g.strokeRect(X(a),Z(b),(c2-a)*k,(d-b)*k); }
    box(-5.3,-2.6,5.3,2.6); box(-5.3,-2.02,5.3,2.02); g.beginPath(); g.moveTo(X(-3.05),Z(-2.02)); g.lineTo(X(-3.05),Z(2.02)); g.moveTo(X(3.05),Z(-2.02)); g.lineTo(X(3.05),Z(2.02)); g.moveTo(X(-3.05),Z(0)); g.lineTo(X(3.05),Z(0)); g.stroke();
    speck(g,w,h,30000,.2);
  });
  var court = new T.Mesh(new T.PlaneGeometry(11.6*.83,6.23*.9), new T.MeshStandardMaterial({map:ctx, roughness:.93})); court.rotation.x = -Math.PI/2; court.position.y = .004; court.receiveShadow = true; sc.add(court);
  /* net */
  var nt = canvasTex(1024,150,function(g,w,h){ g.clearRect(0,0,w,h); g.strokeStyle = "rgba(25,18,24,.95)"; g.lineWidth = 1.7; for (var x=0;x<=w;x+=11){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,h); g.stroke(); } for (var y=0;y<=h;y+=11){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); } });
  var NH = .72, net = new T.Mesh(new T.PlaneGeometry(5.3,NH-.06), new T.MeshStandardMaterial({map:nt, transparent:true, side:T.DoubleSide, alphaTest:.05, roughness:1})); net.rotation.y = Math.PI/2; net.position.set(0,(NH-.06)/2,0); net.castShadow = true; sc.add(net);
  var white = new T.MeshStandardMaterial({color:0xfbf6ec, roughness:.7}), metal = new T.MeshStandardMaterial({color:0x3b3340, roughness:.4, metalness:.7});
  var band = new T.Mesh(new T.BoxGeometry(.03,.07,5.3), white); band.position.set(0,NH-.03,0); band.castShadow = true; sc.add(band);
  var strap = new T.Mesh(new T.BoxGeometry(.03,NH-.05,.06), white); strap.position.set(0,(NH-.05)/2,0); sc.add(strap);
  [2.68,-2.68].forEach(function(z){ var p = new T.Mesh(new T.CylinderGeometry(.04,.04,NH+.06,20), metal); p.position.set(0,(NH+.06)/2,z); p.castShadow = true; sc.add(p); });
  /* wall, stands, crowd, lamps */
  var wallM = new T.MeshStandardMaterial({roughness:.95}), standM = new T.MeshStandardMaterial({roughness:1});
  var wall = new T.Mesh(new T.BoxGeometry(30,1.25,.14), wallM); wall.position.set(0,.62,-4.7); wall.receiveShadow = true; sc.add(wall);
  for (var s=0;s<5;s++){ var st = new T.Mesh(new T.BoxGeometry(30,.5,.9), standM); st.position.set(0,1.15+s*.42,-5.4-s*.85); sc.add(st); }
  var nC = 330, crowd = new T.InstancedMesh(new T.CapsuleGeometry(.13,.2,4,8), new T.MeshStandardMaterial({roughness:.95}), nC), heads = new T.InstancedMesh(new T.SphereGeometry(.095,10,8), new T.MeshStandardMaterial({roughness:.9}), nC), CC = ["#5a4a55","#4a3b4c","#63503f","#4c5145","#6b5d55","#3f3342","#5d4242"].map(function(h){ return new T.Color(h); }), SK = ["#8a6d5a","#6e5040","#513a30","#94775f"].map(function(h){ return new T.Color(h); }), seat = [];
  for (var i=0;i<nC;i++){ var row = i%5, sx = -14+Math.floor(i/5)*(28/(nC/5))+(Math.random()-.5)*.16; seat.push([sx,1.62+row*.42,-5.32-row*.85,Math.random()*6.3]); crowd.setColorAt(i,CC[Math.random()*CC.length|0]); heads.setColorAt(i,SK[Math.random()*4|0]); }
  function sit(t){ for (var i=0;i<nC;i++){ var q = seat[i], up = Math.max(0,cheer)*Math.abs(Math.sin(t*7+q[3]))*.12; m0.makeTranslation(q[0],q[1]+up,q[2]); crowd.setMatrixAt(i,m0); m0.makeTranslation(q[0],q[1]+.29+up,q[2]); heads.setMatrixAt(i,m0); } crowd.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true; }
  sc.add(crowd,heads); var cheer = 0; sit(0);
  var glowT = canvasTex(128,128,function(g){ var r = g.createRadialGradient(64,64,0,64,64,64); r.addColorStop(0,"rgba(255,246,222,1)"); r.addColorStop(.18,"rgba(255,232,190,.5)"); r.addColorStop(1,"rgba(255,220,170,0)"); g.fillStyle = r; g.fillRect(0,0,128,128); }), lamps = new T.Group(); sc.add(lamps);
  [-6.2,6.2].forEach(function(x){ var p = new T.Mesh(new T.CylinderGeometry(.06,.08,6,12), metal); p.position.set(x,3,-9.6); lamps.add(p); for (var k=0;k<6;k++){ var l = new T.Mesh(new T.CircleGeometry(.17,20), new T.MeshBasicMaterial({color:0xfff3d6, fog:false})); l.position.set(x-.5+(k%3)*.5,5.6+Math.floor(k/3)*.46,-9.5); lamps.add(l); } var h = new T.Sprite(new T.SpriteMaterial({map:glowT, transparent:true, depthWrite:false, fog:false, opacity:.5, blending:T.AdditiveBlending})); h.scale.set(6,6,1); h.position.set(x,5.8,-9.3); lamps.add(h); });
  /* ball, trail, dust, marks */
  var ballM = new T.MeshStandardMaterial({color:0xd9ee3f, roughness:.75, emissive:0x93a81a, emissiveIntensity:.45}), ball = new T.Mesh(new T.SphereGeometry(.062,24,18), ballM); ball.castShadow = true; sc.add(ball);
  var trN = 14, trail = [], tr = []; for (i=0;i<trN;i++){ var tm = new T.Mesh(new T.SphereGeometry(.05,10,8), new T.MeshBasicMaterial({color:0xe6f56a, transparent:true, opacity:0, depthWrite:false})); sc.add(tm); tr.push(tm); }
  var dustT = canvasTex(64,64,function(g){ var r = g.createRadialGradient(32,32,0,32,32,32); r.addColorStop(0,"rgba(205,150,120,.75)"); r.addColorStop(1,"rgba(205,150,120,0)"); g.fillStyle = r; g.fillRect(0,0,64,64); }), dust = [], marks = [];
  for (i=0;i<20;i++){ var d = new T.Sprite(new T.SpriteMaterial({map:dustT, transparent:true, depthWrite:false, opacity:0})); d.visible = false; d.l = 0; sc.add(d); dust.push(d); }
  for (i=0;i<8;i++){ var mk = new T.Mesh(new T.CircleGeometry(.075,20), new T.MeshBasicMaterial({color:0x4d2a1e, transparent:true, opacity:0, depthWrite:false})); mk.rotation.x = -Math.PI/2; mk.scale.set(1.5,1,1); mk.position.y = .009; sc.add(mk); marks.push(mk); }
  function puff(x,z,n,s){ for (var i=0,k=0;i<dust.length && k<n;i++){ var d = dust[i]; if (d.l > 0) continue; k++; d.l = 1; d.visible = true; d.position.set(x+(Math.random()-.5)*.08,.03,z+(Math.random()-.5)*.08); d.v = [(Math.random()-.5)*.022,.006+Math.random()*.014,(Math.random()-.5)*.016]; d.s = s*(.6+Math.random()*.7); } }
  var mkI = 0; function mark(x,z){ var m = marks[mkI++%marks.length]; m.position.x = x; m.position.z = z; m.material.opacity = .55; }
  /* where the ball will be met */
  var ring = new T.Mesh(new T.RingGeometry(.2,.235,48), new T.MeshBasicMaterial({color:new T.Color(o.color), transparent:true, opacity:0, depthWrite:false})); ring.rotation.x = -Math.PI/2; ring.position.y = .012; sc.add(ring);
  var area = new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2), new T.MeshBasicMaterial({map:canvasTex(128,128,function(g){ g.fillStyle = "rgba(255,244,222,.34)"; g.fillRect(0,0,128,128); g.strokeStyle = "rgba(255,244,222,.95)"; g.lineWidth = 7; g.strokeRect(0,0,128,128); }), transparent:true, depthWrite:false, toneMapped:false})); area.visible = false; sc.add(area);
  /* ball machine */
  var mach = null;
  if (o.machine != null){
    mach = new T.Group(); sc.add(mach); mach.position.set(o.machine,0,0); var bodyM = new T.MeshPhysicalMaterial({color:0x4a3f50, roughness:.45, clearcoat:.4}), accM = new T.MeshStandardMaterial({color:o.color, roughness:.4});
    var ad = function(geo,mat,x,y,z){ var m = new T.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow = m.receiveShadow = true; mach.add(m); return m; };
    var bd = ad(new T.CylinderGeometry(.3,.34,.72,40),bodyM,0,.5,0); bd.scale.z = .85; ad(new T.CylinderGeometry(.305,.31,.05,40),accM,0,.72,0).scale.z = .85; ad(new T.CylinderGeometry(.4,.3,.2,40,1,true),bodyM,0,.96,0).material.side = T.DoubleSide;
    for (i=0;i<16;i++) ad(new T.SphereGeometry(.062,14,10),ballM,Math.cos(i*2.4)*.27*Math.sqrt(i/16),1.0+(i%3)*.03,Math.sin(i*2.4)*.25*Math.sqrt(i/16));
    [.3,-.3].forEach(function(z){ var w = ad(new T.TorusGeometry(.1,.04,12,28),metal,.12,.14,z); }); mach.barrel = ad(new T.CylinderGeometry(.09,.11,.42,28),metal,-.36,.68,0); mach.barrel.rotation.z = Math.PI/2-.42; ad(new T.TorusGeometry(.095,.02,10,28),accM,-.545,.765,0).rotation.set(0,Math.PI/2,0);
  }
  (o.players||[]).forEach(function(p){ var r = new Robot(sc,p.face,p.color,false); r.place(p.x,0); rob.push(r); });
  for (i=0;i<(o.ghosts||0);i++) gh.push(new Robot(sc,1,o.color,true));
  /* theme */
  var pm = new T.PMREMGenerator(R), envRT = null;
  function theme(dark){
    var P = dark ? PAL.night : PAL.day; if (sky.material.map) sky.material.map.dispose();
    sky.material.map = canvasTex(8,256,function(g){ var l = g.createLinearGradient(0,0,0,256); l.addColorStop(0,P.top); l.addColorStop(.34,P.mid); l.addColorStop(.5,P.hor); l.addColorStop(1,P.hor); g.fillStyle = l; g.fillRect(0,0,8,256); }); sky.material.needsUpdate = true;
    sc.fog = new T.Fog(P.fog, 11, dark ? 26 : 34); hemi.color.setHex(P.hemi[0]); hemi.groundColor.setHex(P.hemi[1]); hemi.intensity = P.hemi[2]; key.color.setHex(P.key); key.intensity = P.keyI; rim.color.setHex(P.rim); rim.intensity = P.rimI; wallM.color.setHex(P.wall); standM.color.setHex(P.stand); lamps.visible = dark; R.toneMappingExposure = P.exp;
    var es = new T.Scene(), a = function(c,i,x,y,z,w,h){ var m = new T.Mesh(new T.PlaneGeometry(w,h), new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i), side:T.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); es.add(m); };
    es.background = new T.Color(P.mid).multiplyScalar(dark ? .8 : .9); a("#fff0d8",9,-4,7,5,5,3); a("#ffd9b0",4,6,3,-5,3,4); a("#b0623c",1.2,0,-5,0,16,16); a("#fff6ea",3,0,3,9,8,1.2);
    if (envRT) envRT.dispose(); envRT = pm.fromScene(es,.03); sc.environment = envRT.texture; [].concat(rob).forEach(function(r){ ["shell","dark","joint","acc","visor"].forEach(function(k){ r.M[k].envMapIntensity = P.env; }); });
  }
  theme(o.dark !== false);
  /* ---------- per tick ---------- */
  var bz = 0, bvz = 0, b = {x:0,y:1,z:0}, zp = rob.map(function(){ return 0; }), rcv = -1, look = 0, shake = 0;
  var S = {
    robots:rob,
    /* a new flight: T ticks until player r meets it. The sideways motion is ours, the game itself is planar. */
    shot:function(r, ticks, fromZ, spread){ if (fromZ != null) bz = fromZ; var tz = (Math.random()-.5)*2.2*(spread == null ? 1 : spread); rcv = r; bvz = (tz-bz)/Math.max(20,ticks); if (r >= 0) zp[r] = tz-.6; if (fromZ != null) trail.length = 0; },
    ballZ:function(){ return bz; },
    home:function(i,z){ zp[i] = z; },
    /* the area where balls are sent to land */
    zone:function(x0,x1,z){ area.visible = true; area.position.set((x0+x1)/2,.013,0); area.scale.set(x1-x0,1,2*z); },
    /* s = {ball:{x,y,on}, bounce, hit, players:[{x, ttc, cx, cy, slump}], ghosts:[{x, ok}], ring: x or null, cheer} */
    step:function(s){
      tmr++; b.x = s.ball.x; b.y = Math.max(.062,s.ball.y); if (s.ball.fly) bz += bvz; b.z = bz; ball.visible = s.ball.on !== false;
      if (s.ball.fly){ trail.push([b.x,b.y,b.z]); if (trail.length > trN) trail.shift(); } else if (trail.length) trail.shift();
      if (s.bounce){ puff(b.x,b.z,5,.2); mark(b.x,b.z); } if (s.hit){ shake = 1; puff(rob[s.hit-1] ? rob[s.hit-1].x : 0, rob[s.hit-1] ? rob[s.hit-1].z : 0,3,.16); }
      if (s.cheer) cheer = 1; if (cheer > 0){ cheer -= .012; sit(tmr/60); }
      rob.forEach(function(r,i){ var p = s.players[i]; r.step({x:p.x, z:zp[i], ttc:p.ttc, cx:p.cx, cy:p.cy, cz:bz+bvz*Math.max(0,p.ttc||0), slump:p.slump, bx:b.x, by:b.y, bz:b.z});
        if (Math.abs(r.vx) > .045 && tmr%7 === 0) puff(r.x-r.vx*4,r.z,1,.14); });
      gh.forEach(function(r,i){ var p = s.ghosts && s.ghosts[i]; r.show(!!p); if (!p) return; r.step({x:p.x, z:zp[0]-.45-i*.38, ttc:null, slump:0, bx:b.x, by:b.y, bz:b.z}); r.gm.opacity += ((p.ok == null ? .13 : (p.ok ? .3 : .04))-r.gm.opacity)*.15; });
      dust.forEach(function(d){ if (d.l <= 0) return; d.l -= .028; d.position.x += d.v[0]; d.position.y += d.v[1]; d.position.z += d.v[2]; d.v[1] *= .95; if (d.l <= 0) d.visible = false; });
      marks.forEach(function(m){ if (m.material.opacity > 0) m.material.opacity -= .0016; });
      ring.material.opacity += (((s.ring != null) ? .85 : 0)-ring.material.opacity)*.15; if (s.ring != null){ ring.position.x = s.ring; ring.position.z = zp[0]+.6; }
    },
    /* at the moment of contact the ball leaves from the strings */
    cam:function(n){ camN = n; }, camName:function(){ return camN; },
    render:function(){
      var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; var pr = Math.min(2,window.devicePixelRatio||1); if (canvas.width !== Math.round(w*pr) || canvas.height !== Math.round(h*pr)){ R.setPixelRatio(pr); R.setSize(w,h,false); }
      var K, asp = w/h; if (camN === "close"){ var r0 = rob[0]; K = {p:[r0.x+1.9,1.55,r0.z+4.1], t:[r0.x+.45,1.08,r0.z*.6], f:33}; } else K = CAMS[camN];
      var a = first ? 1 : .07; cp.lerp(v0.fromArray(K.p),a); ct.lerp(v0.fromArray(K.t),a); var vf = 2*Math.atan(Math.tan(K.f*Math.PI/360)*Math.max(1,1.78/asp))*180/Math.PI; cam.fov += (vf-cam.fov)*a; first = false; cam.aspect = asp; cam.position.copy(cp); cam.lookAt(ct); cam.updateProjectionMatrix();
      rob.forEach(function(r){ r.pose(); }); gh.forEach(function(r){ if (r.g.visible) r.pose(); });
      ball.position.set(b.x,b.y,b.z); tr.forEach(function(m,i){ var p = trail[trail.length-2-i]; m.visible = !!p && ball.visible; if (p){ m.position.set(p[0],p[1],p[2]); var q = 1-i/trN; m.scale.setScalar(.35+.6*q); m.material.opacity = .34*q*q; } });
      R.render(sc,cam);
    },
    settle:function(){ first = true; },
    pick:function(e){ var r = canvas.getBoundingClientRect(), rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),cam); var p = new V(); return rc.ray.intersectPlane(new T.Plane(UP,0),p) ? p : null; },
    theme:theme,
    dispose:function(){ sc.traverse(function(m){ if (m.geometry) m.geometry.dispose(); if (m.material){ if (m.material.map && m.material.map !== strTex) m.material.map.dispose(); m.material.dispose(); } }); if (envRT) envRT.dispose(); pm.dispose(); R.dispose(); R.forceContextLoss(); }
  };
  return S;
};
})();

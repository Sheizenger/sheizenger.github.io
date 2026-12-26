/* A T-shirt that is sewn from flat pattern pieces: front, back and two sleeves are the same meshes from start to end,
   every vertex knows its place on the pattern and its place on the body. Needs three.min.js. Units are metres. */
(function(){
"use strict";
var T = window.THREE;
function clamp(v,a,b){ return v < a ? a : (v > b ? b : v); }
function sm(a,b,t){ t = clamp((t-a)/(b-a),0,1); return t*t*(3-2*t); }
function mix(a,b,t){ return a+(b-a)*t; }
function pw(P,y){ for (var i=1;i<P.length;i++) if (y >= P[i][0]) { var t = (y-P[i][0])/(P[i-1][0]-P[i][0]); t = t*t*(3-2*t); return P[i][1]+(P[i-1][1]-P[i][1])*t; } return P[P.length-1][1]; }
var NK = .088, SH = .213, HEM = -.7, ARM = -.238;
/* half width of the pattern at height y: shoulder tip, armhole, side seam, hem */
function W(y){ return pw([[.05,SH],[-.045,SH],[-.13,.188],[ARM,.252],[-.42,.243],[HEM,.256]], y); }
function top(x, front){ var a = Math.abs(x); return a < NK ? -(front ? .092 : .026)*Math.sqrt(1-(a/NK)*(a/NK)) : -.048*(a-NK)/(SH-NK); }
/* a pattern point on the body */
function body(x, y, front, fold, out){
  var s = Math.max(0, (Math.abs(x) < NK ? 0 : -.048*(Math.min(Math.abs(x),SH)-NK)/(SH-NK))-y), w = W(y), th = x/w*Math.PI/2, nd = .062*Math.sqrt(Math.max(0,1-(x/NK)*(x/NK)));
  var k = 1-Math.exp(-s/.085), A = pw([[0,.2],[-.24,.194],[-.42,.186],[HEM,.202]],y), B = nd+((front ? .128 : .112)+pw([[0,0],[-.24,.006],[-.45,-.004],[HEM,.012]],y)-nd)*(1-Math.exp(-s/.06));
  var X = mix(x, A*Math.sin(th), k), Z = B*Math.pow(Math.max(0,Math.cos(th)),.72), d = 0;
  if (fold){ var q = sm(.1,.62,-y), edge = Math.pow(Math.max(0,Math.cos(th)),.35), sg = front ? 0 : 2.1;
    var rd = function(t){ return Math.pow(1-Math.abs(Math.sin(t)),2.2); };
    d = .0165*rd(x*11.5+y*2.6+sg+Math.sin(y*6+sg)*.55)*sm(.22,.6,-y)                                     /* drape towards the hem */
      + .011*rd((y+Math.abs(x)*1.15)*10.5+.35+sg)*sm(.03,.13,Math.abs(x))*sm(.1,.2,-y)*(1-sm(.4,.56,-y))*edge   /* pulls from the armpits to the chest */
      + .009*rd((y-x*.42)*13+1.2+sg+Math.sin(x*14)*.25)*sm(.36,.47,-y)*(1-sm(.55,.66,-y))                       /* slack at the waist */
      + .011*Math.sin(x*8.5+y*4+sg)*sm(.2,.6,-y)+.0022*Math.sin(y*41+x*23+sg);
    d *= fold; Z += d*edge; X += d*Math.sin(th)*.9; }
  out[0] = X; out[1] = y; out[2] = front ? Z : -Z; return out;
}
/* sleeve: a runs around the arm (0 and 1 meet under the arm, .5 is the shoulder), b runs from armhole to cuff */
var tmp = [0,0,0];
function sleeve(a, b, s, fold, out){
  var fr = a < .5, u = fr ? a*2 : (1-a)*2, y = mix(ARM,-.048,u); body(W(y)*.9995, y, fr, 0, tmp);
  var ph = a*Math.PI*2, c = -Math.cos(ph), z = Math.sin(ph), r = .083, cx = .338+.62*r*c*1.02, cy = -.262+.78*r*c*1.02, cz = z*r*.98, k = Math.pow(b,.86), bulge = Math.sin(Math.PI*Math.min(1,b*1.15))*.014;
  var X = mix(tmp[0],cx,k)+bulge*(.4+.5*c), Y = mix(y,cy,k)+bulge*(.35+.75*c), Z = mix(tmp[2],cz,k)+z*bulge*1.5;
  if (fold){ var f = (Math.sin(b*19+c*2.4)*.0036*(1-c*.4)+Math.sin(ph*3+b*6)*.0034)*Math.sin(Math.PI*Math.min(1,b*1.25))*fold+Math.sin(ph*4+1)*.003*b*b*fold; X += f*c*.6; Y += f*c*.8; Z += f*z; }
  out[0] = X*s; out[1] = Y; out[2] = Z; return out;
}
function sleeveFlat(a, b, out){ var x = (a-.5)*2, hw = mix(.232,.178,b), cap = .118*Math.pow(Math.cos(x*Math.PI/2),1.25); out[0] = x*hw; out[1] = mix(cap-.03,-.185,b); out[2] = 0; return out; }

function tex(n, rep, draw){ var c = document.createElement("canvas"); c.width = c.height = n; draw(c.getContext("2d"),n); var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep,rep); t.anisotropy = 8; return t; }
var FAB = {
  cotton:{rough:.88, sheen:.55, coat:0, bump:.5, fold:1, env:.3, t:function(){ return tex(64,62,function(g,n){ g.fillStyle = "#808080"; g.fillRect(0,0,n,n); for (var i=0;i<4;i++) for (var j=0;j<4;j++){ var x = i*16, y = j*16; g.strokeStyle = "#e4e4e4"; g.lineWidth = 4.4; g.beginPath(); g.moveTo(x+2,y); g.quadraticCurveTo(x+8,y+13,x+14,y); g.stroke(); g.strokeStyle = "#3a3a3a"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x+2,y+4); g.quadraticCurveTo(x+8,y+17,x+14,y+4); g.stroke(); } }); }},
  silk:{rough:.3, sheen:.2, coat:.35, bump:.12, fold:1.3, env:.75, t:function(){ return tex(32,90,function(g,n){ g.fillStyle = "#808080"; g.fillRect(0,0,n,n); g.fillStyle = "#9a9a9a"; for (var i=0;i<n;i+=4) g.fillRect(0,i,n,2); }); }},
  denim:{rough:.93, sheen:.15, coat:0, bump:1.2, fold:.75, env:.22, t:function(){ return tex(64,46,function(g,n){ g.fillStyle = "#6e6e6e"; g.fillRect(0,0,n,n); g.strokeStyle = "#e0e0e0"; g.lineWidth = 4.2; for (var i=-n;i<n*2;i+=10.667){ g.beginPath(); g.moveTo(i,0); g.lineTo(i+n,n); g.stroke(); } }); }}
};

window.Shirt3D = function(canvas, o){
  var R = new T.WebGLRenderer({canvas:canvas, antialias:true, alpha:true}); R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  var sc = new T.Scene(), cam = new T.PerspectiveCamera(24,1.8,.1,20), grp = new T.Group(); sc.add(grp); cam.position.set(0,.02,3.1);
  var key = new T.DirectionalLight(0xfff1dd,3.3), fill = new T.DirectionalLight(0xffd9c0,.3), back = new T.DirectionalLight(0xffc9a0,2.4), hemi = new T.HemisphereLight(0xffffff,0x6a4a55,.18); key.position.set(-2.2,1.15,1.05); fill.position.set(2.2,.2,1.8); back.position.set(1.2,1.2,-2); sc.add(key,fill,back,hemi);
  key.castShadow = true; key.shadow.mapSize.set(2048,2048); var kc = key.shadow.camera; kc.left = kc.bottom = -.75; kc.right = kc.top = .75; kc.near = .5; kc.far = 5; key.shadow.bias = -.0012; key.shadow.normalBias = .006; key.shadow.radius = 5;
  var mat = new T.MeshPhysicalMaterial({side:T.DoubleSide, roughness:.9}), wire = new T.LineBasicMaterial({transparent:true, depthWrite:false}), edge = new T.LineBasicMaterial({transparent:true}), stitch = new T.LineBasicMaterial({transparent:true, depthWrite:false}), dash = new T.LineBasicMaterial({transparent:true, depthWrite:false}), grain = new T.LineBasicMaterial({transparent:true, depthWrite:false});
  var sway = new T.Group(); grp.add(sway); var pcs = [], tw = {};
  /* pieces */
  function piece(nu, nv, flat, sewn, off, ringed){
    var n = (nu+1)*(nv+1), g = new T.BufferGeometry(), pos = new Float32Array(n*3), F = new Float32Array(n*3), S0 = new Float32Array(n*3), S1 = new Float32Array(n*3), uv = new Float32Array(n*2), idx = [], q = [0,0,0], i, j, k = 0;
    for (j=0;j<=nv;j++) for (i=0;i<=nu;i++,k++){ flat(i/nu,j/nv,q); F.set([q[0]+off[0],q[1]+off[1],0],k*3); uv.set([q[0],q[1]],k*2); sewn(i/nu,j/nv,0,q); S0.set(q,k*3); sewn(i/nu,j/nv,1,q); S1.set(q,k*3); if (i < nu && j < nv){ var a = k, b = k+1, c = k+nu+1, d = c+1; idx.push(a,c,b,b,c,d); } }
    g.setAttribute("position", new T.BufferAttribute(pos,3)); g.setAttribute("uv", new T.BufferAttribute(uv,2)); g.setIndex(idx); g.setAttribute("normal", new T.BufferAttribute(new Float32Array(n*3),3));
    var m = new T.Mesh(g,mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; sway.add(m);
    function id(i,j){ return j*(nu+1)+i; }
    function lines(list, mt){ var h = new T.BufferGeometry(); h.setAttribute("position", g.attributes.position); h.setIndex(list); var l = new T.LineSegments(h,mt); l.frustumCulled = false; sway.add(l); return l; }
    var wi = [], st = Math.round(nu/18), ed = [], hs = [], da = [];
    for (j=0;j<=nv;j+=st) for (i=0;i<nu;i++) wi.push(id(i,j),id(i+1,j)); for (i=0;i<=nu;i+=st) for (j=0;j<nv;j++) wi.push(id(i,j),id(i,j+1)); for (j=0;j+st<=nv;j+=st) for (i=0;i+st<=nu;i+=st) for (k=0;k<st;k++) wi.push(id(i+k,j+k),id(i+k+1,j+k+1));
    for (i=0;i<nu;i++) ed.push(id(i,0),id(i+1,0),id(i,nv),id(i+1,nv)); for (j=0;j<nv;j++) ed.push(id(0,j),id(0,j+1),id(nu,j),id(nu,j+1));
    var hr = nv-Math.max(2,Math.round(nv*.035)); for (i=0;i<nu;i+=2) hs.push(id(i,hr),id(i+1,hr));
    var iu = Math.round(nu*.06), iv = Math.round(nv*.04); for (i=iu;i<nu-iu;i+=2) da.push(id(i,iv),id(i+1,iv),id(i,nv-iv),id(i+1,nv-iv)); for (j=iv;j<nv-iv;j+=2) da.push(id(iu,j),id(iu,j+1),id(nu-iu,j),id(nu-iu,j+1));
    lines(wi,wire); lines(ed,edge); lines(hs,stitch); lines(da,dash); var gi = []; for (j=Math.round(nv*.38);j<nv*.66;j++) gi.push(id(nu/2,j),id(nu/2,j+1)); lines(gi,grain);
    pcs.push({g:g, pos:pos, F:F, S0:S0, S1:S1, d:off[2]||0}); return g;
  }
  function panel(front){ return [function(u,v,q){ var x = (u*2-1)*SH, y = mix(top(x,front),HEM+.012*(1-Math.pow(u*2-1,2))*-1,v); q[0] = (u*2-1)*W(Math.min(y,-.0)); q[1] = y; q[2] = 0; },
    function(u,v,f,q){ var x = (u*2-1)*SH, y = mix(top(x,front),HEM-.012*(1-Math.pow(u*2-1,2)),v); body((u*2-1)*W(y),y,front,f,q); }]; }
  var P = panel(true), Q = panel(false); piece(72,96,Q[0],Q[1],[-.585,0,0]); piece(72,96,P[0],P[1],[-.03,0,.04]);
  [1,-1].forEach(function(s){ piece(60,30,sleeveFlat,function(a,b,f,q){ sleeve(a,b,s,f,q); },[.525,s > 0 ? -.16 : -.53,.08]); });
  /* neck rib, drawn on the finished shape */
  var np = [], q = [0,0,0]; for (var i=0;i<=80;i++){ var a = i/80*Math.PI*2, fr = Math.cos(a) >= 0, x = Math.sin(a)*NK*.999; body(x, top(x,fr)-.001, fr, 0, q); np.push(new T.Vector3(q[0],q[1]+.004,q[2])); }
  np.pop(); var rib = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(np,true),160,.0095,10,true), mat.clone()); rib.scale.set(1,1,1); rib.castShadow = rib.receiveShadow = true; sway.add(rib);
  /* floor shadow */
  var fc = document.createElement("canvas"); fc.width = fc.height = 128; var fg = fc.getContext("2d"), rg = fg.createRadialGradient(64,64,4,64,64,64); rg.addColorStop(0,"rgba(0,0,0,.62)"); rg.addColorStop(1,"rgba(0,0,0,0)"); fg.fillStyle = rg; fg.fillRect(0,0,128,128);
  var fl = new T.Mesh(new T.PlaneGeometry(.95,.5), new T.MeshBasicMaterial({map:new T.CanvasTexture(fc), transparent:true, depthWrite:false})); fl.rotation.x = -Math.PI/2; fl.position.y = -.8; grp.add(fl);
  /* studio light for reflections */
  var es = new T.Scene(), pan = function(c,i,x,y,z,w,h){ var m = new T.Mesh(new T.PlaneGeometry(w,h), new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i), side:T.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); es.add(m); }; es.background = new T.Color("#5a464f"); pan("#fff2e0",10,-4,3,3,3,4); pan("#ffe0c8",4,5,0,2,2,5); pan("#ffffff",5,0,5,0,5,2);
  var pm = new T.PMREMGenerator(R), rt = pm.fromScene(es,.04); sc.environment = rt.texture;

  var v = -1, val = 0, fabN = o.fabric || "cotton", hex = o.color, dark = o.dark, yaw = -.32, ty = yaw, dragged = false, tt = 0, fabFold = 1, cur = new T.Color();
  function shape(){
    var p = val/100, sew = sm(.05,.46,p), sim = sm(.4,.74,p), ren = sm(.66,.94,p), Fb = FAB[fabN], amt = sim*Fb.fold;
    pcs.forEach(function(c,ci){ var e = sm(.02+ci*.05,.7+ci*.1,sew*1.02), P = c.pos, arc = Math.sin(Math.PI*e)*(ci === 0 ? -.16 : (ci === 1 ? .2 : (ci === 2 ? .12 : -.5))); for (var i=0;i<P.length;i+=3){ P[i] = c.F[i]+(c.S0[i]+(c.S1[i]-c.S0[i])*amt-c.F[i])*e; P[i+1] = c.F[i+1]+(c.S0[i+1]+(c.S1[i+1]-c.S0[i+1])*amt-c.F[i+1])*e; P[i+2] = c.d*(1-e)+(c.S0[i+2]+(c.S1[i+2]-c.S0[i+2])*amt)*e+arc; } c.g.attributes.position.needsUpdate = true; c.g.computeVertexNormals(); });
    var paper = new T.Color(dark ? "#7a5c80" : "#fbeef3"), cc = new T.Color(hex); cur.copy(paper).lerp(cc,ren); [mat,rib.material].forEach(function(m){ m.color.copy(cur); m.roughness = mix(.95,Fb.rough,ren); m.sheen = Fb.sheen*ren; m.sheenRoughness = .5; m.sheenColor.copy(cc).lerp(new T.Color("#ffffff"),.45); m.clearcoat = Fb.coat*ren; m.clearcoatRoughness = .4; m.envMapIntensity = Fb.env; m.bumpScale = Fb.bump*ren*(o.bump||1); });
    var ink = new T.Color(dark ? "#ffe3f4" : "#5a2f4c"); wire.color.copy(new T.Color(o.accent)); wire.opacity = .62*sm(.34,.48,p)*(1-sm(.72,.88,p)); edge.color.copy(ink); edge.opacity = .95*(1-sm(.6,.86,p)); edge.visible = edge.opacity > .02; stitch.color.set("#fff"); stitch.opacity = .55*ren; dash.color.set(o.accent); dash.opacity = .9*(1-sm(.05,.2,p)); grain.color.set(o.accent); grain.opacity = dash.opacity; rib.visible = p > .52; rib.scale.setScalar(1); rib.material.transparent = true; rib.material.opacity = sm(.52,.66,p); fl.material.opacity = sm(.4,.8,p)*(dark ? .9 : .5);
  }
  function fabric(n){ fabN = n; var t = FAB[n].t(); [mat,rib.material].forEach(function(m){ if (m.bumpMap && m === mat) m.bumpMap.dispose(); m.bumpMap = t; m.needsUpdate = true; }); shape(); }
  fabric(fabN);
  var dn = null; canvas.addEventListener("pointerdown",function(e){ dn = [e.clientX,ty]; dragged = true; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; }); canvas.addEventListener("pointermove",function(e){ if (dn){ ty = dn[1]+(e.clientX-dn[0])*.011; if (o.onmove) o.onmove(); } }); ["pointerup","pointercancel"].forEach(function(k){ canvas.addEventListener(k,function(){ dn = null; canvas.style.cursor = "grab"; }); }); canvas.style.cursor = "grab";
  return {
    set:function(x){ if (x === val && v === x) return; val = x; v = x; shape(); }, get:function(){ return val; }, fabric:fabric, color:function(h){ hex = h; shape(); }, theme:function(d){ dark = d; shape(); }, turn:function(d){ ty += d; dragged = true; },
    render:function(){
      tt++; var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; var pr = Math.min(2,window.devicePixelRatio||1); if (canvas.width !== Math.round(w*pr) || canvas.height !== Math.round(h*pr)){ R.setPixelRatio(pr); R.setSize(w,h,false); }
      var e = sm(.12,.5,val/100); if (!dragged) ty = -.3+Math.sin(tt*.008)*.42; yaw += (ty-yaw)*.12; grp.rotation.y = yaw*e; sway.rotation.z = Math.sin(tt*.011)*.006*e; grp.position.y = .37; cam.aspect = w/h; cam.position.z = 2.45*(cam.aspect < 1.78 ? 1.78/cam.aspect : 1); cam.lookAt(0,0,0); cam.updateProjectionMatrix(); R.render(sc,cam);
    },
    dispose:function(){ sc.traverse(function(m){ if (m.geometry) m.geometry.dispose(); }); [mat,rib.material].forEach(function(m){ if (m.bumpMap) m.bumpMap.dispose(); m.dispose(); }); rt.dispose(); pm.dispose(); R.dispose(); R.forceContextLoss(); }
  };
};
})();

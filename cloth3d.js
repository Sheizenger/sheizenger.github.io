/* A real-time garment: flat pattern pieces with rest lengths taken from the pattern, sewn at shared vertices,
   simulated with small-step XPBD and draped with friction over a body given as a distance field.
   The body you see and the body the cloth collides with come from the same function. Units are metres. Needs three.min.js. */
(function(){
"use strict";
function clamp(v,a,b){ return v < a ? a : (v > b ? b : v); }
function sm(a,b,t){ t = clamp((t-a)/(b-a),0,1); return t*t*(3-2*t); }

/* ---------- body ---------- */
var AX = .168, AYY = -.112, AZ = -.008, AL = .29, DX = .755, DY = -.656;                       /* arm: shoulder point, length, direction */
var BODY = {S:[.93,.95,.9], M:[1,1,1], L:[1.075,1.13,1.12]};           /* chest, waist, limb girth */
function bodySDF(k){
  function smin(a,b,r){ var h = Math.max(r-Math.abs(a-b),0)/r; return Math.min(a,b)-h*h*r*.25; }
  function ell(x,y,z,rx,ry,rz){ var a = x/rx, b = y/ry, c = z/rz, k0 = Math.sqrt(a*a+b*b+c*c), d = x/(rx*rx), e = y/(ry*ry), f = z/(rz*rz), k1 = Math.sqrt(d*d+e*e+f*f); return k1 < 1e-6 ? -Math.min(rx,ry,rz) : k0*(k0-1)/k1; }
  function cap(x,y,z,ax,ay,az,bx,by,bz,r,r2){ var px = x-ax, py = y-ay, pz = z-az, dx = bx-ax, dy = by-ay, dz = bz-az, t = clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz),0,1); px -= dx*t; py -= dy*t; pz -= dz*t; return Math.sqrt(px*px+py*py+pz*pz)-(r+(r2-r)*t); }
  var c = k[0], w = k[1], l = k[2];
  return function(x,y,z){
    var X = Math.abs(x), d = ell(x,y+.205,z-.004,.166*c,.2,.116*c);
    d = smin(d, ell(X-.062,y+.185,z-.052,.082*c,.075,.062*c), .05);                                       /* chest */
    d = smin(d, ell(x,y+.42,z-.002,.146*w,.21,.103*w), .07); d = smin(d, ell(x,y+.655,z+.004,.168*w,.17,.116*w), .08);
    d = smin(d, cap(X,y,z,0,-.085,-.012,.15*c,-.1,-.008,.052,.05), .05);                                   /* shoulders */
    d = smin(d, cap(x,y,z,0,-.05,-.018,0,.075,.002,.054,.05), .05);                                       /* neck */
    return smin(d, cap(X,y,z,AX*c,AYY,AZ,AX*c+DX*AL,AYY+DY*AL,AZ,.05*l,.041*l), .035);                /* arm */
  };
}
/* sampled once per body so that the solver only interpolates */
var GN = [101,97,53], GO = [-.5,-.98,-.26], GH = .01, GX = GN[0], GXY = GN[0]*GN[1];
function grid(f){ var g = new Float32Array(GXY*GN[2]), i = 0; for (var z=0;z<GN[2];z++) for (var y=0;y<GN[1];y++) for (var x=0;x<GN[0];x++) g[i++] = f(GO[0]+x*GH,GO[1]+y*GH*1.25,GO[2]+z*GH); return g; }
var GY = GH*1.25;

/* ---------- pattern ---------- */
var NK = .088, SH = .213, ARM = -.245, HEM = -.7;
function pw(P,y){ for (var i=1;i<P.length;i++) if (y >= P[i][0]){ var t = clamp((y-P[i][0])/(P[i-1][0]-P[i][0]),0,1); t = t*t*(3-2*t); return P[i][1]+(P[i-1][1]-P[i][1])*t; } return P[P.length-1][1]; }
function W(y){ return pw([[.05,SH],[-.045,SH],[-.13,.196],[ARM,.262],[-.45,.256],[HEM,.264]],y); }
function top(x,front){ var a = Math.abs(x); return a < NK ? -(front ? .084 : .024)*(1-(a/NK)*(a/NK)) : -.048*(a-NK)/(SH-NK); }
var NS = 11, NN = 20, NU = NS*2+NN, JA = 15, NV = 50, SL = 15, RB = 2;
/* neckline points sit at equal distances along their own curve, front and back */
var NX = [true,false].map(function(fr){ var m = 600, a = [0], x = [-NK], i, k = 0, r = []; for (i=1;i<=m;i++){ x.push(-NK*Math.cos(Math.PI*i/m)); a.push(a[i-1]+Math.hypot(x[i]-x[i-1],top(x[i],fr)-top(x[i-1],fr))); } for (i=0;i<=NN;i++){ while (k < m && a[k] < a[m]*i/NN) k++; r.push(x[k]); } r[0] = -NK; r[NN] = NK; return r; });
function colX(i,front){ return i < NS ? -SH+(SH-NK)*i/NS : (i <= NS+NN ? NX[front ? 0 : 1][i-NS] : NK+(SH-NK)*(i-NS-NN)/NS); }

/* columns follow the neckline at the top and even out below, so no strip of the mesh is squeezed */
function colAt(i,j,front){ var x = colX(i,front); return x+(-SH+2*SH*i/NU-x)*sm(0,9,j); }
/* builds particles, triangles and pattern coordinates. Each triangle corner knows its place on the paper pattern. */
function buildShirt(){
  var P = [], tri = [], uv = [], pc = [], rowF = [], f, i, j;
  function add(x,y,z){ P.push(x,y,z); return P.length/3-1; }
  function place(x,y,front){ var a = Math.abs(x), s = Math.max(0,(a < NK ? 0 : -.048*(Math.min(a,SH)-NK)/(SH-NK))-y), w = W(y), th = x/w*Math.PI/2, k = 1-Math.exp(-s/.085), nq = Math.max(0,1-(x/NK)*(x/NK)), nd = front ? .075*Math.pow(nq,.7) : .05*nq, A = .2, B = nd+((front ? .15 : .135)-nd)*(1-Math.exp(-s/.05)); return [(x*(1-k)+A*Math.sin(th)*k)*1.02, y+.012, (front ? 1 : -1)*B*Math.pow(Math.max(0,Math.cos(th)),.72)]; }
  function py(i,j,front){ var x = colAt(i,j,front), t = top(colX(i,front),front), hem = HEM-.008*(1-Math.pow(x/SH,2)); return j <= JA ? t+(ARM-t)*j/JA : ARM+(hem-ARM)*(j-JA)/(NV-JA); }
  var id = [[],[]];
  for (f=0;f<2;f++) for (j=0;j<=NV;j++){ id[f].push([]); for (i=0;i<=NU;i++){
    var fr = f === 0, side = i === 0 || i === NU, x = colAt(i,j,fr), seam = f === 1 && ((side && (j >= JA || j === 0)) || (j === 0 && Math.abs(x) >= NK-1e-6));
    if (seam) id[f][j].push(id[0][j][i]); else { var y = py(i,j,fr), q = place(x/SH*W(y),y,fr); id[f][j].push(add(q[0],q[1],(j === 0 && Math.abs(x) >= NK-1e-6) || (side && j >= JA) ? 0 : (side ? 0 : q[2])+(j < JA ? (fr ? 1 : -1)*.066*Math.sin(Math.PI*j/JA)*Math.pow(Math.abs(x)/SH,6) : 0))); } } }
  function T(a,b,c,ua,ub,uc,p){ tri.push(a,b,c); uv.push(ua[0],ua[1],ub[0],ub[1],uc[0],uc[1]); pc.push(p); }
  function quad(a,b,c,d,ua,ub,uc,ud,p,flip,alt){ if (alt){ if (flip){ T(a,b,c,ua,ub,uc,p); T(b,d,c,ub,ud,uc,p); } else { T(a,c,b,ua,uc,ub,p); T(b,c,d,ub,uc,ud,p); } } else if (flip){ T(a,b,d,ua,ub,ud,p); T(a,d,c,ua,ud,uc,p); } else { T(a,d,b,ua,ud,ub,p); T(a,c,d,ua,uc,ud,p); } }
  function U(i,j,fr){ var y = py(i,j,fr); return [colAt(i,j,fr)/SH*W(y),y]; }
  for (f=0;f<2;f++) for (j=0;j<NV;j++) for (i=0;i<NU;i++) quad(id[f][j][i],id[f][j][i+1],id[f][j+1][i],id[f][j+1][i+1],U(i,j,!f),U(i+1,j,!f),U(i,j+1,!f),U(i+1,j+1,!f),f,f === 1,(i+j)&1);
  /* sleeves: the cap is sewn vertex to vertex into the armhole */
  [1,-1].forEach(function(s,si){
    var e = s > 0 ? NU : 0, ring = [], arc = [0]; for (j=JA;j>=0;j--) ring.push(id[0][j][e]); for (j=1;j<JA;j++) ring.push(id[1][j][e]);
    var n = ring.length, len = 0, rowsI = [ring]; for (i=0;i<n;i++){ var a = i <= JA ? U(e,JA-i,true) : U(e,i-JA,false), b = i+1 <= JA ? U(e,JA-i-1,true) : U(e,i+1-JA,false); len += Math.hypot(a[0]-b[0],a[1]-b[1]); arc.push(len); }
    function su(i,j){ var t = arc[i]/len, x = (t-.5)*2, b = j/SL, hw = len/2*(1-.2*b), capH = .105*Math.pow(Math.max(0,Math.cos(x*Math.PI/2)),1.3); return [x*hw,(capH-.02)*(1-b)-.205*b+.02*b*(1-x*x)*0]; }
    /* laid out straight from the armhole to a cuff around the forearm, outside the body from the first frame */
    for (j=1;j<=SL;j++){ var r = []; for (i=0;i<n;i++){ var ph = arc[i]/len*Math.PI*2, c = -Math.cos(ph), zz = Math.sin(ph), b2 = j/SL, k = ring[i]*3, cx = AX+DX*.24, cy = AYY+DY*.24, Rr = .074, bu = .014*Math.sin(Math.PI*b2), qx = cx-DY*Rr*c, qy = cy+DX*Rr*c, qz = AZ+Rr*zz; r.push(add(s*(Math.abs(P[k])*(1-b2)+qx*b2-DY*bu*c), P[k+1]*(1-b2)+qy*b2+DX*bu*c, P[k+2]*(1-b2)+qz*b2+bu*zz)); } rowsI.push(r); }
    for (j=0;j<SL;j++) for (i=0;i<n;i++){ var i2 = (i+1)%n; quad(rowsI[j][i],rowsI[j][i2],rowsI[j+1][i],rowsI[j+1][i2],su(i,j),su(i+1,j),su(i,j+1),su(i+1,j+1),2+si,s < 0,(i+j)&1); }
  });
  /* neck rib: cut shorter than the neckline, so it pulls the edge in */
  var nr = []; for (i=NS;i<=NS+NN;i++) nr.push(id[0][0][i]); for (i=NS+NN-1;i>NS;i--) nr.push(id[1][0][i]); var m = nr.length, al = [0], L = 0;
  for (i=0;i<m;i++){ var g0 = i < NN ? [U(NS+i,0,true),U(NS+i+1,0,true)] : [U(NS+NN-(i-NN),0,false),U(NS+NN-(i-NN)-1,0,false)]; L += Math.hypot(g0[0][0]-g0[1][0],g0[0][1]-g0[1][1]); al.push(L); }
  var rr = [nr]; for (j=1;j<=RB;j++){ var rw = []; for (i=0;i<m;i++){ var k2 = nr[i]*3; rw.push(add(P[k2]*(1-.045*j),P[k2+1]+.0095*j,P[k2+2]*(1-.045*j))); } rr.push(rw); }
  function ru(i,j){ return [al[i]*(.93-.035*j),.0095*j]; }
  for (j=0;j<RB;j++) for (i=0;i<m;i++){ var n2 = (i+1)%m; quad(rr[j+1][i],rr[j+1][n2],rr[j][i],rr[j][n2],ru(i,j+1),ru(i+1,j+1),ru(i,j),ru(i+1,j),4,false,(i+j)&1); }
  return {P:new Float32Array(P), tri:tri, uv:uv, pc:pc};
}

/* ---------- solver ---------- */
var MAT = {
  cotton:{shear:2.2e-3, bend:9e-3, drag:1.1, mu:.42, mass:1, g:9.8, col:"#efe9dd", rough:.92, sheen:.5, env:.35, clear:0, nm:.55},
  silk:{shear:4e-3, bend:1.6e-1, drag:1.9, mu:.16, mass:.55, g:9.8, col:"#a2606f", rough:.44, sheen:.7, env:.75, clear:0, nm:.1, ani:.85},
  denim:{shear:2.5e-4, bend:6e-4, drag:.8, mu:.55, mass:1.9, g:9.8, col:"#4c4650", rough:.95, sheen:.1, env:.25, clear:0, nm:1}
};
function Cloth(){
  var B = buildShirt(), cap = 9000, n = B.P.length/3, S = this; this.n = n;
  this.p = new Float32Array(cap*3); this.p.set(B.P); this.q = new Float32Array(cap*3); this.q.set(B.P); this.tri = B.tri; this.uv = B.uv; this.pc = B.pc; this.cap = cap; this.start = B; this.cutE = {}; this.strain = new Float32Array(cap); this.rev = 0;
  this.link();
}
/* constraints come straight from the triangles: every edge, plus the pair across every shared edge */
Cloth.prototype.link = function(){
  var tri = this.tri, uv = this.uv, nt = tri.length/3, E = new Map(), a, b, t, k; var ea = [], eb = [], er = [], ba = [], bb = [], br = [], bs = [], bd = [];
  function d2(i,j){ return Math.hypot(uv[i*2]-uv[j*2],uv[i*2+1]-uv[j*2+1]); }
  for (t=0;t<nt;t++) for (k=0;k<3;k++){ var i = t*3+k, j = t*3+(k+1)%3, o = t*3+(k+2)%3; a = tri[i]; b = tri[j]; var key = a < b ? a*16384+b : b*16384+a, r = d2(i,j), e = E.get(key);
    if (!e){ E.set(key,{a:a,b:b,r:r,o:o,h:Math.abs((uv[j*2]-uv[i*2])*(uv[o*2+1]-uv[i*2+1])-(uv[j*2+1]-uv[i*2+1])*(uv[o*2]-uv[i*2]))/r,pc:this.pc[t],n:1,ci:i,cj:j}); }
    else { e.n = 2; e.r = (e.r+r)/2; var h = Math.abs((uv[j*2]-uv[i*2])*(uv[o*2+1]-uv[i*2+1])-(uv[j*2+1]-uv[i*2+1])*(uv[o*2]-uv[i*2]))/r, same = e.pc === this.pc[t] && d2(e.ci,j) < 1e-4 && d2(e.cj,i) < 1e-4, /* the two halves of a seam are not neighbours on paper */ ds = same ? d2(e.o,o) : 0; ba.push(tri[e.o]); bb.push(tri[o]); br.push(same && ds > 1e-5 ? ds : e.h+h); bs.push(0); e.k = ba.length-1; } }
  E.forEach(function(e){ ea.push(e.a); eb.push(e.b); er.push(e.r); if (e.n === 1) bd.push(e.a,e.b); });
  /* a pair across a diagonal is the other diagonal: that is shear. Across a thread it is bending. */
  E.forEach(function(e){ if (e.k == null) return; var dx = Math.abs(uv[e.ci*2]-uv[e.cj*2]), dy = Math.abs(uv[e.ci*2+1]-uv[e.cj*2+1]); bs[e.k] = Math.min(dx,dy) > .3*Math.max(dx,dy) ? 1 : 0; });
  this.ea = Int32Array.from(ea); this.eb = Int32Array.from(eb); this.er = Float32Array.from(er); this.ba = Int32Array.from(ba); this.bb = Int32Array.from(bb); this.br = Float32Array.from(br); this.bs = Uint8Array.from(bs); this.edge = bd; this.edges = E; this.bord = null; this.rev++;
};
Cloth.prototype.step = function(o){
  var N = o.sub, h = 1/60/N, p = this.p, q = this.q, n = this.n, M = o.mat, ea = this.ea, eb = this.eb, er = this.er, ba = this.ba, bb = this.bb, br = this.br, bs = this.bs, ih2 = 1/(h*h), aS = M.shear*1e-4*ih2, aB = M.bend*1e-2*ih2, damp = Math.exp(-M.drag*h), g = M.g*h*h, G0 = o.g0, G1 = o.g1, mx = o.mix, s, i, k, a, b, dx, dy, dz, l, c, th = .005, vmax = .011, inv = 1/GH, invY = 1/GY;
  var gr = o.grab, wx = o.wind;
  /* while it is being put on, the cloth slides so that the tension evens out; then friction holds it */
  this.age = (this.age||0)+1; var mu = M.mu*sm(10,45,this.age);
  if (wx > 0) this.wind(o);
  for (s=0;s<N;s++){
    for (i=0,k=0;i<n;i++,k+=3){ dx = (p[k]-q[k])*damp; dy = (p[k+1]-q[k+1])*damp-g; dz = (p[k+2]-q[k+2])*damp; if (wx > 0){ dx += this.wf[k]*h*h; dy += this.wf[k+1]*h*h; dz += this.wf[k+2]*h*h; } l = dx*dx+dy*dy+dz*dz; if (l > vmax*vmax){ l = vmax/Math.sqrt(l); dx *= l; dy *= l; dz *= l; } q[k] = p[k]; q[k+1] = p[k+1]; q[k+2] = p[k+2]; p[k] += dx; p[k+1] += dy; p[k+2] += dz; }
    if (gr) for (i=0;i<gr.id.length;i++){ k = gr.id[i]*3; c = gr.w[i]; p[k] += (gr.x+gr.o[i*3]-p[k])*c; p[k+1] += (gr.y+gr.o[i*3+1]-p[k+1])*c; p[k+2] += (gr.z+gr.o[i*3+2]-p[k+2])*c; q[k] = p[k]+(q[k]-p[k])*.2; q[k+1] = p[k+1]+(q[k+1]-p[k+1])*.2; q[k+2] = p[k+2]+(q[k+2]-p[k+2])*.2; }
    for (i=0;i<ba.length;i++){ a = ba[i]*3; b = bb[i]*3; dx = p[b]-p[a]; dy = p[b+1]-p[a+1]; dz = p[b+2]-p[a+2]; l = Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9; c = (l-br[i])/(l*(2+(bs[i] ? aS : aB))); dx *= c; dy *= c; dz *= c; p[a] += dx; p[a+1] += dy; p[a+2] += dz; p[b] -= dx; p[b+1] -= dy; p[b+2] -= dz; }
    for (i=0;i<ea.length;i++){ a = ea[i]*3; b = eb[i]*3; dx = p[b]-p[a]; dy = p[b+1]-p[a+1]; dz = p[b+2]-p[a+2]; l = Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9; c = (l-er[i])/(l*2); if (c < 0) c *= .55; dx *= c; dy *= c; dz *= c; p[a] += dx; p[a+1] += dy; p[a+2] += dz; p[b] -= dx; p[b+1] -= dy; p[b+2] -= dz; }
    for (i=0,k=0;i<n;i++,k+=3){
      var fx = (p[k]-GO[0])*inv, fy = (p[k+1]-GO[1])*invY, fz = (p[k+2]-GO[2])*inv, ix = fx|0, iy = fy|0, iz = fz|0; if (fx < 0 || fy < 0 || fz < 0 || ix >= GN[0]-1 || iy >= GN[1]-1 || iz >= GN[2]-1) continue;
      var I = ix+iy*GX+iz*GXY; if (G1[I] > .05 && G0[I] > .05) continue; fx -= ix; fy -= iy; fz -= iz;
      var v0 = G0[I]+(G1[I]-G0[I])*mx, v1 = G0[I+1]+(G1[I+1]-G0[I+1])*mx, v2 = G0[I+GX]+(G1[I+GX]-G0[I+GX])*mx, v3 = G0[I+GX+1]+(G1[I+GX+1]-G0[I+GX+1])*mx, J = I+GXY, v4 = G0[J]+(G1[J]-G0[J])*mx, v5 = G0[J+1]+(G1[J+1]-G0[J+1])*mx, v6 = G0[J+GX]+(G1[J+GX]-G0[J+GX])*mx, v7 = G0[J+GX+1]+(G1[J+GX+1]-G0[J+GX+1])*mx;
      var x0 = v0+(v1-v0)*fx, x1 = v2+(v3-v2)*fx, x2 = v4+(v5-v4)*fx, x3 = v6+(v7-v6)*fx, y0 = x0+(x1-x0)*fy, y1 = x2+(x3-x2)*fy, d = y0+(y1-y0)*fz-th;
      if (d >= 0) continue; var nx = ((v1-v0)*(1-fy)+(v3-v2)*fy)*(1-fz)+((v5-v4)*(1-fy)+(v7-v6)*fy)*fz, ny = ((x1-x0)*(1-fz)+(x3-x2)*fz)*.8, nz = y1-y0; l = 1/(Math.sqrt(nx*nx+ny*ny+nz*nz)+1e-9); nx *= l; ny *= l; nz *= l; if (d < -.03) d = -.03;
      p[k] -= nx*d; p[k+1] -= ny*d; p[k+2] -= nz*d; var tx = p[k]-q[k], ty = p[k+1]-q[k+1], tz = p[k+2]-q[k+2], nn = tx*nx+ty*ny+tz*nz; tx -= nx*nn; ty -= ny*nn; tz -= nz*nn; l = Math.sqrt(tx*tx+ty*ty+tz*tz)+1e-9; c = Math.min(1,mu*(-d+g*1.4)/l); p[k] -= tx*c; p[k+1] -= ty*c; p[k+2] -= tz*c;
    }
    if ((s&3) === 1) this.self();
  }
  var st = this.strain, cn = this.cn || (this.cn = new Uint8Array(this.cap)); for (i=0;i<n;i++){ st[i] *= .8; }
  for (i=0;i<ea.length;i++){ a = ea[i]; b = eb[i]; dx = p[b*3]-p[a*3]; dy = p[b*3+1]-p[a*3+1]; dz = p[b*3+2]-p[a*3+2]; l = Math.max(0,Math.sqrt(dx*dx+dy*dy+dz*dz)/er[i]-1); st[a] += l*.034; st[b] += l*.034; }
};
/* cloth does not pass through cloth: a hashed grid of points, pushed apart below the fabric thickness */
var HS = 16384;
Cloth.prototype.self = function(){
  var p = this.p, q = this.q, n = this.n, cs = .0115, th = .0072, H = this.H || (this.H = new Int32Array(HS)), X = this.X || (this.X = new Int32Array(this.cap)), i, k, R = this.R0 || (this.R0 = this.rest()); H.fill(-1);
  function hs(x,y,z){ return ((x*73856093)^(y*19349663)^(z*83492791))&(HS-1); }
  for (i=0,k=0;i<n;i++,k+=3){ var x = Math.floor(p[k]/cs), y = Math.floor(p[k+1]/cs), z = Math.floor(p[k+2]/cs);
    for (var a=-1;a<=1;a++) for (var b=-1;b<=1;b++) for (var c=-1;c<=1;c++){ var j = H[hs(x+a,y+b,z+c)]; while (j >= 0){ var m = j*3, dx = p[k]-p[m], dy = p[k+1]-p[m+1], dz = p[k+2]-p[m+2], d = dx*dx+dy*dy+dz*dz; if (d < th*th && d > 1e-12){ var r0 = (R[k]-R[m])*(R[k]-R[m])+(R[k+1]-R[m+1])*(R[k+1]-R[m+1])+(R[k+2]-R[m+2])*(R[k+2]-R[m+2]); if (r0 > .0005){ d = Math.sqrt(d); var f = (th-d)/d*.5; dx *= f; dy *= f; dz *= f; p[k] += dx; p[k+1] += dy; p[k+2] += dz; p[m] -= dx; p[m+1] -= dy; p[m+2] -= dz; } } j = X[j]; } }
    var h = hs(x,y,z); X[i] = H[h]; H[h] = i; }
};
Cloth.prototype.rest = function(){ return Float32Array.from(this.start.P).length === this.cap*3 ? this.start.P : (function(s,c){ var r = new Float32Array(c*3); r.set(s); return r; })(this.start.P,this.cap); };
Cloth.prototype.wind = function(o){
  var f = this.wf || (this.wf = new Float32Array(this.cap*3)), p = this.p, tri = this.tri, t = o.time, w = o.wind, i; f.fill(0);
  var gu = .55+.45*Math.sin(t*1.7)*Math.sin(t*.61+1), wx = w*gu*(.85+.25*Math.sin(t*2.3)), wz = w*gu*.8*Math.sin(t*.9+.6), wy = w*.22*Math.sin(t*2.9);
  for (i=0;i<tri.length;i+=3){ var a = tri[i]*3, b = tri[i+1]*3, c = tri[i+2]*3, ux = p[b]-p[a], uy = p[b+1]-p[a+1], uz = p[b+2]-p[a+2], vx = p[c]-p[a], vy = p[c+1]-p[a+1], vz = p[c+2]-p[a+2], nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx, L = Math.sqrt(nx*nx+ny*ny+nz*nz)+1e-12, tu = .7+.6*Math.sin(p[a]*13+t*5)*Math.sin(p[a+1]*11-t*4+p[a+2]*9), d = (nx*wx+ny*wy+nz*wz)/L*tu/o.mat.mass*2.1; nx = nx/L*d; ny = ny/L*d; nz = nz/L*d; for (var k=0;k<3;k++){ var m = tri[i+k]*3; f[m] += nx; f[m+1] += ny; f[m+2] += nz; } }
};
/* scissors: open the mesh along the marked edges by giving each side its own copy of the vertex */
Cloth.prototype.open = function(verts){
  var tri = this.tri, S = this, by = {}, i, t; verts.forEach(function(v){ by[v] = []; }); for (i=0;i<tri.length;i++) if (by[tri[i]]) by[tri[i]].push(i);
  verts.forEach(function(v){
    var L = by[v], left = L.slice(), groups = []; if (L.length < 2) return;
    function shares(a,b){ var ta = (a/3|0)*3, tb = (b/3|0)*3, r = false; for (var x=0;x<3;x++) for (var y=0;y<3;y++){ var u = tri[ta+x]; if (u !== v && u === tri[tb+y] && !S.cutE[Math.min(u,v)+"_"+Math.max(u,v)]) r = true; } return r; }
    while (left.length){ var gp = [left.pop()], ch = true; while (ch){ ch = false; for (var a=left.length-1;a>=0;a--) for (var b=0;b<gp.length;b++) if (shares(left[a],gp[b])){ gp.push(left[a]); left.splice(a,1); ch = true; break; } } groups.push(gp); }
    for (var g=1;g<groups.length && S.n < S.cap-1;g++){ var nv = S.n++; for (var k=0;k<3;k++){ S.p[nv*3+k] = S.p[v*3+k]; S.q[nv*3+k] = S.q[v*3+k]; } if (S.R0) for (k=0;k<3;k++) S.R0[nv*3+k] = S.R0[v*3+k]; S.strain[nv] = S.strain[v]; groups[g].forEach(function(c){ tri[c] = nv; }); for (var key in S.cutE){ var ab = key.split("_"); if (+ab[0] === v || +ab[1] === v){ var o = +ab[0] === v ? +ab[1] : +ab[0]; S.cutE[Math.min(nv,o)+"_"+Math.max(nv,o)] = 1; } } }
  }); this.link();
};
/* a new vertex on the edge u-w, at share t from u. Both triangles beside the edge are divided, on the pattern as well. */
Cloth.prototype.split = function(u,w,t){
  if (this.n >= this.cap-1) return -1; var m = this.n++, tri = this.tri, uv = this.uv, S = this, k, i, L = tri.length; [this.p,this.q,this.R0||(this.R0 = this.rest())].forEach(function(A){ for (var c=0;c<3;c++) A[m*3+c] = A[u*3+c]+(A[w*3+c]-A[u*3+c])*t; }); this.strain[m] = this.strain[u];
  for (i=0;i<L;i+=3){ var a = -1, b = -1; for (k=0;k<3;k++){ if (tri[i+k] === u) a = k; if (tri[i+k] === w) b = k; } if (a < 0 || b < 0) continue; var mu = uv[(i+a)*2]+(uv[(i+b)*2]-uv[(i+a)*2])*t, mv = uv[(i+a)*2+1]+(uv[(i+b)*2+1]-uv[(i+a)*2+1])*t;
    for (k=0;k<3;k++){ tri.push(k === a ? m : tri[i+k]); uv.push(k === a ? mu : uv[(i+k)*2], k === a ? mv : uv[(i+k)*2+1]); } S.pc.push(S.pc[i/3]); tri[i+b] = m; uv[(i+b)*2] = mu; uv[(i+b)*2+1] = mv; }
  return m;
};
/* blades move from vertex `tip` towards point g, inside the plane through both points and the eye. Returns the new tip, or -1 once the cut has reached an edge of the cloth. */
Cloth.prototype.cut = function(tip,g,eye){
  var S = this, tri = this.tri, p = this.p, used = [tip], guard = 0, end = false, T0 = tip*3, dx = g[0]-p[T0], dy = g[1]-p[T0+1], dz = g[2]-p[T0+2], ex = eye[0]-p[T0], ey = eye[1]-p[T0+1], ez = eye[2]-p[T0+2], nx = dy*ez-dz*ey, ny = dz*ex-dx*ez, nz = dx*ey-dy*ex, nl = Math.hypot(nx,ny,nz); if (nl < 1e-9) return tip; nx /= nl; ny /= nl; nz /= nl; var ox = p[T0], oy = p[T0+1], oz = p[T0+2];
  function side(v){ v *= 3; return (p[v]-ox)*nx+(p[v+1]-oy)*ny+(p[v+2]-oz)*nz; }
  while (guard++ < 48){
    var t0 = tip*3, best = null, bs = .25, gx = g[0]-p[t0], gy = g[1]-p[t0+1], gz = g[2]-p[t0+2], gl = Math.hypot(gx,gy,gz); if (gl < .003) break;
    for (var i=0;i<tri.length;i++){ if (tri[i] !== tip) continue; var b = i-i%3, u = tri[b+(i+1)%3], w = tri[b+(i+2)%3]; var du = side(u), dw = side(w); if (du*dw > 0) continue; var f = Math.abs(du-dw) < 1e-9 ? .5 : du/(du-dw), qx = p[u*3]+(p[w*3]-p[u*3])*f-p[t0], qy = p[u*3+1]+(p[w*3+1]-p[u*3+1])*f-p[t0+1], qz = p[u*3+2]+(p[w*3+2]-p[u*3+2])*f-p[t0+2], ql = Math.hypot(qx,qy,qz)+1e-9, al = (qx*gx+qy*gy+qz*gz)/(ql*gl); if (al > bs){ bs = al; best = [u,w,f,ql]; } }
    if (!best || best[3] > gl) break; var B = this.border(), next, ub = B[best[0]], wb = B[best[1]], f2 = best[2];
    /* too close to a corner: take the corner and slide it onto the line, unless it lies on a border or seam */
    if (f2 < .2 || f2 > .8){ next = f2 < .2 ? best[0] : best[1]; if (!(f2 < .2 ? ub : wb) && !this.seam(next)) this.slide(next,f2 < .2 ? best[1] : best[0],f2 < .2 ? f2 : 1-f2); } else next = this.split(best[0],best[1],f2);
    if (next < 0 || used.indexOf(next) >= 0) break; this.cutE[Math.min(tip,next)+"_"+Math.max(tip,next)] = 1; used.push(next); this.bord = null; tip = next; if (this.border()[tip]){ end = true; break; }
  }
  if (used.length > 1) this.open(used); return end ? -1 : tip;
};
Cloth.prototype.border = function(){ if (this.bord) return this.bord; var c = new Map(), t = this.tri, B = new Uint8Array(this.cap), i, k; for (i=0;i<t.length;i+=3) for (k=0;k<3;k++){ var a = t[i+k], b = t[i+(k+1)%3], e = a < b ? a*16384+b : b*16384+a; c.set(e,(c.get(e)||0)+1); } c.forEach(function(n,e){ if (n === 1){ B[e%16384] = 1; B[Math.floor(e/16384)] = 1; } }); return (this.bord = B); };
Cloth.prototype.seam = function(v){ var t = this.tri, U = this.uv, f = -1; for (var i=0;i<t.length;i++) if (t[i] === v){ if (f < 0) f = i; else if (Math.abs(U[i*2]-U[f*2])+Math.abs(U[i*2+1]-U[f*2+1]) > 1e-4 || this.pc[i/3|0] !== this.pc[f/3|0]) return true; } return false; };
Cloth.prototype.slide = function(v,to,f){ var t = this.tri, U = this.uv, i, k, u = null; for (i=0;i<t.length && !u;i++) if (t[i] === v){ var b = i-i%3; for (k=0;k<3;k++) if (t[b+k] === to) u = [U[i*2]+(U[(b+k)*2]-U[i*2])*f,U[i*2+1]+(U[(b+k)*2+1]-U[i*2+1])*f]; } if (!u) return; for (i=0;i<t.length;i++) if (t[i] === v){ U[i*2] = u[0]; U[i*2+1] = u[1]; } var S = this; [this.p,this.q].forEach(function(A){ for (var c=0;c<3;c++) A[v*3+c] += (A[to*3+c]-A[v*3+c])*f; }); };
window.ClothSolver = {Cloth:Cloth, MAT:MAT, BODY:BODY, bodySDF:bodySDF, grid:grid};
if (!window.THREE) return;
var T = window.THREE;

/* ---------- textures ---------- */
function tex(w,h,draw,srgb){ var c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"),w,h); var t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
/* normal map from a height function with period 1 */
function normals(n, f, amp, rep){ var t = tex(n,n,function(g){ var im = g.createImageData(n,n), H = new Float32Array(n*n), x, y; for (y=0;y<n;y++) for (x=0;x<n;x++) H[y*n+x] = f(x/n,y/n); for (y=0;y<n;y++) for (x=0;x<n;x++){ var dx = (H[y*n+(x+1)%n]-H[y*n+(x+n-1)%n])*amp, dy = (H[((y+1)%n)*n+x]-H[((y+n-1)%n)*n+x])*amp, l = 1/Math.sqrt(dx*dx+dy*dy+1), i = (y*n+x)*4; im.data[i] = (-dx*l*.5+.5)*255; im.data[i+1] = (dy*l*.5+.5)*255; im.data[i+2] = (l*.5+.5)*255; im.data[i+3] = 255; } g.putImageData(im,0,0); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep,rep); return t; }
var S2 = Math.PI*2, WV = {
  cotton:function(){ return normals(128,function(u,v){ var a = 0, i; for (i=0;i<4;i++) for (var j=-1;j<5;j++){ var x = (u*4-i)-.5, y = v*4-j; if (Math.abs(x) > .5) continue; var s = Math.abs(x); a = Math.max(a,Math.exp(-Math.pow((s-.24-.12*Math.sin((y)*Math.PI))/.1,2))*(y > -.2 && y < 1.2 ? 1 : 0)); } return a; },2.2,150); },
  silk:function(){ return normals(64,function(u,v){ return .5+.5*Math.sin(v*S2*8)*.6+.2*Math.sin(u*S2*3+v*S2); },.9,110); },
  denim:function(){ return normals(128,function(u,v){ var d = ((u+v)*8)%1, th = Math.pow(Math.sin(d*Math.PI),.6), w = .25*Math.sin((u-v)*S2*16); return th+w*th; },2.4,62); }
};
var PCS = [[-.29,-.74,.58,.8],[-.29,-.74,.58,.8],[-.29,-.24,.58,.4],[-.29,-.24,.58,.4],[0,-.01,.62,.06]];
function atlasUV(pc,u,v,out){ var b = PCS[pc], a = (u-b[0])/b[2], c = (v-b[1])/b[3]; if (pc < 2){ out[0] = .5*pc+a*.5; out[1] = 1-.6+c*.6; } else if (pc < 4){ out[0] = .5*(pc-2)+a*.5; out[1] = .08+c*.3; } else { out[0] = a; out[1] = c*.06; } return out; }

window.Garment3D = function(canvas, o){
  var R = new T.WebGLRenderer({canvas:canvas, antialias:true, alpha:true, powerPreference:"high-performance"}); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  var sc = new T.Scene(), cam = new T.PerspectiveCamera(24,1.25,.1,20), C = new Cloth(), fab = o.fabric || "cotton", mode = "render", hex = null, wind = 0, time = 0, yaw = -.35, ty = yaw, pit = .06, tp = .06, sub = 8, slow = 0;
  /* studio */
  var key = new T.DirectionalLight(0xfff3e2,2.7), rim = new T.DirectionalLight(0xffdcb8,1.6), fil = new T.DirectionalLight(0xf6e4d4,.45), hemi = new T.HemisphereLight(0xfffaf2,0x7a6454,.32); key.position.set(-1.9,1.5,1.7); rim.position.set(1.8,1.1,-1.6); fil.position.set(1.9,-.1,1.6); sc.add(key,rim,fil,hemi); key.target.position.set(0,-.35,0); sc.add(key.target);
  key.castShadow = true; key.shadow.mapSize.set(2048,2048); var kc = key.shadow.camera; kc.left = -.75; kc.right = .75; kc.top = .75; kc.bottom = -.95; kc.near = .5; kc.far = 6; key.shadow.bias = -.0006; key.shadow.normalBias = .008; key.shadow.radius = 5;
  var es = new T.Scene(), pan = function(c,i,x,y,z,w,h){ var m = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i), side:T.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); es.add(m); }; es.background = new T.Color("#8d7f74"); pan("#fff4e4",9,-4,3,3,2.4,4); pan("#ffe6cc",5,5,1,1,1.4,5); pan("#ffffff",4,0,5,0,5,2); var pm = new T.PMREMGenerator(R), rt = pm.fromScene(es,.03); sc.environment = rt.texture;

  /* ---- mannequin: rays from its axes to the zero of the distance field ---- */
  var grids = {}, verts = {}, body = "M", from = "M", mix = 1, NT = 72, NY = 92, AT = 36, AY = 26, nb = (NT+1)*(NY+1)+2*(AT+1)*(AY+1), bg = new T.BufferGeometry(), bi = [], buv = new Float32Array(nb*2);
  function bodyVerts(k){
    var f = bodySDF(BODY[k]), out = new Float32Array(nb*6), n = 0, G = [0,0,0];
    function put(x,y,z){ var e = .002; G[0] = f(x+e,y,z)-f(x-e,y,z); G[1] = f(x,y+e,z)-f(x,y-e,z); G[2] = f(x,y,z+e)-f(x,y,z-e); var l = 1/(Math.hypot(G[0],G[1],G[2])+1e-9); out[n*3] = x; out[n*3+1] = y; out[n*3+2] = z; out[(nb+n)*3] = G[0]*l; out[(nb+n)*3+1] = G[1]*l; out[(nb+n)*3+2] = G[2]*l; n++; }
    function ray(ox,oy,oz,dx,dy,dz,mx){ var a = 0, b = mx, i; for (i=0;i<22;i++){ var m = (a+b)/2; if (f(ox+dx*m,oy+dy*m,oz+dz*m) < 0) a = m; else b = m; } return a; }
    for (var j=0;j<=NY;j++) for (var i=0;i<=NT;i++){ var th = i/NT*S2, y = -.77+(.095+.77)*j/NY, d = [Math.sin(th),Math.cos(th)], mx = y > -.02 ? .12 : (y > -.17 ? .2 : .3), r = ray(0,y,-.004,d[0],0,d[1],mx); r -= .0015; if (j === NY) r = Math.min(r,.045); put(d[0]*r,y,-.004+d[1]*r); }
    var c = BODY[k][0]; [1,-1].forEach(function(s){ for (var j=0;j<=AY;j++) for (var i=0;i<=AT;i++){ var t = j/AY*AL, ax = AX*c+DX*t, ay = AYY+DY*t, az = AZ, th = i/AT*S2, ux = -DY, uy = DX, dx = ux*Math.cos(th), dy = uy*Math.cos(th), dz = Math.sin(th), r = ray(s*ax,ay,az,s*dx,dy,dz,.075)-.0015; put(s*(ax+dx*r),ay+dy*r,az+dz*r); } });
    return out;
  }
  (function(){ var n = 0, b = 0, i, j; for (j=0;j<=NY;j++) for (i=0;i<=NT;i++,n++){ buv[n*2] = i/NT*4; buv[n*2+1] = j/NY*4; if (i < NT && j < NY) bi.push(n,n+1,n+NT+1,n+1,n+NT+2,n+NT+1); } b = n; [0,1].forEach(function(s){ for (j=0;j<=AY;j++) for (i=0;i<=AT;i++,n++){ buv[n*2] = i/AT; buv[n*2+1] = j/AY; if (i < AT && j < AY){ if (s) bi.push(n,n+AT+1,n+1,n+1,n+AT+1,n+AT+2); else bi.push(n,n+1,n+AT+1,n+1,n+AT+2,n+AT+1); } } }); })();
  function need(k){ if (!grids[k]){ grids[k] = grid(bodySDF(BODY[k])); verts[k] = bodyVerts(k); } }
  need("M"); bg.setAttribute("position",new T.BufferAttribute(new Float32Array(nb*3),3)); bg.setAttribute("normal",new T.BufferAttribute(new Float32Array(nb*3),3)); bg.setAttribute("uv",new T.BufferAttribute(buv,2)); bg.setIndex(bi);
  function setBody(t){ var a = verts[from], b = verts[body], P = bg.attributes.position.array, Q = bg.attributes.normal.array, m = nb*3; for (var i=0;i<m;i++){ P[i] = a[i]+(b[i]-a[i])*t; Q[i] = a[m+i]+(b[m+i]-a[m+i])*t; } bg.attributes.position.needsUpdate = bg.attributes.normal.needsUpdate = true; bg.computeBoundingSphere(); }
  var linen = tex(256,256,function(g,n){ g.fillStyle = "#cbb79c"; g.fillRect(0,0,n,n); for (var i=0;i<n;i+=2){ g.fillStyle = "rgba(255,245,225,"+(Math.random()*.16)+")"; g.fillRect(0,i,n,1); g.fillStyle = "rgba(90,60,35,"+(Math.random()*.14)+")"; g.fillRect(i,0,1,n); } },true); linen.wrapS = linen.wrapT = T.RepeatWrapping; linen.repeat.set(5,5);
  var man = new T.Mesh(bg,new T.MeshStandardMaterial({map:linen, roughness:.95, envMapIntensity:.5})); man.castShadow = man.receiveShadow = true; sc.add(man);
  var wood = new T.MeshPhysicalMaterial({color:0x4a3022, roughness:.42, clearcoat:.5, clearcoatRoughness:.3}), brass = new T.MeshStandardMaterial({color:0xa98b5a, roughness:.28, metalness:.9});
  function add(geo,m,x,y,z){ var q = new T.Mesh(geo,m); q.position.set(x,y,z); q.castShadow = q.receiveShadow = true; sc.add(q); return q; }
  add(new T.CylinderGeometry(.047,.05,.02,40),wood,0,.1,-.004); add(new T.SphereGeometry(.017,24,18),brass,0,.127,-.004); add(new T.CylinderGeometry(.12,.128,.022,48),wood,0,-.778,-.004).scale.z = .72; add(new T.CylinderGeometry(.012,.012,.3,20),brass,0,-.92,-.004);
  var caps = [1,-1].map(function(s){ var m = add(new T.CylinderGeometry(.041,.041,.014,32),wood,0,0,0); m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(s*DX,DY,0)); m.userData.s = s; return m; });
  function armCaps(t){ var c = BODY[from][0]+(BODY[body][0]-BODY[from][0])*t, l = BODY[from][2]+(BODY[body][2]-BODY[from][2])*t; caps.forEach(function(m){ m.position.set(m.userData.s*(AX*c+DX*(AL+.005)),AYY+DY*(AL+.005),AZ); m.scale.set(l,1,l); }); }
  setBody(1); armCaps(1);

  /* ---- fabric ---- */
  var cv = document.createElement("canvas"); cv.width = 2048; cv.height = 2048; var atlas = new T.CanvasTexture(cv); atlas.colorSpace = T.SRGBColorSpace; atlas.anisotropy = 8;
  function paint(){
    var g = cv.getContext("2d"), n = 2048, col = hex || MAT[fab].col, c = new T.Color(col), hs = {}, dark = c.getHSL(hs).l < .45; g.fillStyle = col; g.fillRect(0,0,n,n);
    /* slubs and dye variation */
    var k = fab === "denim" ? 60000 : (fab === "cotton" ? 9000 : 1200), a = fab === "denim" ? .1 : .045; for (var i=0;i<k;i++){ g.fillStyle = Math.random() < .5 ? "rgba(255,255,255,"+Math.random()*a+")" : "rgba(0,0,0,"+Math.random()*a+")"; if (Math.random() < .5) g.fillRect(Math.random()*n,Math.random()*n,2+Math.random()*(fab === "denim" ? 7 : 26),1.2); else g.fillRect(Math.random()*n,Math.random()*n,1.2,2+Math.random()*(fab === "denim" ? 9 : 30)); }
    var q = [0,0]; function XY(pc,u,v){ atlasUV(pc,u,v,q); return [q[0]*n,(1-q[1])*n]; }
    var thr = fab === "denim" ? "#c79a57" : (dark ? "rgba(255,255,255,.55)" : "rgba(60,45,45,.42)"), sh = "rgba(20,8,18,";
    function path(pc,pts,w,st,ds){ g.strokeStyle = st; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.setLineDash(ds||[]); g.beginPath(); pts.forEach(function(p,i){ var s = XY(pc,p[0],p[1]); i ? g.lineTo(s[0],s[1]) : g.moveTo(s[0],s[1]); }); g.stroke(); g.setLineDash([]); }
    function stitch(pc,pts){ path(pc,pts,5,sh+".12)"); path(pc,pts,2.6,thr,[8,6]); }
    function line(f,m){ var r = []; for (var i=0;i<=m;i++) r.push(f(i/m)); return r; }
    [0,1].forEach(function(pc){
      [.02,.026].forEach(function(d){ stitch(pc,line(function(t){ var x = -.27+.54*t; return [x,HEM-.008*(1-Math.pow(x/W(HEM),2))+d]; },30)); }); path(pc,line(function(t){ var x = -.27+.54*t; return [x,HEM-.008*(1-Math.pow(x/W(HEM),2))+.03]; },30),7,sh+".07)");
      [1,-1].forEach(function(s){ path(pc,line(function(t){ var y = -.048+(HEM+.048)*t; return [s*W(y),y]; },70),16,sh+".16)"); stitch(pc,line(function(t){ var y = -.05+(ARM+.05)*t; return [s*(W(y)-.007),y]; },24)); path(pc,[[s*NK,0],[s*SH,-.048]],14,sh+".14)"); });
      path(pc,line(function(t){ var x = -NK+2*NK*t; return [x,top(x,!pc)-.001]; },40),14,sh+".2)"); stitch(pc,line(function(t){ var x = -(NK+.006)*Math.cos(Math.PI*t); return [x,top(clamp(x,-NK,NK),!pc)*1.05-.006]; },40));
    });
    [2,3].forEach(function(pc){ [.018,.024].forEach(function(d){ stitch(pc,line(function(t){ return [-.23+.46*t,-.205+d]; },20)); }); path(pc,line(function(t){ var x = -1+2*t; return [x*.232,.105*Math.pow(Math.max(0,Math.cos(x*Math.PI/2)),1.3)-.02]; },40),16,sh+".2)"); });
    /* print on the chest: a small mark, sized like a real one */
    if (o.print !== false){ var a0 = XY(0,-.062,-.165), a1 = XY(0,.062,-.255), w = a1[0]-a0[0], h = a1[1]-a0[1], ink = dark ? "#efe6d8" : "#2a2230"; g.save(); g.translate(a0[0],a0[1]); g.fillStyle = ink; g.font = "700 "+h*.62+"px Unbounded,'Arial Black',Arial,sans-serif"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText("IS",w/2,h*.62); ["#f2bd55","#f2935c","#e78fc6","#62cfa6"].forEach(function(c,i){ g.fillStyle = c; g.fillRect(w*(.14+i*.18),h*.76,w*.18,h*.1); }); g.restore(); }
    atlas.needsUpdate = true;
  }
  var mats = {out:new T.MeshPhysicalMaterial({map:atlas}), inn:new T.MeshStandardMaterial({map:atlas, color:0x9a8f8f, roughness:1, envMapIntensity:.15}), st:new T.MeshStandardMaterial({vertexColors:true, roughness:.85, envMapIntensity:.3}), ghost:new T.MeshStandardMaterial({color:0xd9cfc4, roughness:1, envMapIntensity:.4, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1})}, lineM = new T.LineBasicMaterial({color:0x2a2028, transparent:true, opacity:.55}), nmaps = {};
  var geo = new T.BufferGeometry(), wgeo = new T.BufferGeometry(), RV = 0, map = null, pos, nor, col, vn, mesh = new T.Mesh(geo,[mats.out,mats.inn]), wire = new T.LineSegments(wgeo,lineM); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = wire.frustumCulled = false; mesh.customDepthMaterial = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking, side:T.DoubleSide}); sc.add(mesh,wire);
  /* render vertices: one per (particle, piece, pattern point). Outer and inner skin, closed with a strip along every open edge. */
  function topo(){
    var tri = C.tri, uv = C.uv, key = new Map(), idx = [], mp = [], tu = [], raw = [], q = [0,0], i; for (i=0;i<tri.length;i++){ var pc = C.pc[i/3|0], k = tri[i]+"_"+pc+"_"+Math.round(uv[i*2]*2e4)+"_"+Math.round(uv[i*2+1]*2e4), v = key.get(k); if (v == null){ v = mp.length; key.set(k,v); mp.push(tri[i]); atlasUV(pc,uv[i*2],uv[i*2+1],q); tu.push(q[0],q[1]); raw.push(uv[i*2],uv[i*2+1]); } idx.push(v); }
    RV = mp.length; map = Int32Array.from(mp); var first = {}; mp.forEach(function(p,i){ if (first[p] == null) first[p] = i; });
    var strip = [], E = C.edges; E.forEach(function(e){ if (e.n !== 1) return; var a = idx[e.ci], b = idx[e.cj]; strip.push(a,a+RV,b, b,a+RV,b+RV); });
    var inn = []; for (i=0;i<idx.length;i+=3) inn.push(idx[i]+RV,idx[i+2]+RV,idx[i+1]+RV);
    var all = new Uint32Array(idx.length*2+strip.length); all.set(idx,0); all.set(strip,idx.length); all.set(inn,idx.length+strip.length);
    pos = new Float32Array(RV*6); nor = new Float32Array(RV*6); col = new Float32Array(RV*6); var U = new Float32Array(RV*4); U.set(tu,0); U.set(tu,RV*2); var U1 = new Float32Array(RV*4); U1.set(raw,0); U1.set(raw,RV*2);
    geo.dispose(); geo = new T.BufferGeometry(); geo.setAttribute("position",new T.BufferAttribute(pos,3)); geo.setAttribute("normal",new T.BufferAttribute(nor,3)); geo.setAttribute("color",new T.BufferAttribute(col,3)); geo.setAttribute("uv",new T.BufferAttribute(U,2)); geo.setAttribute("uv1",new T.BufferAttribute(U1,2)); geo.setIndex(new T.BufferAttribute(all,1)); geo.addGroup(0,idx.length+strip.length,0); geo.addGroup(idx.length+strip.length,inn.length,1); mesh.geometry = geo;
    var wi = []; E.forEach(function(e){ wi.push(idx[e.ci],idx[e.cj]); }); wgeo.dispose(); wgeo = new T.BufferGeometry(); wgeo.setAttribute("position",geo.attributes.position); wgeo.setIndex(wi); wire.geometry = wgeo; vn = new Float32Array(C.cap*3); rev = C.rev;
  }
  var sn = new Float32Array(C.cap), sc1 = new Float32Array(C.cap), sc2 = new Float32Array(C.cap), rev = -1, ramp = [new T.Color("#e9e0d3"),new T.Color("#f2c46a"),new T.Color("#e8763f"),new T.Color("#8f2f3a")], tc = new T.Color();
  function skin(){
    if (rev !== C.rev) topo(); var p = C.p, tri = C.tri, i, k; vn.fill(0);
    for (i=0;i<tri.length;i+=3){ var a = tri[i]*3, b = tri[i+1]*3, c = tri[i+2]*3, ux = p[b]-p[a], uy = p[b+1]-p[a+1], uz = p[b+2]-p[a+2], vx = p[c]-p[a], vy = p[c+1]-p[a+1], vz = p[c+2]-p[a+2], nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; vn[a] += nx; vn[a+1] += ny; vn[a+2] += nz; vn[b] += nx; vn[b+1] += ny; vn[b+2] += nz; vn[c] += nx; vn[c+1] += ny; vn[c+2] += nz; }
    for (i=0;i<C.n;i++){ k = i*3; var l = 1/(Math.sqrt(vn[k]*vn[k]+vn[k+1]*vn[k+1]+vn[k+2]*vn[k+2])+1e-12); vn[k] *= l; vn[k+1] *= l; vn[k+2] *= l; }
    if (mode === "strain"){ sn.set(C.strain); for (var it=0;it<3;it++){ sc1.fill(0); sc2.fill(0); for (i=0;i<C.ea.length;i++){ var A = C.ea[i], B = C.eb[i]; sc1[A] += sn[B]; sc1[B] += sn[A]; sc2[A]++; sc2[B]++; } for (i=0;i<C.n;i++) if (sc2[i]) sn[i] = .4*sn[i]+.6*sc1[i]/sc2[i]; } }
    var h = fab === "denim" ? .0016 : (fab === "silk" ? .0005 : .001), M = RV*3, sv = mode === "strain"; for (i=0;i<RV;i++){ k = map[i]*3; var j = i*3; for (var q=0;q<3;q++){ pos[j+q] = p[k+q]+vn[k+q]*h; pos[M+j+q] = p[k+q]-vn[k+q]*h; nor[j+q] = vn[k+q]; nor[M+j+q] = -vn[k+q]; }
      if (sv){ var s = clamp((sn[map[i]]-.02)/.19,0,1)*3, z = Math.min(2,s|0); tc.copy(ramp[z]).lerp(ramp[z+1],s-z); col[j] = col[M+j] = tc.r; col[j+1] = col[M+j+1] = tc.g; col[j+2] = col[M+j+2] = tc.b; } }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; if (sv) geo.attributes.color.needsUpdate = true;
  }
  function look(){
    var m = MAT[fab], c = new T.Color(hex || m.col); if (!nmaps[fab]){ nmaps[fab] = WV[fab](); nmaps[fab].channel = 1; } mats.out.normalMap = nmaps[fab]; mats.out.normalScale.set(m.nm,m.nm); mats.out.roughness = m.rough; mats.out.sheen = m.sheen; mats.out.sheenColor.copy(c).lerp(new T.Color("#fff"),.5); mats.out.envMapIntensity = m.env; mats.out.clearcoat = m.clear; mats.out.clearcoatRoughness = .45; mats.out.anisotropy = m.ani||0; mats.out.anisotropyRotation = Math.PI/2; mats.out.sheenRoughness = fab === "silk" ? .35 : .6; mats.out.needsUpdate = true; paint();
    mesh.material = mode === "render" ? [mats.out,mats.inn] : (mode === "strain" ? [mats.st,mats.st] : [mats.ghost,mats.ghost]); wire.visible = mode !== "render"; lineM.opacity = mode === "wire" ? .6 : .16;
  }
  look(); skin();

  /* ---- pointer: grab, cut, turn ---- */
  var tool = "grab", dn = null, grab = null, rc = new T.Raycaster(), nd = new T.Vector2(), plane = new T.Plane(), last = null, way = null, fresh = true, done = false;
  function ndc(e){ var r = canvas.getBoundingClientRect(); nd.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1); rc.setFromCamera(nd,cam); }
  function hit(){ skin(); geo.boundingSphere = null; var h = rc.intersectObjects([mesh,man],false)[0]; if (!h || h.object !== mesh) return null; var f = h.face, ids = [f.a,f.b,f.c].map(function(i){ return i%RV; }), pv = ids.map(function(i){ return map[i]; }); return {p:h.point, v:pv, tri:h.faceIndex}; }
  function corner(v){ var r = []; for (var i=0;i<C.tri.length;i++) if (C.tri[i] === v) r.push(i); return r; }
  function nearest(h){ var b = -1, d = 1e9; h.v.forEach(function(v){ var q = Math.hypot(C.p[v*3]-h.p.x,C.p[v*3+1]-h.p.y,C.p[v*3+2]-h.p.z); if (q < d){ d = q; b = v; } }); return b; }
  /* bring the chosen vertex exactly under the blades, on the pattern as well, so cuts come out smooth */
  function snap(v,h){
    var cs = corner(v), pc = C.pc[cs[0]/3|0], one = cs.every(function(c){ return C.pc[c/3|0] === pc; }), bd = C.edge.indexOf(v) >= 0; if (!one || bd) return; var fl = cs.filter(function(c){ var t = (c/3|0)*3; return h.v.indexOf(C.tri[t]) >= 0 && h.v.indexOf(C.tri[t+1]) >= 0 && h.v.indexOf(C.tri[t+2]) >= 0; })[0]; if (fl == null) return;
    var t = (fl/3|0)*3, P = C.p, A = C.tri[t]*3, B = C.tri[t+1]*3, D = C.tri[t+2]*3, a = new T.Vector3(P[A],P[A+1],P[A+2]), b = new T.Vector3(P[B],P[B+1],P[B+2]), d = new T.Vector3(P[D],P[D+1],P[D+2]), w = T.Triangle.getBarycoord(h.p,a,b,d,new T.Vector3()); if (!w) return; w.set(clamp(w.x,0,1),clamp(w.y,0,1),clamp(w.z,0,1));
    var U = C.uv, k = .82, nu = w.x*U[t*2]+w.y*U[t*2+2]+w.z*U[t*2+4], nv = w.x*U[t*2+1]+w.y*U[t*2+3]+w.z*U[t*2+5]; cs.forEach(function(c){ U[c*2] += (nu-U[c*2])*k; U[c*2+1] += (nv-U[c*2+1])*k; }); [h.p.x,h.p.y,h.p.z].forEach(function(q,i){ var dl = (q-P[v*3+i])*k; P[v*3+i] += dl; C.q[v*3+i] += dl; });
  }
  /* the pointer is sampled once a frame; the blade then travels the whole way between two samples */
  function blade(){
    var h = hit(), C0 = C, B = C.border(), i; function at(v){ return new T.Vector3(C0.p[v*3],C0.p[v*3+1],C0.p[v*3+2]); }
    if (!h){ if (last != null && way){ C.cut(last,at(last).addScaledVector(way,.03).toArray(),cam.position.toArray()); } last = null; way = null; return; }
    if (last == null){ var v = -1, d = .02; for (i=0;i<C.n;i++) if (B[i] && fresh){ var q = at(i).distanceTo(h.p); if (q < d){ d = q; v = i; } } if (v < 0){ v = nearest(h); snap(v,h); C.link(); } last = v; fresh = false; return; }
    var t = at(last), l = t.distanceTo(h.p); if (l < .004) return; if (l > .16){ last = null; return; } way = h.p.clone().sub(t).normalize(); var n = C.cut(last,h.p.toArray(),cam.position.toArray()); if (n !== last && o.oncut && !done){ done = true; o.oncut(); } last = n < 0 ? null : n; if (n < 0) way = null;
  }
  canvas.addEventListener("pointerdown",function(e){ if (e.button) return; ndc(e); var h = hit(); canvas.setPointerCapture(e.pointerId); dn = {x:e.clientX,y:e.clientY,yaw:ty,pit:tp,k:"turn"}; if (h && tool === "grab"){ dn.k = "grab"; plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(new T.Vector3()).negate(),h.p); var id = [], w = [], of = []; for (var i=0;i<C.n;i++){ var x = C.p[i*3]-h.p.x, y = C.p[i*3+1]-h.p.y, z = C.p[i*3+2]-h.p.z, d = Math.sqrt(x*x+y*y+z*z); if (d < .03){ id.push(i); w.push(.5*(1-d/.034)); of.push(x,y,z); } } grab = {id:id,w:w,o:of,x:h.p.x,y:h.p.y,z:h.p.z}; } else if (tool === "cut"){ dn.k = "cut"; last = null; way = null; fresh = true; blade(); } cur(); });
  canvas.addEventListener("pointermove",function(e){ if (!dn){ return; } ndc(e); if (dn.k === "turn"){ ty = dn.yaw+(e.clientX-dn.x)*.009; tp = clamp(dn.pit+(e.clientY-dn.y)*.004,-.25,.6); } else if (dn.k === "grab" && grab){ var p = rc.ray.intersectPlane(plane,new T.Vector3()); if (p){ grab.x = clamp(p.x,-.75,.75); grab.y = clamp(p.y,-.95,.35); grab.z = clamp(p.z,-.6,.75); } } else if (dn.k === "cut") dn.mv = true; if (o.wake) o.wake(); });
  ["pointerup","pointercancel"].forEach(function(k){ canvas.addEventListener(k,function(){ if (dn && dn.mv) blade(); dn = null; grab = null; last = null; cur(); }); });
  function cur(){ canvas.style.cursor = tool === "cut" ? "crosshair" : (dn ? "grabbing" : "grab"); } cur();
  var api = {
    step:function(){ time += 1/60; if (dn && dn.mv){ dn.mv = false; blade(); } var t0 = performance.now(); if (mix < 1){ mix = Math.min(1,mix+1/36); var e = sm(0,1,mix); setBody(e); armCaps(e); } C.step({sub:sub, mat:MAT[fab], g0:grids[from], g1:grids[body], mix:sm(0,1,mix), grab:grab, wind:wind, time:time});
      /* on slow devices take fewer, larger steps instead of dropping frames */
      slow += ((performance.now()-t0)-slow)*.05; if (slow > 11 && sub > 4){ sub--; slow = 7; } },
    settle:function(n){ for (var i=0;i<n;i++) api.step(); },
    render:function(){ var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; var pr = Math.min(2,window.devicePixelRatio||1); if (canvas.width !== Math.round(w*pr) || canvas.height !== Math.round(h*pr)){ R.setPixelRatio(pr); R.setSize(w,h,false); }
      yaw += (ty-yaw)*.18; pit += (tp-pit)*.18; var D = 2.42*Math.max(1,1.02/(w/h)); cam.aspect = w/h; cam.position.set(Math.sin(yaw)*Math.cos(pit)*D,-.335+Math.sin(pit)*D,Math.cos(yaw)*Math.cos(pit)*D); cam.lookAt(0,-.335,0); cam.updateProjectionMatrix(); var a = yaw-.75; key.position.set(Math.sin(a)*2.35,1.45,Math.cos(a)*2.35); rim.position.set(Math.sin(yaw+2.3)*2.4,1.1,Math.cos(yaw+2.3)*2.4); fil.position.set(Math.sin(yaw+.9)*2.4,-.1,Math.cos(yaw+.9)*2.4); skin(); R.render(sc,cam); },
    fabric:function(n){ fab = n; look(); }, color:function(h){ hex = h; look(); }, view:function(m){ mode = m; look(); }, wind:function(w){ wind = w; }, tool:function(t){ tool = t; cur(); }, body:function(k){ if (k === body) return; need(k); if (mix < 1){ from = body; } else from = body; body = k; mix = 0; }, turn:function(d){ ty += d; },
    reset:function(){ C = new Cloth(); last = null; grab = null; done = false; rev = -1; skin(); }, info:function(){ return {n:C.n, c:C.ea.length+C.ba.length, sub:sub, ms:slow}; }, C:function(){ return C; },
    dispose:function(){ [geo,wgeo,bg].forEach(function(g){ g.dispose(); }); sc.traverse(function(m){ if (m.geometry) m.geometry.dispose(); }); [mats.out,mats.inn,mats.st,mats.ghost,lineM,man.material,wood,brass].forEach(function(m){ m.dispose(); }); atlas.dispose(); linen.dispose(); for (var k in nmaps) nmaps[k].dispose(); rt.dispose(); pm.dispose(); R.dispose(); R.forceContextLoss(); }
  };
  return api;
};
})();

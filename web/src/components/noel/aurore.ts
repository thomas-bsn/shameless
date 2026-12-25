import { boucle, calme } from "./boucle";

const SOMMET = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
/** Un ciel d'hiver : étoiles, puis trois rideaux d'aurore qui ondulent. */
const FRAGMENT = `precision highp float;uniform vec2 r;uniform float t;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15;}
void main(){
 vec2 u=gl_FragCoord.xy/r;float a=r.x/r.y;vec2 q=vec2(u.x*a,u.y);
 vec3 c=mix(vec3(.018,.035,.085),vec3(.012,.018,.05),u.y);
 vec2 g=q*70.;vec2 id=floor(g);float s=h(id);
 if(s>.965){vec2 o=fract(g)-.5-(vec2(h(id+3.),h(id+9.))-.5)*.6;float e=smoothstep(.11,.0,length(o));c+=e*(.35+.65*sin(t*1.3+s*400.)*.5+.3)*vec3(.75,.85,1.)*smoothstep(.15,.7,u.y);}
 for(int i=0;i<3;i++){
  float k=float(i);float x=q.x*(.75+k*.22)+k*4.7;
  float w=f(vec2(x*1.3+t*.035,t*.05+k*3.))*2.-1.;
  float b=.46+k*.13+w*.2+.05*sin(x*2.3+t*.16);
  float d=u.y-b;
  float ray=.35+.9*pow(n(vec2(x*16.+w*7.+t*.12,t*.18+k)),1.6)+.35*n(vec2(x*46.+w*12.,t*.3));
  float v=d>0.?exp(-d*(5.2-k*.7)):exp(d*46.);
  float m=smoothstep(.12,.75,f(vec2(x*.8-t*.03,k*9.+t*.03)));
  vec3 col=mix(vec3(.16,.95,.66),mix(vec3(.2,.55,1.),vec3(.62,.28,.95),smoothstep(.12,.42,d)),smoothstep(.02,.26,d));
  c+=col*v*ray*m*(.62-k*.14);
 }
 c+=(h(gl_FragCoord.xy+t)-.5)/160.;
 gl_FragColor=vec4(c,1.);}`;

export function ciel(toile: HTMLCanvasElement) {
  const gl = toile.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl) return () => {};
  const programme = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, SOMMET], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(programme, s);
  }
  gl.bindAttribLocation(programme, 0, "p");
  gl.linkProgram(programme);
  // Sans aurore, le fond uni du site reste : rien ne casse.
  if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) return () => {};
  gl.useProgram(programme);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const r = gl.getUniformLocation(programme, "r");
  const temps = gl.getUniformLocation(programme, "t");
  let dernier = -99;
  const dessiner = (t: number) => {
    // Une aurore est lente et floue : trente images par seconde, aux deux tiers de la taille, suffisent.
    if (t - dernier < 32) return;
    dernier = t;
    const l = Math.round(toile.clientWidth * 0.66);
    const h = Math.round(toile.clientHeight * 0.66);
    if (toile.width !== l || toile.height !== h) {
      toile.width = l;
      toile.height = h;
      gl.viewport(0, 0, l, h);
    }
    gl.uniform2f(r, l, h);
    gl.uniform1f(temps, 20 + t / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  if (calme()) {
    dessiner(0);
    return () => {};
  }
  return boucle(dessiner);
}

/** Des flocons à trois profondeurs : fins au loin, larges et flous devant. La souris fait du vent. */
export function flocons(toile: HTMLCanvasElement) {
  if (calme()) return () => {};
  const boule = document.createElement("canvas");
  boule.width = boule.height = 64;
  const x = toile.getContext("2d");
  const y = boule.getContext("2d");
  if (!x || !y) return () => {};
  const d = y.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "rgba(255,255,255,.95)");
  d.addColorStop(0.35, "rgba(235,244,255,.5)");
  d.addColorStop(1, "rgba(235,244,255,0)");
  y.fillStyle = d;
  y.fillRect(0, 0, 64, 64);
  const taille = () => {
    toile.width = toile.clientWidth;
    toile.height = toile.clientHeight;
  };
  taille();
  const f = Array.from({ length: Math.min(95, toile.width / 14) | 0 }, (_, i) => {
    const z = i < 7 ? 3 : i < 28 ? 1.4 : 0.6;
    return { x: Math.random() * toile.width, y: Math.random() * toile.height, z, r: z === 3 ? 11 + Math.random() * 15 : z * (1.7 + Math.random() * 1.6), o: z === 3 ? 0.13 : 0.35 + Math.random() * 0.45, p: Math.random() * 7 };
  });
  let vent = 0;
  let cible = 0;
  const souris = (e: PointerEvent) => (cible = Math.max(-2.5, Math.min(2.5, e.movementX * 0.12)));
  window.addEventListener("resize", taille);
  window.addEventListener("pointermove", souris);
  const arret = boucle((t, dt) => {
    x.clearRect(0, 0, toile.width, toile.height);
    vent += (cible - vent) * 0.04;
    cible *= 0.96;
    for (const c of f) {
      c.y += c.z * 0.034 * dt;
      c.x += (Math.sin(t / 1900 + c.p) * 0.25 + 0.12 + vent) * c.z * 0.06 * dt;
      if (c.y > toile.height + 30) {
        c.y = -30;
        c.x = Math.random() * toile.width;
      }
      if (c.x > toile.width + 30) c.x = -30;
      if (c.x < -30) c.x = toile.width + 30;
      x.globalAlpha = c.o;
      x.drawImage(boule, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
    }
  });
  return () => {
    arret();
    window.removeEventListener("resize", taille);
    window.removeEventListener("pointermove", souris);
  };
}

import * as T from "three";
// Procedural relief, drawn in screen coordinates so route labels stay anchored on resize.
const vertexShader = `
varying vec2 v;
void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const fragmentShader = `
varying vec2 v;
uniform float phase;
uniform vec2 shift;
uniform float ratio;
float hash(vec2 q){
 vec3 z=fract(vec3(q.xyx)*.1031);
 z+=dot(z,z.yzx+33.33);
 return fract((z.x+z.y)*z.z);
}
float noise(vec2 q){
 vec2 a=floor(q),b=fract(q);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),b.x),b.y);
}
float terrain(vec2 p){
 vec2 q=p*2.8+vec2(13.41,7.5);
 q+=.9*noise(q*1.25);
 float h=0.,gain=.56;
 for(int i=0;i<6;i++){
  h+=gain*(1.-abs(2.*noise(q)-1.));q=mat2(1.63,-1.32,1.32,1.63)*q;gain*=.45;
 }
 float ridge=exp(-pow(abs(p.y-.54*p.x+.025)*3.25,2.));
 return h*(.25+.82*ridge);
}
void main(){
 vec2 p=(v-.5)*vec2(ratio,1.)+shift;
 float a=terrain(p);
 float slope=abs(dFdx(a))+abs(dFdy(a));
 float shade=clamp(.98+32.*dFdy(a)-20.*dFdx(a)-a*.32,.36,1.);
 vec3 pale=vec3(.93,.925,.89);
 vec3 col=mix(vec3(.22,.25,.245),pale,shade);
 float line=abs(fract(a*24.)-.5);
 float mask=1.-smoothstep(.015,.021+min(.43,slope*19.),line);
 col=mix(col,vec3(.21,.24,.21),mask*.40);
 float sweep=1.-smoothstep(.0,.018,abs(length(p-vec2(-.44,-.15))-phase*1.9));
 col+=vec3(.14,.065,.01)*sweep;
 col+=(hash(gl_FragCoord.xy)-.5)*.055;
 gl_FragColor=vec4(col,1.);
}`;
export function terrain(el) {
  const canvas = el.querySelector("canvas");
  let context;
  try {
    context = canvas.getContext("webgl2", { alpha: true, antialias: false });
  } catch {}
  if (!context) return () => {};
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: false,
  });
  const scene = new T.Scene(),
    camera = new T.Camera();
  const uniforms = {
    phase: { value: 0 },
    shift: { value: new T.Vector2() },
    ratio: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
  });
  const plane = new T.PlaneGeometry(2, 2);
  const mesh = new T.Mesh(plane, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let timer = 0,
    step = 0,
    dx = 0,
    dy = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function draw() {
    if (!el.isConnected || document.hidden) return;
    uniforms.phase.value = (step++ % 115) / 115;
    uniforms.shift.value.lerp(new T.Vector2(dx, dy), 0.12);
    renderer.render(scene, camera);
  }
  const resize = new ResizeObserver(() => {
    if (!el.clientWidth || !el.clientHeight) return;
    const r = el.clientWidth / el.clientHeight;
    uniforms.ratio.value = r;
    const w = Math.min(1050, el.clientWidth * devicePixelRatio);
    renderer.setSize(w, w / r, false);
    draw();
  });
  resize.observe(el);
  if (!still) {
    timer = setInterval(draw, 75);
    el.onpointermove = (e) => {
      const b = el.getBoundingClientRect();
      dx = ((e.clientX - b.left) / b.width - 0.5) * 0.047;
      dy = ((e.clientY - b.top) / b.height - 0.5) * 0.037;
    };
  }
  return () => {
    clearInterval(timer);
    resize.disconnect();
    plane.dispose();
    material.dispose();
    renderer.dispose();
  };
}

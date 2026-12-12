// One original procedural illustration, cropped into the masthead. No textures,
// downloads, ongoing frame loop, gesture interception or navigation dependencies.
const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 lightPos;
uniform vec3 tint;
uniform int mode;
out vec4 color;
float band(float d,float w){return 1.-smoothstep(w,w+.012,abs(d));}
float dots(vec2 uv){return 1.-smoothstep(.16,.44,length(fract(uv)-.5));}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  vec2 p=(gl_FragCoord.xy-vec2(size.x*.68,size.y*.4))/size.y;
  float stripe=p.x-.45*p.y;
  float field=dots(p*24.)*.18+band(fract(stripe*2.)-.5,.012)*.2;
  float ray=band(p.y-.28*p.x+.18,.004)+band(p.y-.28*p.x+.23,.002);
  vec3 rgb=tint*(field+.18+.38*ray);
  float opacity=.68;
  vec2 q=mat2(.903,-.43,.43,.903)*p;
  if(mode==0){
    // A swept mesh with a moving specular highlight. No frame loop at rest.
    float t=uv.x;
    float wave=.52+.19*sin(t*8.+.6)+.09*cos(t*13.)+.07*lightPos.y;
    float spread=.16+.55*pow(sin(t*4.+.45),2.);
    float height=(uv.y-wave)/spread;
    float row=height*24.;
    float col=t*64.+6.*height+sin(4.*height+5.*t)*1.5;
    float lines=1.-smoothstep(.02,.04+fwidth(row)*.72,abs(fract(row)-.5));
    float ribs=1.-smoothstep(.01,.015+fwidth(col)*.55,abs(fract(col)-.5));
    float halo=exp(-3.1*abs(height));
    float crest=exp(-8.*abs(height-.13));
    float light=exp(-3.*abs(t-.69-.25*lightPos.x));
    float mask=1.-smoothstep(.35,1.05,abs(height));
    rgb=mix(tint*.65,tint,light)+vec3(.45)*crest*light;
    opacity=mask*(.08+.39*halo+.18*ribs+lines*(.30+.38*light)+.27*crest);
  }else if(mode==6){
    float d=q.x;
    float f=fract(7.*d);
    float stroke=band(f-.45,.044);
    float beam=exp(-3.*length(p-lightPos*.44));
    rgb=tint*(.3+stroke*(.55+beam)+field+beam)+vec3(beam*.22);
    opacity=.18+.57*stroke+.22*beam;
  }else{
    vec2 v=q/.82;
    if(mode==2)v=vec2(q.x/1.35,q.y/.56);
    if(mode==4)v=vec2(q.x/1.04,q.y/.55);
    float r=length(v);
    if(mode==2)r=length(vec2(v.x,abs(v.y)+.32))/1.05;
    if(mode==5)r=max(max(abs(v.x),abs(v.y)),dot(abs(v),vec2(.707)));
    if(r<=1.){
      float z=sqrt(max(0.,1.-r*r));
      vec3 n=normalize(vec3(v,z+.001));
      vec3 l=normalize(vec3(lightPos,1.));
      float diffuse=max(0.,dot(n,l));
      float shine=pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),18.);
      float grain=dots(v*vec2(63.,68.))-.5;
      float seam=0.;
      if(mode==1){
        seam=max(band(v.y-.14*v.x*v.x+.03,.023),band(v.x+.26*z,.019));
        seam=max(seam,band(abs(v.y+.05)-.62+.27*cos(3.5*v.x),.021));
      }else if(mode==2){
        seam=max(band(v.y,.015),band(abs(v.x)-.62,.044));
        float lace=band(fract(v.x*8.+.5)-.5,.11)*step(abs(v.x),.44)*step(abs(v.y),.135);
        rgb=mix(tint,vec3(1.),lace);
        seam*=1.-lace;
      }else if(mode==3){
        float s=abs(v.x)-.36-.56*v.y*v.y;
        seam=band(s,.012)+band(s,.063)*band(fract(v.y*16.+s*5.)-.5,.08);
      }else if(mode==4){
        seam=band(r-.87,.012)+band(r-.79,.01);
        grain+=.18*sin(95.*r);
      }else{
        seam=band(r-.85,.065)+band(r-.57,.012);
        grain+=.35*band(fract(v.x*10.)-.5,.055);
      }
      vec3 base=mode==2?rgb:tint;
      if(mode==3)base=mix(vec3(.94,.88,.77),tint,clamp(seam,0.,1.));
      if(mode!=3)base*=1.-.91*clamp(seam,0.,1.);
      rgb=base*(.25+diffuse*.96+grain*.17)+vec3(.36,.31,.22)*shine+.48*tint*pow(r,16.);
      opacity=.98;
    }else rgb+=tint*exp(-9.*(r-1.));
  }
  color=vec4(rgb,opacity*smoothstep(.01,.41,uv.x));
}`;
const modes={nba:1,cbb:1,cwb:1,nfl:2,fbs:2,mlb:3,nhl:4,ufc:5,ladder:6};
export function createArt(canvas,root){
  let gl,program,uniforms,frame,sport,visible=false,failed=false;
  let x=-.45,y=.7,tx=x,ty=y;
  const reduce=()=>root.dataset.motion==='off'||root.dataset.lighting==='off';
  function init(){
    gl=canvas.getContext('webgl2',{antialias:false,premultipliedAlpha:false,powerPreference:'low-power'});
    if(!gl)throw Error('No graphics context');
    program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Unsupported shader');
    gl.useProgram(program);
    uniforms=Object.fromEntries(['size','lightPos','tint','mode'].map(k=>[k,gl.getUniformLocation(program,k)]));
  }
  function draw(){
    frame=0;
    if(!visible||!canvas.isConnected||document.hidden||failed)return;
    if(!program){
      try{init();}catch{failed=true;return;}
    }
    const scale=Math.min(devicePixelRatio||1,1.5,1050/Math.max(1,canvas.clientWidth));
    const w=Math.round(canvas.clientWidth*scale),h=Math.round(canvas.clientHeight*scale);
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(reduce()){x=tx=-.45;y=ty=.7;}
    x+=(tx-x)*.18;y+=(ty-y)*.18;
    const hex=getComputedStyle(root).getPropertyValue('--accent').trim();
    const rgb=/^#[0-9a-f]{6}$/i.test(hex)?hex:'#41dcb0';
    gl.viewport(0,0,w,h);
    gl.uniform2f(uniforms.size,w,h);gl.uniform2f(uniforms.lightPos,x,y);
    gl.uniform3fv(uniforms.tint,rgb.slice(1).match(/../g).map(n=>parseInt(n,16)/255));
    gl.uniform1i(uniforms.mode,modes[sport]||0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(Math.abs(x-tx)+Math.abs(y-ty)>.01)paint();
  }
  function paint(){if(!frame)frame=requestAnimationFrame(draw);}
  const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;paint();});
  observer.observe(canvas);
  new ResizeObserver(paint).observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();failed=true;});
  canvas.addEventListener('webglcontextrestored',()=>{failed=false;program=null;paint();});
  document.addEventListener('visibilitychange',paint);
  document.addEventListener('pointermove',e=>{
    if(!visible||failed||reduce()||e.pointerType!=='mouse')return;
    const bounds=canvas.getBoundingClientRect();
    const within=e.clientY>=bounds.top&&e.clientY<=bounds.bottom;
    const a=within?(e.clientX/innerWidth-.72)*2:-.45;
    const b=within?.9-(e.clientY-bounds.top)/bounds.height:.7;
    if(a!==tx||b!==ty){tx=a;ty=b;paint();}
  },{passive:true});
  return {paint,mount(s){if(s!==sport){sport=s;x=-1.2;tx=-.45;ty=.7;}paint();}};
}

export const vertex = `attribute vec3 info; varying vec3 p,n,id;
void main(){p=position;n=normal;id=info;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const common = `varying vec3 p,n,id;
uniform sampler2D tex,shade,topo,mirror,ripples;uniform mat4 sunVP,mirrorVP;uniform float time,reflection;
const vec3 light=vec3(-.632,.705,.316);
float noise(vec2 uv){return texture2D(tex,uv).r;}
float shadow(vec3 a){vec3 q=(sunVP*vec4(a,1.)).xyz*.5+.5;if(max(abs(q.x-.5),abs(q.y-.5))>.498)return 1.;float v=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)v+=step(q.z-.00048,texture2D(shade,q.xy+vec2(float(i),float(j))*.00049).r);return .32+.68*v/9.;}
vec3 fog(vec3 c,float d){return mix(c,vec3(.764,.874,.966),1.-exp(-d*.0056));}
`;
export const land =
  common +
  `void main(){if(reflection>.5&&p.y<-.12)discard;
float d=distance(cameraPosition,p);vec3 N=normalize(n);vec3 flatN=normalize(cross(dFdx(p),dFdy(p)));if(dot(N,flatN)<0.)N=-N;
vec2 uv=p.xz+vec2(.63,1.)*p.y;vec4 f=texture2D(tex,uv*.18);float g=texture2D(tex,uv*1.3).r;float grain=texture2D(tex,uv*.07).b;
float turf=smoothstep(.36,1.12,p.y+f.x*.69-.37);vec3 c;
if(id.x<.5){c=mix(vec3(.74,.65,.50),vec3(.39,.44,.185),turf)*(.5+f.r*.58+g*.42+grain*.1);}
else if(id.x<1.5||abs(id.x-4.)<.2){
 N=normalize(mix(N,flatN,.47));vec3 weights=pow(abs(N),vec3(4.));weights/=dot(weights,vec3(1.));
 vec4 r=texture2D(tex,p.zy*.116)*weights.x+texture2D(tex,p.xz*.128)*weights.y+texture2D(tex,p.xy*.116)*weights.z;
 vec4 s=texture2D(tex,uv*vec2(.41,1.1)+r.r*.065);float vein=smoothstep(.018,.0,abs(r.r-.444+(s.g-.5)*.14));
 float pat=.32+texture2D(tex,uv*2.45).g*.24+r.g*.38+s.r*.48+f.g*.36+grain*.12-vein*.25;
 c=mix(vec3(.32,.321,.31),vec3(.75,.716,.651),smoothstep(.27,.76,r.r*.65+f.x*.35))*pat*id.y;
 c=mix(c,vec3(.37,.405,.19)*pat,smoothstep(.63,.82,r.r*.56+f.g*.44)*smoothstep(.26,.8,N.y)*turf);
 if(id.x>3.5){c*=.68;c=mix(c,vec3(.94,.965,1.),smoothstep(44.,62.,p.y+N.y*19.+f.x*8.));}
 N=normalize(N+.24*(s.rgb-.5)+.25*(f.grb-.5));
}else if(id.x<2.5){c=mix(vec3(.055,.128,.084),vec3(.28,.395,.163),id.z*.78)*id.y;N=normalize(N+vec3(0,.75,0));}
else if(id.x<3.5)c=vec3(.21,.147,.098);else{c=mix(vec3(.22,.33,.068),vec3(.83,.87,.264),id.z)*id.y;N=vec3(0,1,0);}
float sh=shadow(p);float diff=max(dot(light,N),0.);vec3 lit=c*(vec3(.49,.58,.705)*(.77+.23*N.y)+vec3(.86,.765,.61)*diff*sh);lit*=mix(.61,1.,smoothstep(-.12,.46,p.y));
if(p.y<0.){float ca=abs(noise(p.xz*.37+time*.021)-noise(p.xz*.35-time*.017));lit+=vec3(.22,.322,.24)*exp(-ca*34.)*sh;lit=mix(lit*vec3(.74,1.05,1.14),vec3(.015,.42,.445)*(.6+.4*sh),1.-exp(p.y*1.34));}
gl_FragColor=vec4(fog(lit,d),1.);}`;
export const sky =
  common +
  `void main(){vec3 dir=normalize(p-cameraPosition);float h=max(dir.y,.001);vec3 c=mix(vec3(.845,.925,1.),vec3(.08,.425,.786),pow(min(1.,h*1.53),.57));vec2 uv=dir.xz/(h+.035)*.073+time*.00044;float cloud=noise(uv)*.82+noise(uv*4.)*.15+noise(uv*16.)*.06;c=mix(c,mix(vec3(.79,.845,.918),vec3(1.),smoothstep(.54,.695,cloud)),smoothstep(.481,.617,cloud)*smoothstep(.0,.115,h));c+=pow(max(0.,dot(dir,light)),18.)*.3;gl_FragColor=vec4(c,1.);}`;
export const water =
  common +
  `
float swell(vec2 a){vec2 t=vec2(.021,-.014)*time;return noise(a*vec2(.115,.204)+t)+.49*noise(a*vec2(.28,.51)-t*1.31)+.21*noise(a*.86+t*2.)+.15*sin(a.x*1.6+a.y*2.3+time*1.7);}
float wave(vec2 a){return texture2D(ripples,a*.0625).r-.502;}
void main(){vec2 a=p.xz;float d=distance(cameraPosition,p);float w=wave(a);float s=swell(a);float h=s+w*2.;vec2 grad=vec2(h-swell(a+vec2(.04,0.))-2.*wave(a+vec2(.04,0.)),h-swell(a+vec2(0.,.04))-2.*wave(a+vec2(0.,.04)));
vec3 N=normalize(vec3(grad.x, .53,grad.y));vec3 V=normalize(cameraPosition-p);float fres=pow(1.-max(0.,dot(V,N)),3.);float sh=shadow(p);
vec4 q=mirrorVP*vec4(p,1.);vec2 uv=q.xy/q.w*.5+.5;vec3 refl=texture2D(mirror,clamp(uv+N.xz*vec2(.042,.098),.002,.998)).rgb;
float depth=texture2D(topo,(a-vec2(0,-40))*vec2(1.,-1.)/144.+.5).r*120.+.1-80.;float deep=smoothstep(.03,2.9,depth);vec3 base=mix(vec3(.12,.79,.69),vec3(.012,.322,.37),deep)*(.54+.46*sh);
vec3 c=mix(base,refl,.15+.8*fres);float spec=max(dot(reflect(-V,N),light),0.);c+=sh*vec3(1.,.955,.8)*(pow(spec,130.)*2.+pow(spec,13.)*.165);
float f=noise(a*.54+grad*.046+time*.014)*.65+noise(a*1.67-time*.024)*.35;
float local=depth;
for(int i=0;i<6;i++){float angle=float(i)*1.047;vec2 offset=vec2(sin(angle),cos(angle))*(.18+.09*sin(time*2.+a.x)+.26*(f-.5));local=min(local,texture2D(topo,(a+offset-vec2(0,-40))*vec2(1.,-1.)/144.+.5).r*120.+.1-80.);}
float band=1.-smoothstep(-.04,.29,local+.12*(s-.8)+.07*sin(time*2.1+a.x));float bubbles=noise(a*3.48+time*.052+grad*.09);float foam=smoothstep(.59,.765,f*.62+bubbles*.38+band*.18+abs(w)*1.64)*clamp(band*1.6+abs(w)*6.,0.,1.);
float alpha=clamp(.135+.72*deep+fres*.75,.16,.986);c=mix(c,vec3(.66,.91,.89),.36*band);c=mix(c,vec3(.957,1.,1.)*(.62+.38*sh),foam);gl_FragColor=vec4(fog(c,d),mix(alpha,1.,foam));}`;

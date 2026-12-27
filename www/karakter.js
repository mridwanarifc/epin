// Tokoh Epin 3D bersendi. Menghadap -z. me.hidup(dt, membawa) dipanggil tiap frame.
function buatEpin(T){
const g=new T.Group(),tubuh=new T.Group();g.add(tubuh);
const M=(c,r=.75)=>new T.MeshStandardMaterial({color:c,roughness:r,emissive:c,emissiveIntensity:.08});
const kulit=M(0xf0b48c,.6),navy=M(0x202c55,.95),khaki=M(0xbfa57a,.9),putih=M(0xf4f1ea),rambut=M(0x3a2114,.55),abu=M(0xc9c5bd);
const mesh=(geo,m,x,y,z,p=tubuh)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o};
const bola=(x,y,z,r,m,p,sx=1,sy=1,sz=1)=>{const o=mesh(new T.SphereGeometry(r,24,18),m,x,y,z,p);o.scale.set(sx,sy,sz);return o};
const ruas=(p,a,b,h,m)=>{mesh(new T.CylinderGeometry(a,b,h,20,1,true),m,0,-h/2,0,p);bola(0,0,0,a,m,p);bola(0,-h,0,b,m,p)};
const sendi=(x,y,z,p=tubuh)=>{const o=new T.Group();o.position.set(x,y,z);p.add(o);return o};
const badan=sendi(0,0,0);
const baju=mesh(new T.LatheGeometry([[0,.86],[.25,.86],[.27,.94],[.25,1.1],[.29,1.38],[.27,1.5],[.14,1.6],[0,1.61]].map(v=>new T.Vector2(...v)),28),navy,0,0,0,badan);baju.scale.z=.72;
const c=document.createElement('canvas');c.width=256;c.height=128;const x=c.getContext('2d');x.font='bold 96px Georgia,serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#efe4c8';x.fillText('epin',128,60);
const logo=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true});
for(const[z,ry]of[[-.225,Math.PI],[.225,0]])mesh(new T.PlaneGeometry(.38,.19),logo,0,1.3,z,badan).rotation.y=ry;
for(const s of[-1,1]){const k=mesh(new T.ConeGeometry(.07,.15,3),putih,s*.08,1.6,-.13,badan);k.rotation.set(2.9,0,s*.9)}
mesh(new T.CylinderGeometry(.09,.1,.16,16),kulit,0,1.66,0,badan);
const kepala=sendi(0,2.02,0),mata=[];
bola(0,0,0,.37,kulit,kepala,1,1.03,.95);
for(const s of[-1,1]){bola(s*.36,-.03,0,.09,kulit,kepala,.6,1,.8);
 const m=sendi(s*.135,.02,-.315,kepala);mata.push(m);bola(0,0,0,.092,putih,m,1,1.12,.5);bola(-s*.01,0,-.04,.055,M(0x5a2f16,.2),m,1,1,.4);bola(-s*.01,0,-.06,.028,M(0x0d0805,.2),m,1,1,.4);bola(.02,.025,-.072,.014,new T.MeshBasicMaterial({color:0xffffff}),m);
 const a=mesh(new T.TorusGeometry(.085,.02,8,16,1.8),rambut,s*.14,.11,-.34,kepala);a.rotation.z=.67;
 bola(s*.22,-.11,-.265,.06,M(0xea9a80),kepala,1,.6,.35)}
bola(0,-.07,-.355,.05,kulit,kepala,1,.85,1);
mesh(new T.TorusGeometry(.09,.015,8,20,2.2),M(0x9c4a3e),0,-.12,-.33,kepala).rotation.z=3.61;
bola(0,.07,.05,.39,rambut,kepala,1.03,.98,1);
const jambul=sendi(0,0,0,kepala);
[[-.2,.27,-.17,.14],[-.06,.35,-.2,.17],[.11,.35,-.18,.16],[.24,.26,-.1,.14],[0,.4,.02,.19],[-.3,.13,.02,.12],[.31,.12,.02,.12],[0,-.02,.24,.2]].forEach(([a,b,d,r],i)=>bola(a,b,d,r,rambut,jambul,1.15,.75,1).rotation.z=i%2?.35:-.3);
const tangan=[],siku=[],kaki=[],lutut=[],telapak=[];
for(const s of[-1,1]){
 const h=sendi(s*.31,1.47,0);h.rotation.z=s*.13;ruas(h,.1,.075,.33,navy);const e=sendi(0,-.33,0,h);ruas(e,.075,.062,.28,navy);
 bola(0,-.37,0,.072,kulit,e,.75,1.2,.6);for(let k=-1;k<2;k++)ruas(sendi(k*.032,-.42,0,e),.018,.015,.06,kulit);ruas(sendi(-s*.055,-.36,-.02,e),.022,.018,.06,kulit);
 tangan.push(h);siku.push(e);
 const p=sendi(s*.13,.86,0);ruas(p,.135,.105,.38,khaki);const l=sendi(0,-.38,0,p);ruas(l,.105,.085,.34,khaki);
 const f=sendi(0,-.38,0,l);bola(0,-.02,-.06,.11,abu,f,1,.75,1.6);bola(0,-.075,-.06,.11,putih,f,1.05,.3,1.68);kaki.push(p);lutut.push(l);telapak.push(f)}
const lama=new T.Vector3();let fase=0,w=0,t=0,diam=0;
g.hidup=(dt,bawa)=>{t+=dt;const d=Math.hypot(g.position.x-lama.x,g.position.z-lama.z),v=d<1?d/(dt||.016):0;lama.copy(g.position);
 w+=(Math.min(v/2.5,1)-w)*Math.min(1,dt*9);fase+=Math.min(d,.3)*g.irama;diam=w<.05?diam+dt:0;const napas=Math.sin(t*2.1);
 kaki.forEach((p,i)=>{const f=fase+i*Math.PI,hip=Math.sin(f)*.55*w,knee=-(Math.max(0,Math.cos(f))*1.05+.08)*w;p.rotation.x=hip;lutut[i].rotation.x=knee;telapak[i].rotation.x=-(hip+knee)*.6});
 const sapa=diam>3&&diam%8<2.4&&!bawa;
 tangan.forEach((h,i)=>{const s=i?1:-1,f=fase+i*Math.PI;let ax=-Math.sin(f)*.5*w+napas*.02,az=s*(.13+napas*.012),ex=.15+Math.max(0,-Math.sin(f))*.6*w,ez=0;
  if(bawa){ax=3;ex=.2}else if(sapa&&i){ax=.2;az=2;ex=0;ez=.9+Math.sin(t*9)*.35}
  const k=Math.min(1,dt*10);h.rotation.x+=(ax-h.rotation.x)*k;h.rotation.z+=(az-h.rotation.z)*k;siku[i].rotation.x+=(ex-siku[i].rotation.x)*k;siku[i].rotation.z+=(ez-siku[i].rotation.z)*k});
 tubuh.position.y=Math.abs(Math.cos(fase))*.06*w;tubuh.rotation.z=Math.sin(fase)*.035*w+Math.sin(t*.7)*.015*(1-w);
 badan.rotation.y=Math.sin(fase)*.09*w;badan.scale.z=1+napas*.015;
 kepala.rotation.y=Math.sin(t*.6)*.3*(1-w);kepala.rotation.x=Math.sin(t*1.1)*.03;mata.forEach(m=>m.scale.y=t%3.7<.13?.1:1)};
Object.assign(g,{kaki,lutut,tangan,siku,jambul,kepala,badan,telapak,irama:3.6});return g}

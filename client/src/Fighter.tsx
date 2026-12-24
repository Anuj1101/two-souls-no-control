import { memo, useMemo } from "react";
import { BoxGeometry, CanvasTexture, MeshLambertMaterial, SRGBColorSpace } from "three";
// Based on the user's blocky-character.html: box torso, articulated box limbs,
// canvas face, one shared mesh geometry; textures and permanently attached hair only.
const cube = new BoxGeometry(1,1,1);
type Palette={skin:string;shirt:string;pants:string;accent:string;hair:string;style:string;face:number};
const cast:Palette[]=[
  {skin:"#ffcf5c",shirt:"#2563eb",pants:"#1f2937",accent:"#e9b940",hair:"#231d16",style:"swept",face:0},
  {skin:"#e7a977",shirt:"#bc427c",pants:"#34273c",accent:"#f5cdd9",hair:"#30202a",style:"bob",face:0},
  {skin:"#ceac87",shirt:"#267667",pants:"#233837",accent:"#badbcc",hair:"#3c3126",style:"crew",face:2},
  {skin:"#bd815b",shirt:"#aa3027",pants:"#262728",accent:"#e9bc91",hair:"#191511",style:"spiked",face:1},
  {skin:"#f0c399",shirt:"#6e48aa",pants:"#3a3554",accent:"#cbc1ed",hair:"#231a30",style:"side",face:2},
  {skin:"#d3a17c",shirt:"#738ba2",pants:"#283a4e",accent:"#e7f4ff",hair:"#b8c2cb",style:"swept",face:0},
];
const boss:Palette={skin:"#9c6757",shirt:"#2b2028",pants:"#171c24",accent:"#e45742",hair:"#19171c",style:"spiked",face:3};
const colors=new Map<string,MeshLambertMaterial>(), textures=new Map<string,MeshLambertMaterial>();
function material(color:string){
  let m=colors.get(color);if(!m){m=new MeshLambertMaterial({color});colors.set(color,m);}return m;
}
function texture(key:string,draw:(g:CanvasRenderingContext2D)=>void){
  let m=textures.get(key);if(!m){
    const c=document.createElement("canvas");c.width=c.height=128;
    draw(c.getContext("2d")!);const map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace;
    m=new MeshLambertMaterial({map});textures.set(key,m);
  }return m;
}
function faceMaterial(a:Palette,b:Palette){
  return texture("face:"+a.skin+a.face+b.skin+b.face,g=>{
    g.fillStyle=a.skin;g.fillRect(0,0,64,128);g.fillStyle=b.skin;g.fillRect(64,0,64,128);
    g.fillStyle=g.strokeStyle="#211c1d";g.lineWidth=6;g.lineCap="round";
    for(const [i,p] of [a,b].entries()){
      const x=i?80:36;
      if(p.face===2){g.fillRect(x-14,44,36,18);g.fillRect(56,48,16,5);}
      else{g.fillRect(x,40,12,20);}
      if(p.face===3||p.face===1){g.lineWidth=8;g.beginPath();g.moveTo(x-7,36);g.lineTo(x+18,i?43:31);g.stroke();}
    }
    g.lineWidth=6;g.beginPath();
    if(a.face===3||b.face===3){g.moveTo(42,87);g.lineTo(64,80);g.lineTo(86,87);}
    else if(a.face===1&&b.face===1)g.arc(64,88,11,0,Math.PI*2);
    else g.arc(64,72,26,.2*Math.PI,.8*Math.PI);
    g.stroke();
  });
}
function garment(p:Palette,kind:"shirt"|"pants"){
  return texture(kind+":"+p.shirt+p.pants+p.accent,g=>{
    g.fillStyle=p[kind];g.fillRect(0,0,128,128);
    g.fillStyle="rgba(0,0,0,.18)";g.fillRect(0,0,8,128);g.fillRect(120,0,8,128);
    g.fillStyle=p.accent;
    if(kind==="shirt"){
      if(p.face===3){g.fillRect(0,8,128,8);g.fillRect(0,105,128,6);for(let i=0;i<3;i++)g.fillRect(18+34*i,30,7,54);}
      else if(p.style==="crew"||p.style==="side"){g.fillRect(12,25,30,4);g.fillRect(12,29,3,23);g.fillRect(39,29,3,23);g.fillRect(12,51,30,3);}
      else {g.fillRect(0,10,128,6);}
    }else{g.fillRect(0,12,128,3);}
  });
}
function Box({p=[0,0,0],s,c,m}:{p?:[number,number,number];s:[number,number,number];c?:string;m?:MeshLambertMaterial|MeshLambertMaterial[]}){
  return <mesh geometry={cube} position={p} scale={s} material={m??material(c??"#888888")} castShadow receiveShadow/>;
}
function Wig({p,s}:{p:Palette;s:number}){
  const x=s*.133,c=p.hair;
  return <>
    <Box p={[x,.246,.025]} s={[.266,.105,.49]} c={c}/>
    <Box p={[x,.208,-.207]} s={[.266,.095,.11]} c={c}/>
    <Box p={[s*.213,.108,.10]} s={[.105,.18,.295]} c={c}/>
    {p.style==="bob"&&<Box p={[s*.253,.035,-.015]} s={[.11,.35,.35]} c={c}/>}
    {p.style==="crew"&&<Box p={[x,.252,.04]} s={[.24,.06,.38]} c={c}/>}
    {p.style==="swept"&&<group rotation-z={s*.16}><Box p={[x,.292,-.16]} s={[.24,.105,.23]} c={c}/></group>}
    {p.style==="side"&&<Box p={[s*.217,.16,-.11]} s={[.1,.20,.19]} c={c}/>}
    {p.style==="spiked"&&[0,1].map(i=><Box key={i} p={[s*(.055+i*.13),.278,.005]} s={[.095,.13-i*.025,.28]} c={c}/>)}
  </>;
}
export const Anatomy=memo(function Anatomy({name,side,left,right,team,bossStyle=false}:{name:string;side:number;left:number;right:number;team:number;bossStyle?:boolean}){
  const [a,b]=useMemo(()=>bossStyle?[boss,boss]:[cast[left]??cast[0],cast[right]??cast[1]],[left,right,bossStyle]);
  const p=side>0?b:a,role=side>0?"#c53b4f":"#3285d9";
  // Scale demo geometry to the existing rigid segments; no new body joints or input mappings.
  if(name==="head")return <>
    <Box s={[.52,.47,.49]} m={[material(b.skin),material(a.skin),material(a.skin),material(a.skin),material(b.skin),faceMaterial(a,b)]}/>
    <Wig p={a} s={-1}/><Wig p={b} s={1}/>
  </>;
  if(name==="torso")return <>
    <Box p={[-.155,0,0]} s={[.31,.61,.40]} m={garment(a,"shirt")}/>
    <Box p={[.155,0,0]} s={[.31,.61,.40]} m={garment(b,"shirt")}/>
    <Box p={[0,.04,-.208]} s={[.045,.13,.018]} c={bossStyle?boss.accent:team?"#ffc45c":"#d6e4e9"}/>
  </>;
  if(name==="hips")return <>
    <Box p={[-.125,0,0]} s={[.25,.25,.35]} m={garment(a,"shirt")}/>
    <Box p={[.125,0,0]} s={[.25,.25,.35]} m={garment(b,"shirt")}/>
    <Box p={[0,-.094,0]} s={[.51,.065,.355]} c="#28272a"/>
  </>;
  if(name==="arm")return <>
    <Box s={[.275,.38,.30]} c={p.skin}/>
    <Box p={[0,.115,0]} s={[.283,.15,.306]} c={p.shirt}/>
  </>;
  if(name==="elbow")return <Box s={[.263,.34,.285]} c={p.skin}/>;
  if(name==="hand")return <>
    <Box s={[.255,.26,.25]} c={p.skin}/>
    <Box p={[0,.10,0]} s={[.265,.055,.258]} c={role}/>
  </>;
  if(name==="thigh"||name==="shin")return <Box s={[.285,.42,.32]} m={garment(p,"pants")}/>;
  if(name==="foot")return <Box s={[.29,.16,.39]} c={p.pants}/>;
  return null;
});

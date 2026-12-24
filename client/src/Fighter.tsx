import { memo, useMemo, useEffect } from "react";
import { BufferGeometry, Float32BufferAttribute, Color, Vector3, Euler, SphereGeometry, MeshStandardMaterial, DoubleSide } from "three";

// An original six-person cast. The two players' selected halves stay distinct, even with mixed gear.
const cast = [
  { skin:"#bd8969", hair:"#28221e", eyes:"#604333", cloth:"#b9a368", dark:"#343a31", bulk:1.00, style:"runner" },
  { skin:"#91684e", hair:"#181414", eyes:"#352d25", cloth:"#864952", dark:"#2d282d", bulk:.84, style:"acrobat" },
  { skin:"#cba88b", hair:"#53453c", eyes:"#5e7b79", cloth:"#476766", dark:"#2d3d41", bulk:1.18, style:"guard" },
  { skin:"#8f5c40", hair:"#241c17", eyes:"#422a1c", cloth:"#9a5039", dark:"#43302a", bulk:1.15, style:"boxer" },
  { skin:"#d0a386", hair:"#3c2b27", eyes:"#52616e", cloth:"#625c78", dark:"#37313f", bulk:.94, style:"hood" },
  { skin:"#bc917c", hair:"#c0b9ae", eyes:"#536271", cloth:"#687f91", dark:"#35434e", bulk:1.02, style:"veteran" },
];
const material = new MeshStandardMaterial({vertexColors:true, roughness:.73, metalness:.025, side:DoubleSide});
const sphere = new SphereGeometry(1,20,14);
type Ring=[number,number,number,number?,number?];
const blend=(a:string,b:string,t:number)=>"#"+new Color(a).lerp(new Color(b),t).getHexString();
function sculpt(name:string,s:number,left:number,right:number,team:number){
  const vertices:number[]=[],colors:number[]=[],indices:number[]=[];
  const id=s===1?right:left,c=cast[id]??cast[0], stripe=s<0?"#265b96":"#a04448";
  const palette=new Map<string,Color>();
  function vertex(v:Vector3,paint:string){
    vertices.push(v.x,v.y,v.z);let col=palette.get(paint);
    if(!col){col=new Color(paint);palette.set(paint,col);}
    colors.push(col.r,col.g,col.b);
  }
  function oval(paint:string,x:number,y:number,z:number,w:number,h:number,d:number,rz=0,rx=0,ry=0){
    const base=vertices.length/3, points=sphere.attributes.position,rot=new Euler(rx,ry,rz),v=new Vector3();
    for(let i=0;i<points.count;i++){
      v.set(points.getX(i)*w,points.getY(i)*h,points.getZ(i)*d).applyEuler(rot);
      v.x+=x;v.y+=y;v.z+=z;vertex(v,paint);
    }
    for(const n of sphere.index!.array)indices.push(n+base);
  }
  function shell(paint:string,rings:Ring[],start=-Math.PI,end=Math.PI){
    const N=32,base=vertices.length/3;
    rings.forEach(([y,w,d,z=0,x=0],j)=>{
      for(let i=0;i<=N;i++){
        const a=start+((end-start)*i)/N;
        vertex(new Vector3(x+w*Math.sin(a),y,z-d*Math.cos(a)),paint);
        if(i&&j){const k=base+j*(N+1)+i;indices.push(k-N-2,k-1,k,k-N-2,k,k-N-1);}
      }
    });
    // Close the ends of each sculpted section: no hollow cuffs, necks or seams.
    for (const j of [0, rings.length-1]) {
      const [y,, ,z=0,x=0]=rings[j];
      const center=vertices.length/3;
      vertex(new Vector3(x,y,z),paint);
      for(let i=0;i<N;i++){
        const k=base+j*(N+1)+i;
        if(j===0)indices.push(center,k+1,k);
        else indices.push(center,k,k+1);
      }
    }
  }
  if(name==="head"){
    for(const side of [-1,1]){
      const v=cast[side<0?left:right]??cast[0], a=side<0?-Math.PI:0,b=side<0?0:Math.PI;
      const w=v.bulk*.02+ .105;
      // Profile from chin to cheekbones, orbit and forehead. A half-head can carry its own skin and hair.
      shell(v.skin,[[-.22,.075,.073,.016],[-.15,.078,.078,.012],[-.143,.065,.079,-.027],
        [-.115,w*.82,.111,-.013],[-.064,w*.99,.126,-.004],[-.025,w,.135,0],[.04,w*.99,.139,.005],
        [.104,w*.94,.128,.013],[.16,w*.63,.095,.019],[.18,.002,.002,.019]],a,b);
      oval(v.skin,side*.123,-.012,.007,.024,.048,.025,side*.14);
      oval(blend(v.skin,"#422d25",.22),side*.135,-.01,-.003,.01,.028,.013,side*.14);
      // Eye sockets, sclera, irises and upper lids, oriented toward the fighter's -Z forward axis.
      oval(blend(v.skin,"#442b26",.22),side*.057,.016,-.117,.045,.025,.020,side*.15);
      oval("#c9bfb0",side*.056,.018,-.134,.028,.010,.008,side*.06);
      oval(v.eyes,side*.055,.017,-.144,.010,.011,.004);
      oval("#18191a",side*.055,.018,-.148,.004,.006,.002);
      oval(v.hair,side*.056,.043,-.133,.032,.005,.007,-side*.13);
      // Brow, cheek and half of the nose; use the same centerline for either player's selection.
      oval(v.skin,side*.014,-.014,-.145,.021,.038,.027,side*.08);
      oval(v.skin,side*.025,-.037,-.139,.019,.014,.020);
      oval(blend(v.skin,"#743c38",.38),side*.025,-.078,-.119,.029,.007,.012,side*.02);
      oval(blend(v.skin,"#6c302c",.29),side*.021,-.086,-.119,.027,.006,.009);
      // Distinct hair silhouettes, from crew cut to cropped coils, hood and swept hair.
      if(v.style==="hood"){
        shell(v.dark,[[.002,.145,.145,.035],[.066,.155,.15,.034],[.148,.133,.122,.019],[.204,.061,.07,.015],[.215,.001,.001]],a,b);
        oval(v.cloth,side*.114,.051,-.024,.039,.132,.108,side*.12);
      }else{
        shell(v.hair,[[.064,w*1.05,.141,.018],[.105,w*1.04,.143,.013],[.156,w*.89,.119,.016],[.192,w*.43,.065,.01],[.20,.002,.002]],a,b);
        if(v.style==="runner"||v.style==="veteran"){
          for(let k=0;k<5;k++)oval(v.hair,side*(.025+k*.018),.142+k*.008,-.035,.027,.078,.102,side*.34,.35);
        }
        if(v.style==="acrobat") {
          oval(v.hair,side*.116,.079,.02,.037,.103,.094,side*.14);
          oval(v.hair,side*.105,-.012,.102,.032,.12,.042,side*.2);
        }
        if(v.style==="boxer"){
          for(let k=0;k<6;k++)oval(v.hair,side*(.02+k*.017),.162,-.035+(k%2)*.048,.031,.046,.054);
        }
        if(v.style==="guard")oval(v.hair,side*.085,.15,.017,.055,.049,.116,0,.2);
      }
      if(v.style==="veteran")oval(blend(v.hair,v.skin,.2),side*.063,-.107,-.058,.037,.038,.052,side*.25);
    }
  }
  if(name==="torso"){
    for(const side of [-1,1]){
      const v=cast[side<0?left:right]??cast[0],a=side<0?-Math.PI:0,b=side<0?0:Math.PI,k=v.bulk;
      shell(v.cloth,[[-.36,.176,.133],[-.26,.194,.143],[-.14,.204,.15],[-.01,.25*k,.178],
        [.12,.29*k,.174],[.205,.335*k,.147],[.25,.24*k,.116],[.31,.098,.101]],a,b);
      oval(v.skin,side*.049,.302,0,.062,.068,.097);
      oval(v.cloth,side*.282,.188,0,.156*k,.128,.127,side*.13);
      // Lapels, chest panels, seams and varied clothing for the individual cast.
      if(v.style==="guard"||v.style==="hood"){
        oval(v.dark,side*.16,.085,-.133,.122*k,.16,.044,side*.18);
        oval(v.dark,side*.145,.075,.133,.128*k,.169,.049,side*.13);
        oval(v.cloth,side*.15,.04,-.164,.105,.043,.019,side*.12);
      } else if(v.style==="boxer"){
        oval(v.skin,side*.12,.177,-.13,.103,.078,.051,side*.23);
        oval(v.dark,side*.237,.112,-.123,.025,.15,.021,side*.18);
      }else{
        oval(v.dark,side*.222,.075,-.135,.035,.135,.022,side*.33);
        oval(v.dark,side*.22,.065,.138,.038,.143,.022,-side*.3);
      }
      // Real-looking material folds along the waist and shoulder, not armor blocks.
      for(let z=0;z<3;z++)
        oval(blend(v.cloth,v.dark,.36),side*.12,-.19-z*.045,-.13,.068,.009,.014,side*.2);
      oval(side<0?"#265b96":"#a04448",side*.31,.19,-.057,.035,.069,.071,side*.4);
    }
    oval(team?"#d69d53":"#50979c",0,.035,-.183,.024,.044,.011);
  }
  if(name==="hips"){
    for(const side of [-1,1]){
      const v=cast[side<0?left:right]??cast[0];
      shell(v.dark,[[-.17,.14,.115],[-.09,.223,.151],[.02,.245,.164],[.13,.203,.137]],side<0?-Math.PI:0,side<0?0:Math.PI);
      oval(v.dark,side*.119,-.075,.056,.129,.126,.107);
    }
    shell("#343231",[[.065,.229,.163],[.113,.22,.155]]);
    oval("#867b6d",0,.086,-.161,.047,.026,.013);
  }
  if(name==="arm"){
    const bare=c.style==="boxer"||c.style==="acrobat", fabric=c.cloth,k=c.bulk;
    shell(bare?c.skin:fabric,[[-.25,.064,.065],[-.18,.083*k,.087],[-.06,.095*k,.101],[.065,.111*k,.114],[.19,.123*k,.13],[.23,.08,.087]]);
    oval(bare?c.skin:fabric,0,.146,0,.131*k,.122,.125);
    oval(bare?c.skin:blend(fabric,c.dark,.18),0,-.028,-.044,.091*k,.135,.073);
    if(!bare)for(let i=0;i<3;i++)oval(blend(fabric,c.dark,.28),0,-.10-i*.038,.06,.076,.012,.031);
    oval(stripe,s*.082,.135,-.013,.035,.052,.07,s*.22);
  }
  if(name==="elbow"){
    const longSleeve=c.style==="guard"||c.style==="hood"||c.style==="veteran";
    shell(longSleeve?c.cloth:c.skin,[[-.20,.052,.055],[-.12,.072,.073],[.027,.089*c.bulk,.091],[.13,.087,.091],[.19,.069,.075]]);
    if(c.style==="boxer"||longSleeve){
      shell(c.dark,[[-.20,.064,.067],[-.14,.073,.076],[-.092,.076,.079]]);
      shell(stripe,[[-.17,.074,.078],[-.142,.075,.078]]);
    }
    oval(longSleeve?c.cloth:c.skin,0,.145,.015,.078,.078,.078);
  }
  if(name==="hand"){
    const glove=c.style==="boxer"||c.style==="guard"||c.style==="hood";
    const paint=glove?c.dark:c.skin;
    oval(paint,0,.015,0,.089,.11,.076);
    for(let i=0;i<4;i++){
      const z=(i-1.5)*.038;
      oval(paint,-s*.025,-.062,z,.067,.044,.024);
      if(glove)oval(stripe,s*.043,-.038,z,.031,.027,.021);
    }
    oval(paint,-s*.066,.016,-.053,.031,.067,.029,s*.38);
  }
  if(name==="thigh"){
    shell(c.dark,[[-.24,.075,.077],[-.18,.095,.10],[-.05,.116*c.bulk,.125],[.11,.131*c.bulk,.142],[.19,.116,.135],[.235,.085,.085]]);
    oval(blend(c.dark,c.cloth,.33),s*.04,.004,-.064,.082,.161,.072,-s*.06);
    if(c.style==="guard"||c.style==="hood")oval(c.cloth,s*.091,.057,.006,.043,.097,.079,-s*.05);
    for(let i=0;i<2;i++)oval(blend(c.dark,"#b8aa98",.13),0,-.14+i*.035,-.089,.065,.01,.014);
  }
  if(name==="shin"){
    shell(c.dark,[[-.258,.062,.071],[-.13,.078,.088],[.032,.098*c.bulk,.114,.012],[.12,.096,.104],[.225,.078,.083]]);
    oval(c.dark,0,.166,0,.087,.08,.086);
    if(c.style==="guard"||c.style==="veteran")oval(c.cloth,0,.13,-.077,.078,.098,.044);
    else oval(blend(c.dark,c.cloth,.3),0,.03,-.062,.065,.16,.04);
    shell(stripe,[[-.161,.078,.083],[-.137,.079,.084]]);
  }
  if(name==="foot"){
    shell("#292927",[[-.079,.108,.19,-.052],[-.047,.109,.19,-.052],[-.018,.106,.184,-.052]]);
    oval(c.dark,0,.011,-.046,.103,.083,.188);
    oval(c.cloth,0,.065,.018,.094,.093,.112);
    oval("#323532",0,.028,-.170,.101,.048,.078);
    for(let i=0;i<4;i++)oval("#b4afa5",0,.068+i*.008,-.117+i*.029,.056,.008,.009);
  }
  const geo=new BufferGeometry();geo.setAttribute("position",new Float32BufferAttribute(vertices,3));
  geo.setAttribute("color",new Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
export const Anatomy=memo(function Anatomy({name,side,left,right,team}:{name:string;side:number;left:number;right:number;team:number}){
  const geometry=useMemo(()=>sculpt(name,side,left,right,team),[name,side,left,right,team]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow/>;
});

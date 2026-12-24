import { useMemo, useLayoutEffect, useRef } from "react";
import { CanvasTexture, Color, InstancedMesh, Object3D, RepeatWrapping, SRGBColorSpace } from "three";
import { arenaSize } from "../../shared/model";
type Item = { p: [number,number,number]; s: [number,number,number]; c: string };
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
function Instances({items, emissive = false}: {items: Item[]; emissive?: boolean}) {
  const ref = useRef<InstancedMesh>(null!);
  useLayoutEffect(() => {
    const ob = new Object3D();
    const color = new Color();
    items.forEach(({p,s,c}, i) => {
      ob.position.set(...p);ob.scale.set(...s);ob.updateMatrix();
      ref.current.setMatrixAt(i, ob.matrix);
      ref.current.setColorAt(i, color.set(c));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if(ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  },[items]);
  return <instancedMesh ref={ref} args={[undefined, undefined, items.length]} receiveShadow>
    <boxGeometry/><meshStandardMaterial roughness={.83} emissive={emissive ? "#dfb98f" : "#000000"} emissiveIntensity={emissive ? .22 : 0}/>
  </instancedMesh>;
}
export function StoneFloor({size}: {size: number[]}) {
  const map = useMemo(() => {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d")!;
    const random = rng(24);
    g.fillStyle = "#34383a";g.fillRect(0,0,512,512);
    for(let y=0;y<4;y++) for(let x=0;x<4;x++){
      const v=91+Math.floor(random()*21);g.fillStyle=`rgb(${v},${v-4},${v-9})`;
      g.fillRect(x*128+2,y*128+2,124,124);
    }
    for(let i=0;i<23000;i++){
      const x = random()*512,y=random()*512;g.fillStyle=random()>.5?"#ffffff0a":"#00000015";
      g.fillRect(x,y,1+random()*3,1+random()*2);
    }
    for(let i=0;i<36;i++){ const x=random()*512,y=random()*512;
      g.strokeStyle="#29292435";g.lineWidth=.5;g.beginPath();g.moveTo(x,y);g.lineTo(x+random()*14,y+random()*8);g.stroke();
    }
    const tex=new CanvasTexture(c);tex.colorSpace=SRGBColorSpace;tex.wrapS=tex.wrapT=RepeatWrapping;
    tex.repeat.set(size[0]/5.5,size[2]/5.5);tex.anisotropy=8;return tex;
  },[size[0],size[2]]);
  return <>
    <mesh scale={[size[0],size[1],size[2]]} receiveShadow>
      <boxGeometry/><meshStandardMaterial color="#79756b" roughness={.96}/></mesh>
    <mesh position-y={size[1]/2+.002} rotation-x={-Math.PI/2} receiveShadow>
      <planeGeometry args={[size[0],size[2]]}/><meshStandardMaterial map={map} roughness={.91}/>
    </mesh>
  </>;
}
/** Backdrop is deliberately non-colliding and sits outside the physical fighting ring. */
export function Environment({mode, level}: {mode: string; level: number}) {
  const size = arenaSize(mode), half = size / 2;
  const theme = mode === "Training" ? "yard" : mode==="Campaign" && level >= 6 ? "harbor" : "city";
  const {buildings, windows, details} = useMemo(()=>{
    const random=rng(theme==="city"? 254 : theme==="yard"? 432 : 693);
    const buildings:Item[]=[],windows:Item[]=[],details:Item[]=[];
    const add=(arr:Item[],p:Item["p"],s:Item["s"],c:string)=>arr.push({p,s,c});
    // Low concrete apron, retaining wall and service buildings frame all four viewing angles.
    for(const sign of [-1,1]){
      for(const axis of [0,1]){
        const side = (along:number,out:number,y:number):Item["p"] => axis===0?[along,y,sign*out]:[sign*out,y,along];
        for(let i=-2;i<=2;i++){
          const along=i*7.8, distance=17.5+random()*3, w=5.5+random()*2.2, h=theme==="yard"?3.5+random()*3:theme==="harbor"?5+random()*8:8+random()*15, depth=5+random()*3;
          const base=-3.5;
          add(buildings,side(along,distance,base+h/2),axis===0?[w,h,depth]:[depth,h,w],["#4e5558","#66645e","#4a5051","#666c68"][Math.floor(random()*4)]);
          add(details,side(along,distance,base+h+.15),axis===0?[w+.3,.3,depth+.3]:[depth+.3,.3,w+.3],"#303b40");
          // Regular window bays with inset frames and warm illuminated glass.
          const rows=Math.floor(h/2.1), cols=Math.floor(w/1.8);
          for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
            const a=along+(k-(cols-1)/2)*1.65, y=base+1.25+j*2.1;
            const p=side(a,distance-depth/2-.035,y);
            add(windows,p,axis===0?[1.02,1.03,.10]:[.10,1.03,1.02],random()>.55?"#d9ae76":"#314956");
          }
          if(theme==="city" && random()>.5)
            add(details,side(along+.9,distance,base+h+.7),[1.25,1.1,1.3],"#515c61");
        }
        for(let i=-2;i<=2;i++){
          const along=i*4.7;
          // Perimeter bollards, exterior lights, and metal pipe details.
          add(details,side(along,half+1.05,.75),[.2,1.5,.2],"#637078");
          add(windows,side(along,half+1.05,1.52),[.36,.16,.36],"#e8ce9d");
        }
      }
    }
    return {buildings,windows,details};
  },[theme,half]);
  const sky = theme==="harbor"?"#7599ab":theme==="yard"?"#b4bfbd":"#a9b7c2";
  return <>
    <color attach="background" args={[sky]}/>
    <fog attach="fog" args={[sky,24,84]}/>
    <mesh position={[0,-.43,0]} receiveShadow rotation-x={-Math.PI/2}>
      <planeGeometry args={[110,110]}/><meshStandardMaterial color="#4f5350" roughness={1}/>
    </mesh>
    <mesh position={[0,-.22,0]} receiveShadow><boxGeometry args={[size+2.8,.4,size+2.8]}/><meshStandardMaterial color="#77746c" roughness={.97}/></mesh>
    <Instances items={buildings}/><Instances items={details}/><Instances items={windows} emissive/>
    {/* Ground-level lane marking cues make the ring legible without a developer grid. */}
    {[-1,1].map(sign=><group key={sign}>
      {[0,Math.PI/2].map(rot=><group key={rot} rotation-y={rot}>
        <mesh rotation-x={-Math.PI/2} position={[0,.012,sign*(half-.55)]}>
          <planeGeometry args={[size-1.1,.06]}/><meshBasicMaterial color="#d9bc7a"/>
        </mesh>
      </group>)}
    </group>)}
    <mesh rotation-x={-Math.PI/2} position-y={.008}>
      <ringGeometry args={[2.84,2.92,80]}/><meshBasicMaterial color="#b9aa89" transparent opacity={.7}/>
    </mesh>
  </>;
}

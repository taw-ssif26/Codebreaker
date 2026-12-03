"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

function OrbitalCore(){
  const group=useRef<Group>(null);
  useFrame(({clock})=>{if(group.current)group.current.rotation.y=clock.getElapsedTime()*.12;});
  return <group ref={group}>
    <mesh><sphereGeometry args={[.88,28,22]}/><meshBasicMaterial color="#31dbff" wireframe transparent opacity={.28}/></mesh>
    <mesh rotation={[.35,.2,0]}><torusGeometry args={[1.05,.009,4,100]}/><meshBasicMaterial color="#7cf4ff" transparent opacity={.78}/></mesh>
    <mesh rotation={[1.15,-.4,.5]}><torusGeometry args={[1.18,.008,4,100]}/><meshBasicMaterial color="#bd79ff" transparent opacity={.66}/></mesh>
    <mesh><sphereGeometry args={[.11,12,12]}/><meshBasicMaterial color="#39e9ff"/></mesh>
  </group>;
}
export default function HoloGlobe(){
  return <div className="globe-box" role="img" aria-label="Holographic globe showing the NULL protocol status">
    <Canvas camera={{position:[0,0,3.15],fov:44}} dpr={[1,1.35]} gl={{alpha:true,antialias:false}}>
      <ambientLight intensity={1}/><OrbitalCore/>
    </Canvas>
    <div className="globe-css"><div className="globe-wire"><div className="globe-orbit"/></div></div>
  </div>;
}

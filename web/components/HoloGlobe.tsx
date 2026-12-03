"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Component, ReactNode, useEffect, useRef, useState } from "react";
import type { Group } from "three";

/**
 * WebGL is not universal: school Chromebooks with GPU blocklists, remote
 * desktops, and iframes with restrictive sandbox flags all fail to create a
 * context. THREE throws during render in that case, which would unmount the
 * whole dashboard, so support is detected first and a CSS globe is used
 * instead. The error boundary is a second safety net for driver crashes.
 */
function webglAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

const CssGlobe = () => (
  <div className="globe-css"><div className="globe-wire"><div className="globe-orbit" /></div></div>
);

class GlobeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <CssGlobe /> : this.props.children; }
}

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
  // Resolved after mount so server and client markup match.
  const [supported,setSupported]=useState<boolean|null>(null);
  useEffect(()=>setSupported(webglAvailable()),[]);

  return <div className="globe-box" role="img" aria-label="Holographic globe showing the NULL protocol status">
    {supported===true
      ? <GlobeBoundary>
          <Canvas camera={{position:[0,0,3.15],fov:44}} dpr={[1,1.35]} gl={{alpha:true,antialias:false,powerPreference:"low-power",failIfMajorPerformanceCaveat:false}}>
            <ambientLight intensity={1}/><OrbitalCore/>
          </Canvas>
        </GlobeBoundary>
      : <CssGlobe/>}
  </div>;
}

"use client";
import { Component, ReactNode, useState } from "react";
import { Canvas } from "@react-three/fiber";

function webglAvailable(){
  try{
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  }catch{ return false; }
}

const CssGlobe = () => (
  <div className="globe-css"><div className="globe-wire"><div className="globe-orbit"/></div></div>
);

class GlobeBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state = {failed:false};
  static getDerivedStateFromError(){ return {failed:true}; }
  render(){ return this.state.failed ? <CssGlobe/> : this.props.children; }
}

export default function HoloGlobe(){
  const [ok] = useState(webglAvailable);
  if(!ok) return <CssGlobe/>;
  return <GlobeBoundary><Canvas /* your existing props */ /></GlobeBoundary>;
}

export const parkingSpaces=[
    [1387.9,1663.2,-.036],[1388.1,1671.5,-.038],[1388.9,1681.8,-.028],
    [1388.6,1712.6,.014],[1389,1725.1,.02],
    [1440.5,1713.1,3.06],[1442,1726.4,3.05],[1439.1,1689.4,3.1],
    [803,1862.9,1.62],[816,1862.5,1.61],[872,1859.4,1.62],[889,1857.8,1.64],
    [954,1849.5,1.61],[994,1847.6,1.60],[1060,1847.7,1.6],[1120,1847.5,1.62],
    [823,1812.7,-1.52],[845,1810.8,-1.52],[935,1807.55,-1.53],[1171,1798.5,-1.52],
  ];

export function clipsParkedVehicle(x,z,mode) {
  for (const [px,pz,yaw] of parkingSpaces) {
    const dx=x-px,dz=z-pz;
    if(Math.abs(dx)>5 || Math.abs(dz)>5)continue;
    const across=Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw));
    const along=Math.abs(dx*Math.sin(yaw)+dz*Math.cos(yaw));
    const margin=mode===1?1.08:.24;
    if(across<.93+margin && along<2.25+margin)return true;
  }
  return false;
}

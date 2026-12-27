// The Threshold of Life v0.3: the same two-network model written again in JavaScript.
// It uses a different random generator and a different way of handling growth: the volume
// is updated every 0.05 time units (400 steps per division) instead of by thinning.
// The web page and check.mjs both use this file.
let s=[1,2,3,4].map(i=>(i*2654435761)>>>0);const rot=(x,k)=>(x<<k)|(x>>>(32-k));
export function R(){const r=Math.imul(rot(Math.imul(s[1],5),7),9)>>>0,t=s[1]<<9;s[2]^=s[0];s[3]^=s[1];s[1]^=s[2];s[0]^=s[3];s[2]^=t;s[3]=rot(s[3],11);return (r+.5)/4294967296}
export function life([a,b],{N,d,T,e,coop},rnd=R){
  const k=d-Math.LN2/T,steps=Math.round(T/.05),h=T/steps;
  for(let i=0;i<steps&&a+b>0;i++){const V=N*2**((i+.5)/steps);let left=h;
    for(;;){const x=a/V,y=b/V,f=Math.max(0,1-x-y);
      const w=[V*f*((coop?x*x:x)+e*y),V*f*((coop?y*y:y)+e*x),k*a,k*b],S=w[0]+w[1]+w[2]+w[3];
      left+=Math.log(rnd())/S;if(!(left>0))break;
      let u=rnd()*S,j=0;while(j<3&&u>=w[j])u-=w[j++];
      if(j===0)a++;else if(j===1)b++;else if(j===2)a--;else b--;}}
  return[a,b]}
export const cut=(n,rnd=R)=>n.map(v=>{let m=0;while(v-->0)if(rnd()<.5)m++;return m});

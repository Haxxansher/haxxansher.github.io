// Compares the JavaScript model with results.csv (from the C program). Run: node check.mjs
import {readFileSync} from 'node:fs';
import {life,cut,R} from './model.mjs';
const csv=readFileSync(new URL('./results.csv',import.meta.url),'utf8').trim().split('\n').map(l=>l.split(',')),h=csv.shift();
const z=(a,b,n,m)=>{const p=(a+b)/(n+m),s=Math.sqrt(p*(1-p)*(1/n+1/m));return s?(a/n-b/m)/s:0};let worst=0,count=0;
for(const[set,coop,d,N,M]of[['main',0,.12,20,2000],['main',0,.16,50,2000],['main',0,.20,50,2000],['main',0,.24,100,2000],['large',0,.23,2000,100],
 ['main',1,.12,20,2000],['main',1,.16,50,2000],['main',1,.20,50,2000],['main',1,.24,100,2000],['large',1,.23,2000,100]]){
 const p={N,d,T:20,e:.01,coop},q=coop?(1+Math.sqrt(1-4*d))/2:1-d,hi=Math.round(.95*q*N),lo=Math.round(.05*q*N),div=n=>cut(life(n,p));
 const same=n=>n[0]!==n[1]?n[0]>n[1]:R()<.5;let al=0,sm=0,n=0,ha=0,ca=0;
 for(let m=0;m<M;m++){let x=[hi,lo];for(let g=0;g<20;g++){x=div(x);if(g===4&&x[0]+x[1]){n++;let s=cut(x),c=x;for(let i=0;i<10;i++){s=div(s);c=div(c)}ha+=s[0]+s[1]>0;ca+=c[0]+c[1]>0}}
  if(x[0]+x[1]){al++;sm+=same(x)}}
 const c=csv.find(x=>x[0]===set&&x[1]===(coop?'cooperative':'simple')&&+x[2]===d&&+x[3]===N),g=k=>+c[h.indexOf(k)],L=g('lines');
 const zs=[z(al,g('alive_g20'),M,L),z(sm,g('same_g20'),al||1,g('alive_g20')||1),z(ha,g('halved_alive_g10'),n,g('tested')),z(ca,g('control_alive_g10'),n,g('tested'))];
 zs.forEach(v=>{count++;worst=Math.max(worst,Math.abs(v))});
 const pc=(a,b)=>(100*a/(b||1)).toFixed(1)+'%';
 console.log(coop?'cooperative':'simple','loss',d,'size',N,'| alive 20:',pc(al,M),pc(g('alive_g20'),L),'| same:',pc(sm,al),pc(g('same_g20'),g('alive_g20')),'| halved alive:',pc(ha,n),pc(g('halved_alive_g10'),g('tested')),'| control alive:',pc(ca,n),pc(g('control_alive_g10'),g('tested')),'| z',zs.map(v=>v.toFixed(1)).join(' '));}
console.log(`${count} comparisons, largest difference ${worst.toFixed(1)} standard errors`);

/* The Threshold of Life v0.3 - two competing self-sustaining networks, A and B,
 * inside compartments that grow and divide. Exact stochastic simulation.
 *
 * Compartment volume grows from N to 2N during one cycle of length T, then splits:
 * every molecule goes to the followed daughter with probability 1/2.
 *   a = nA/V, b = nB/V, food left = max(0, 1 - a - b)
 *   simple      rule: birth of A = V (a   + e b) food      (same for B, swapped)
 *   cooperative rule: birth of A = V (a^2 + e b) food
 *   loss of each molecule = d - ln2/T, so growth dilution plus decay adds up to d
 * The volume changes between events, so the rates do too. Thinning handles this exactly:
 * draw candidate events at an upper-bound rate over a short window, then accept each one
 * with probability (true rate at that moment) / (bound).
 *
 * Recovery test: let every line settle for 5 divisions, then copy it. One copy loses half
 * its molecules at random, the other is left alone. Compare them at the same later times.
 *
 * Build: gcc -O3 -fopenmp two_networks.c -o two_networks -lm     Run: ./two_networks > results.csv
 */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <stdint.h>
typedef struct{uint64_t s;}Rng;
static double U(Rng*r){r->s^=r->s<<13;r->s^=r->s>>7;r->s^=r->s<<17;return ((r->s>>11)+0.5)*0x1.0p-53;}
typedef struct{const char*set;int coop;double d,N,T,e;int M;}P;
static void births(const P*p,int x,int y,double V,double*A,double*B){
  double f=1-(x+y)/V; if(f<0)f=0;
  *A=((p->coop?(double)x*x/V:x)+p->e*y)*f; *B=((p->coop?(double)y*y/V:y)+p->e*x)*f; }
static void cycle(Rng*r,const P*p,int*A,int*B){
  double t=0,k=p->d-log(2)/p->T,w=p->T/100; int x=*A,y=*B;
  while(x+y>0&&t<p->T){
    double end=fmin(t+w,p->T),V0=p->N*exp2(t/p->T),V1=p->N*exp2(end/p->T);
    double f=1-(x+y)/V1; if(f<0)f=0;               /* food is largest at the end of the window */
    double bA=((p->coop?(double)x*x/V0:x)+p->e*y)*f, bB=((p->coop?(double)y*y/V0:y)+p->e*x)*f;
    double R=bA+bB+k*(x+y); double dt=-log(U(r))/R;
    if(t+dt>=end){t=end;continue;}
    t+=dt; double a,b; births(p,x,y,p->N*exp2(t/p->T),&a,&b);
    double u=U(r)*R;
    if((u-=a)<0)x++; else if((u-=b)<0)y++; else if((u-=k*x)<0)x--; else if((u-=k*y)<0)y--; /* else: rejected */
  }
  *A=x;*B=y; }
static int half(Rng*r,int n){int m=0;for(int i=0;i<n;i++)m+=U(r)<.5;return m;}
static void divide(Rng*r,const P*p,int*a,int*b){cycle(r,p,a,b);*a=half(r,*a);*b=half(r,*b);}
static int keeps(Rng*r,int a,int b,int startA){return a!=b?((a>b)==startA):(U(r)<.5);}
static void run(const P*p,uint64_t seed,char*out){
  Rng q={seed}; Rng*r=&q; for(int i=0;i<20;i++)U(r);
  int G[]={1,5,10,20,50},alive[5]={0},same[5]={0};
  double lev=p->coop?(1+sqrt(1-4*p->d))/2:1-p->d; int hi=lround(.95*lev*p->N),lo=lround(.05*lev*p->N);
  for(int m=0;m<p->M;m++){int A=m&1,a=A?hi:lo,b=A?lo:hi;
    for(int g=1;g<=50;g++){divide(r,p,&a,&b);
      for(int j=0;j<5;j++)if(G[j]==g&&a+b>0){alive[j]++;same[j]+=keeps(r,a,b,A);}}}
  int*tot=malloc(sizeof(int)*p->M*2),n=0,sal=0,cal=0,ssame=0,csame=0; double mean=0;int c=0;
  for(int m=0;m<p->M;m++){int A=m&1,a=A?hi:lo,b=A?lo:hi; for(int g=0;g<5;g++)divide(r,p,&a,&b);
    if(a+b==0)continue;
    int sa=half(r,a),sb=half(r,b);
    for(int g=1;g<=10;g++){divide(r,p,&a,&b);divide(r,p,&sa,&sb);
      if(g==2){tot[2*n]=sa+sb;tot[2*n+1]=a+b;if(a+b>0){mean+=a+b;c++;}}}
    n++; if(sa+sb>0){sal++;ssame+=keeps(r,sa,sb,A);} if(a+b>0){cal++;csame+=keeps(r,a,b,A);} }
  mean=c?mean/c:1; int sb2=0,cb2=0; for(int i=0;i<n;i++){sb2+=tot[2*i]>=.75*mean&&tot[2*i]>0;cb2+=tot[2*i+1]>=.75*mean&&tot[2*i+1]>0;} free(tot);
  int l=sprintf(out,"%s,%s,%.3f,%.0f,%.0f,%.3f,%d",p->set,p->coop?"cooperative":"simple",p->d,p->N,p->T,p->e,p->M);
  for(int j=0;j<5;j++)l+=sprintf(out+l,",%d,%d",alive[j],same[j]);
  sprintf(out+l,",%d,%d,%d,%d,%d,%d,%d\n",n,sb2,cb2,sal,ssame,cal,csame);
}
int main(int argc,char**argv){
  uint64_t seed=argc>1?strtoull(argv[1],0,10):1; static P p[99]; int n=0;
  double Ns[]={20,50,100,200},ds[]={.12,.16,.20,.24},Ts[]={10,20,40},es[]={0,.005,.02,.05};
  for(int r=0;r<2;r++){
    for(int i=0;i<4;i++)for(int j=0;j<4;j++)p[n++]=(P){"main",r,ds[i],Ns[j],20,.01,2000};
    for(int i=0;i<3;i++)p[n++]=(P){"cycle_length",r,.16,50,Ts[i],.01,2000};
    for(int i=0;i<4;i++)p[n++]=(P){"cross_production",r,.16,50,20,es[i],2000};
    for(int i=0;i<3;i++)p[n++]=(P){"large",r,(double[]){.20,.23,.24}[i],2000,20,.01,400}; }
  static char out[99][400];
  #pragma omp parallel for schedule(dynamic)
  for(int i=n-1;i>=0;i--)run(&p[i],(seed*1000003ULL+i+1)*0x9E3779B97F4A7C15ULL,out[i]);
  printf("set,rule,loss,N,T,cross,lines,alive_g1,same_g1,alive_g5,same_g5,alive_g10,same_g10,alive_g20,same_g20,alive_g50,same_g50,"
         "tested,halved_back_g2,control_back_g2,halved_alive_g10,halved_same_g10,control_alive_g10,control_same_g10\n");
  for(int i=0;i<n;i++)fputs(out[i],stdout);
}

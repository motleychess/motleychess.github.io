// Hidden army puzzles. ./sundays <pieces e.g. qrnn> <how many> <seed>
// Keeps only puzzles where, at every step, some closed square is provably empty until one arrangement is left.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef unsigned char u8;
static unsigned long long S;static double R(){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>11)/9007199254740992.0;}
static int O[8][2]={{1,0},{-1,0},{0,1},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}},J[8][2]={{1,2},{2,1},{-1,2},{-2,1},{1,-2},{2,-1},{-1,-2},{-2,-1}};
static void clue(const char*t,const u8*p,int n,u8*c){char b[36]={0};memset(c,0,36);for(int i=0;i<n;i++)b[p[i]]=1;
 for(int i=0;i<n;i++){int x=p[i]%6,y=p[i]/6;for(int k=0;k<8;k++){if(t[i]=='r'&&k>3)continue;if(t[i]=='b'&&k<4)continue;int one=t[i]=='n'||t[i]=='k';int dx=t[i]=='n'?J[k][0]:O[k][0],dy=t[i]=='n'?J[k][1]:O[k][1];
  for(int s=1;s<6;s++){int X=x+dx*s,Y=y+dy*s;if(X<0||Y<0||X>5||Y>5)break;c[Y*6+X]++;if(one||b[Y*6+X])break;}}}
 for(int i=0;i<n;i++)c[p[i]]=99;}
int main(int a,char**v){const char*t=v[1];int n=strlen(t),want=atoi(v[2]);S=atoll(v[3])*2654435761ULL+1;long cap=0;u8 p[4]={0};
 long tot=1;for(int i=0;i<n;i++)tot*=36;u8*T=malloc(1500000L*36),*Q=malloc(1500000L*4);
 for(long c=0;c<tot;c++){long q=c;int ok=1;for(int i=0;i<n;i++){p[i]=q%36;q/=36;for(int j=0;j<i;j++)if(p[j]==p[i]||(t[j]==t[i]&&p[j]>p[i]))ok=0;if(!ok)break;}if(!ok)continue;clue(t,p,n,T+cap*36);memcpy(Q+cap*4,p,4);cap++;}
 int*L=malloc(cap*4),*M=malloc(cap*4);long tries=0;int got=0;
 while(got<want){tries++;long sol=R()*cap;u8*s=T+sol*36;int open[4],k=0,sum=0;char o[36]={0};while(k<4){int q=R()*36;if(s[q]==99||o[q])continue;o[q]=1;open[k++]=q;sum+=s[q];}
  if(sum<2)continue;long m=0;for(long i=0;i<cap;i++){u8*c=T+i*36;int ok=1;for(int j=0;j<4;j++)if(c[open[j]]!=s[open[j]]){ok=0;break;}if(ok)L[m++]=i;}
  long first=m;int looks=0,safe0=0,fail=0,tight=99;while(m>1){int best=-1,cnt=0;double bc=1e30;for(int q=0;q<36;q++){if(o[q]||s[q]==99)continue;long h[12]={0};int ok=1;for(long i=0;i<m;i++){u8 z=T[L[i]*36L+q];if(z==99){ok=0;break;}h[z]++;}if(!ok)continue;cnt++;double e=0;for(int z=0;z<12;z++)e+=(double)h[z]*h[z];if(e<bc){bc=e;best=q;}}
   if(!looks)safe0=cnt;if(cnt<tight)tight=cnt;if(best<0){fail=1;break;}o[best]=1;looks++;long w=0;for(long i=0;i<m;i++)if(T[L[i]*36L+best]==s[best])M[w++]=L[i];int*x=L;L=M;M=x;m=w;}
  if(fail||looks<4||looks>9)continue;got++;printf("%s %d,%d,%d,%d %d,%d,%d,%d %d %d %d %ld\n",t,Q[sol*4],Q[sol*4+1],n>2?Q[sol*4+2]:-1,n>3?Q[sol*4+3]:-1,open[0],open[1],open[2],open[3],looks,safe0,tight,first);}
 fprintf(stderr,"%s: %ld arrangements, %ld tries, %d kept\n",t,cap,tries,got);}

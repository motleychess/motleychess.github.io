#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
typedef char B[64];
static unsigned long long S=20270101;static double R(){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>11)/9007199254740992.0;}
static int O[8][2]={{1,0},{-1,0},{0,1},{0,-1},{1,1},{1,-1},{-1,1},{-1,-1}},J[8][2]={{1,2},{2,1},{-1,2},{-2,1},{1,-2},{2,-1},{-1,-2},{-2,-1}};
#define W(p) ((p)<'a')
static int att(B b,int sq,int w){int x=sq%8,y=sq/8;for(int k=0;k<8;k++){int X=x+J[k][0],Y=y+J[k][1];if(X>=0&&Y>=0&&X<8&&Y<8&&b[Y*8+X]==(w?'N':'n'))return 1;}
 for(int k=0;k<8;k++)for(int s=1;s<8;s++){int X=x+O[k][0]*s,Y=y+O[k][1]*s;if(X<0||Y<0||X>7||Y>7)break;char p=b[Y*8+X];if(p=='.')continue;if(W(p)==w){char t=tolower(p);if(t=='q'||(t=='r'&&k<4)||(t=='b'&&k>3)||(t=='k'&&s==1))return 1;if(t=='p'&&s==1&&k>3&&(w?O[k][1]==1:O[k][1]==-1))return 1;}break;}return 0;}
static int chk(B b,int w){char*k=memchr(b,w?'K':'k',64);return att(b,k-b,!w);}
static void ap(B n,B b,int f,int t){memcpy(n,b,64);char p=b[f];if(p=='P'&&t<8)p='Q';if(p=='p'&&t>55)p='q';n[t]=p;n[f]='.';}
static int gen(B b,int w,int m[][2]){int c=0;B n;
#define ADD(T) {ap(n,b,i,T);if(!chk(n,w)){m[c][0]=i;m[c++][1]=T;}}
 for(int i=0;i<64;i++){char p=b[i];if(p=='.'||W(p)!=w)continue;int x=i%8,y=i/8;char t=tolower(p);
 if(t=='p'){int d=w?-1:1;if(y+d<0||y+d>7)continue;if(b[i+8*d]=='.'){ADD(i+8*d);if(y==(w?6:1)&&b[i+16*d]=='.')ADD(i+16*d);}
  for(int s=-1;s<2;s+=2)if(x+s>=0&&x+s<8){char q=b[i+8*d+s];if(q!='.'&&W(q)!=w)ADD(i+8*d+s);}continue;}
 for(int k=0;k<8;k++){if(t=='r'&&k>3)continue;if(t=='b'&&k<4)continue;for(int s=1;s<8;s++){int X=x+(t=='n'?J[k][0]:O[k][0])*s,Y=y+(t=='n'?J[k][1]:O[k][1])*s;if(X<0||Y<0||X>7||Y>7)break;char q=b[Y*8+X];if(q!='.'&&W(q)==w)break;ADD(Y*8+X);if(q!='.'||t=='n'||t=='k')break;}}}
 return c;}
static int m1(B b){int m[400][2],c=gen(b,1,m);B n;int z[400][2];for(int i=0;i<c;i++){ap(n,b,m[i][0],m[i][1]);if(chk(n,0)&&!gen(n,0,z))return 1;}return 0;}
static int m2(B b,int*f,int*t,int*lines){int m[400][2],c=gen(b,1,m),hits=0;B n,q;for(int i=0;i<c;i++){ap(n,b,m[i][0],m[i][1]);int r[400][2],k=gen(n,0,r),ok=k>0;for(int j=0;ok&&j<k;j++){ap(q,n,r[j][0],r[j][1]);ok=m1(q);}if(ok){if(++hits>1)return 2;*f=m[i][0];*t=m[i][1];*lines=k;}}return hits;}
static int V(char p){switch(tolower(p)){case'p':return 1;case'n':case'b':return 3;case'r':return 5;case'q':return 9;}return 0;}
int main(int a,char**v){int want=atoi(v[1]),got=0;long games=0,tested=0,multi=0;const char*st="nbprq";double wt[5]={1,1,.5,1.1,1.6};
 while(got<want){games++;B b;memset(b,'.',64);char star=st[games%5];double hot=.25+R()*.4,rich=R();
 for(int i=0;i<16;i++){char p=R()<hot?star:"ppppnnbbrrq"[(int)(R()*11)];b[48+i]=toupper(p);b[i]=R()<rich?"nbrrq"[(int)(R()*5)]:"ppppnb"[(int)(R()*6)];}b[60]='K';b[4]='k';
 for(int ply=0;ply<90;ply++){int w=ply%2==0,m[400][2],c=gen(b,w,m);if(!c)break;
  if(w&&ply>=12){tested++;int f,t,l;if(!m1(b)){int h=m2(b,&f,&t,&l);if(h==2)multi++;if(h==1&&l>=2){int n[5]={0},tot=0,me=0,th=0;for(int i=0;i<64;i++){if(b[i]=='.')continue;tot++;if(W(b[i]))me+=V(b[i]);else th+=V(b[i]);for(int k=0;k<5;k++)if(b[i]==toupper(st[k]))n[k]++;}
    int s=0;for(int k=1;k<5;k++)if(n[k]*wt[k]>n[s]*wt[s])s=k;int mn=st[s]=='p'?4:st[s]=='q'?2:3;if(n[s]>=mn){B q;ap(q,b,f,t);int ck=chk(q,0),cap=b[t]!='.';printf("%.64s %d %d %c %d %d %d %d %d %d %d\n",b,f,t,st[s],n[s],ck,cap,l,tot,me,th);got++;break;}}}}
  int bi=0;double hi=-1e9;for(int i=0;i<c;i++){B n;ap(n,b,m[i][0],m[i][1]);double sc=V(b[m[i][1]])*10+R()*14-(att(n,m[i][1],!w)?V(b[m[i][0]])*9:0);if(sc>hi){hi=sc;bi=i;}}B n;ap(n,b,m[bi][0],m[bi][1]);memcpy(b,n,64);}}
 fprintf(stderr,"games %ld positions %ld multi %ld kept %d\n",games,tested,multi,got);}

// Freestanding C++: no runtime or heap required.
constexpr int N=160;
float h[N*N],v[N*N],player[6]={0,0,0,0,0,0};
unsigned char surface[N*N];
float clamp(float x,float a,float b){return x<a?a:x>b?b:x;}
extern "C" {
float* state(){return player;}
void move(float dt,float dx,float dz,float ground,int sprint,int jump){
 auto &[x,y,z,vy,wet,impact]=player;
 wet=clamp(-ground/1.55f,0,1);
 float speed=(sprint?6.2f:3.5f)*(1-.43f*wet);
 x=clamp(x+dx*speed*dt,-56,56);z=clamp(z+dz*speed*dt,-105,24);
 float floor=ground< -1.2f?-1.2f:ground;
 if(jump && y<=floor+.02f)vy=5.6f;
 vy-=16*dt; float last=y;y+=vy*dt;
 impact=last>0&&y<=0?-vy:0;
 if(y<=floor){y=floor;vy=0;}
}
void disturb(float x,float z,float power){
 for(int j=-5;j<=5;j++)for(int i=-5;i<=5;i++){
 int a=(int)(x*10+1600)+i,b=(int)(z*10+1600)+j;
 float k=1-(i*i+j*j)/26.f;
 if(k>0)v[(b%N)*N+a%N]+=power*k*k;
 }
}
unsigned char* wave(float x,float z){
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){
 int k=j*N+i;
 float lap=h[j*N+(i+1)%N]+h[j*N+(i+N-1)%N]+h[(k+N)%(N*N)]+h[(k+N*N-N)%(N*N)]-4*h[k];
 v[k]=(v[k]+.34f*lap-.012f*h[k])*.976f;
 }
 for(int k=0;k<N*N;k++){
 int a=(k%N-int(x*10)+1680)%N-80,b=(k/N-int(z*10)+1680)%N-80;
 if(a*a+b*b>5400)v[k]=h[k]=0;
 h[k]+=v[k];surface[k]=(unsigned char)clamp(128+h[k]*100,0,255);
 }return surface;
}
}

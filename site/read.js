/* 認印刷發票號碼用的兩個步驟：先把影像整理乾淨，再從文字找出號碼和月份 */
/* 取紅綠藍最暗的一個，紅字藍字都會變黑；再除以附近的底色，去掉陰影和紙色 */
const clean=(c,x)=>{
  const w=c.width,h=c.height,im=x.getImageData(0,0,w,h),d=im.data,n=w*h,g=new Float32Array(n);
  for(let i=0,p=0;i<n;i++,p+=4)g[i]=Math.min(d[p],d[p+1],d[p+2]);
  // 底色：每 16 點一格取較亮的值，再平滑
  const B=16,gw=Math.ceil(w/B),gh=Math.ceil(h/B),m=new Float32Array(gw*gh);
  const buf=[];
  for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
    buf.length=0;
    for(let y=gy*B;y<Math.min(h,gy*B+B);y+=2)for(let q=gx*B;q<Math.min(w,gx*B+B);q+=2)buf.push(g[y*w+q]);
    buf.sort((a,b)=>a-b);m[gy*gw+gx]=buf[Math.floor(buf.length*.8)]||1;
  }
  const s=new Float32Array(gw*gh);
  for(let y=0;y<gh;y++)for(let q=0;q<gw;q++){
    let a=0,k=0,t=0;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const Y=y+j,X=q+i;if(Y>=0&&Y<gh&&X>=0&&X<gw)t=Math.max(t,m[Y*gw+X])}
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const Y=y+j,X=q+i;if(Y>=0&&Y<gh&&X>=0&&X<gw&&m[Y*gw+X]>t*.6){a+=m[Y*gw+X];k++}}
    s[y*gw+q]=k?a/k:t;
  }
  for(let y=0,i=0,p=0;y<h;y++){
    const fy=Math.max(0,Math.min(gh-1,(y+.5)/B-.5)),y0=Math.floor(fy),y1=Math.min(gh-1,y0+1),ty=fy-y0;
    for(let q=0;q<w;q++,i++,p+=4){
      const fx=Math.max(0,Math.min(gw-1,(q+.5)/B-.5)),x0=Math.floor(fx),x1=Math.min(gw-1,x0+1),tx=fx-x0;
      const b=(s[y0*gw+x0]*(1-tx)+s[y0*gw+x1]*tx)*(1-ty)+(s[y1*gw+x0]*(1-tx)+s[y1*gw+x1]*tx)*ty;
      const v=(g[i]/Math.max(8,b)-.35)/.55*255;
      d[p]=d[p+1]=d[p+2]=v<0?0:v>255?255:v;d[p+3]=255;
    }
  }
  x.putImageData(im,0,0);
};
/* 從文字找「兩個英文字母＋8 個數字」，月份從日期或「115年9-10月」判斷；互相矛盾就當作沒讀到 */
const LOOK={O:'0',Q:'0',D:'0',I:'1',L:'1',Z:'2',S:'5',B:'8'};
const textOf=(raw,now=new Date())=>{
  const x='\n'+raw.toUpperCase().replace(/[ \t]/g,'');
  let hit=null;
  const y=now.getFullYear()-1911;
  for(const m of x.matchAll(/([A-Z]{2})[-.]?([0-9OQDILZSB]{8})(?![0-9])/g)){
    const n=m[2].replace(/[A-Z]/g,c=>LOOK[c]);
    let fix=m[2].replace(/[0-9]/g,'').length;
    // 「中華民國115年7-8月」有時會被讀成一串像號碼的字，不能當成發票號碼
    if(n.startsWith(y)||n.startsWith(y-1)){if(/[A-Z0-9]/.test(x[m.index-1]))continue;fix+=1}
    else if(/[A-Z0-9]/.test(x[m.index-1]))fix+=.5; // 前面還黏著別的字，可信度打折
    if(/TE[LI1]?$/.test(x.slice(Math.max(0,m.index-2),m.index+2)))continue; // 電話
    if(fix<=1&&(!hit||fix<hit.fix))hit={no:m[1]+'-'+n,n,fix};
  }
  if(!hit)return null;
  const top=now.getFullYear()-1911,good=(y,m)=>(y===top||y===top-1)&&m>=1&&m<=12&&(y<top||m<=now.getMonth()+1);
  const ids=new Set(),add=(y,m)=>{if(good(y,m))ids.add(y*100+m-(m%2?0:1))};
  for(const m of x.matchAll(/20(\d\d)[-\/.](\d\d)[-\/.]([0-3]\d)/g))add(2000+ +m[1]-1911,+m[2]);
  for(const m of x.matchAll(/(?:^|[^\d])(1[1-9]\d)[-\/.](\d\d)[-\/.]([0-3]\d)/g))add(+m[1],+m[2]);
  if(!ids.size)for(const m of x.matchAll(/(1[1-9]\d)[^\n]{0,2}?(0?[13579]|11)[^\d\n]{1,2}(0?[2468]|1[02])(?!\d)/g))if(+m[3]===+m[2]+1)add(+m[1],+m[2]);
  return{no:hit.no,n:hit.n,w:hit.fix?.5:1,id:ids.size===1?[...ids][0]:0};
};

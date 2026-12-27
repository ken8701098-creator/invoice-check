/* 認印刷發票號碼用的兩個步驟：先把影像整理乾淨，再從文字找出號碼和月份 */
/* 取紅綠藍最暗的一個，紅字藍字都會變黑；再除以附近的底色，去掉陰影和紙色 */
const clean=(c,x,lo=.35,hi=.9)=>{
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
      const v=(g[i]/Math.max(8,b)-lo)/(hi-lo)*255;
      d[p]=d[p+1]=d[p+2]=v<0?0:v>255?255:v;d[p+3]=255;
    }
  }
  x.putImageData(im,0,0);
};
/* 字軌（前兩個英文字母）對應期別：照 A～Z 順序、跳過 I 和 O，115、116 年每期連續 51 組。
   116 年度起點依公告為 JG LK NN QR SU UX；115 年度依同樣規則往前推，並用財政部公布的中獎字軌核對過。
   每年底公告新年度後要更新 TRACK_END；超出範圍就不用字軌判斷，只看印刷的月份 */
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ',TRACK_JG=198,TRACK_END=11611;
const track=(ab,now=new Date())=>{
  const a=ABC.indexOf(ab[0]),b=ABC.indexOf(ab[1]);
  if(a<0||b<0)return 0;
  const at=a*24+b,top=(now.getFullYear()-1911)*100+now.getMonth()+1;
  for(const y of [116,115])for(let i=5;i>=0;i--){ // 由新到舊，跨年重複時取最近一期
    const id=y*100+i*2+1,s=TRACK_JG+((y-116)*6+i)*51;
    if(id<=top&&id<=TRACK_END&&(((at-s)%576)+576)%576<51)return id;
  }
  return 0;
};
/* 印刷的月份優先；字軌一致就更確定，只有字軌時可信度減半（英文字母也可能讀錯） */
const settle=(ab,id,now)=>{const k=ab?track(ab,now):0;return id?{id,iw:k===id?2:1}:k?{id:k,iw:.5}:{id:0,iw:0}};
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
  return{no:hit.no,n:hit.n,w:hit.fix?.5:1,...(ids.size>1?{id:0,iw:0}:settle(hit.no.slice(0,2),[...ids][0]||0,now))};
};

/* 傳統收銀機發票：字母和月份是很淡的綠字，數字是深色、間隔很開。
   先在整理過的畫面找「8 個高度一致、等距的深色字」（前面多兩個字母也可以），再單獨細讀 */
const rowOf=(c,x)=>{
  const w=c.width,h=c.height,d=x.getImageData(0,0,w,h).data,on=new Uint8Array(w*h),st=new Int32Array(w*h),box=[];
  for(let i=0;i<w*h;i++)on[i]=d[i*4]<110?1:0;
  for(let i=0;i<w*h;i++){
    if(!on[i])continue;
    let n=0,x0=w,x1=0,y0=h,y1=0,a=0;st[n++]=i;on[i]=0;
    while(n){
      const k=st[--n],X=k%w,Y=(k-X)/w;a++;
      if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;
      for(let j=-1;j<=1;j++)for(let q=-1;q<=1;q++){const U=X+q,V=Y+j;if(U>=0&&U<w&&V>=0&&V<h&&on[V*w+U]){on[V*w+U]=0;st[n++]=V*w+U}}
    }
    const H=y1-y0+1,W=x1-x0+1;
    if(H>=w*.022&&H<=w*.16&&W<=H*1.15&&W>=H*.08&&a>=H*W*.12)box.push({x:(x0+x1)/2,y:(y0+y1)/2,x0,x1,H});
  }
  if(box.length>1500)return null;
  box.sort((a,b)=>a.x-b.x);
  let best=null;
  for(const s of box){
    const line=[s];let p=s;
    for(const b of box){
      if(b.x<=p.x+p.H*.25||Math.abs(b.H-s.H)>s.H*.2)continue;
      if(b.x-p.x>s.H*1.75)break;
      if(Math.abs(b.y-p.y)<s.H*.24){line.push(b);p=b}
    }
    // 起點左邊還有同樣大小的字，就不是真正的開頭
    if(box.some(b=>b!==s&&b.x<s.x&&s.x-b.x<s.H*1.75&&Math.abs(b.y-s.y)<s.H*.24&&Math.abs(b.H-s.H)<=s.H*.2))continue;
    if(line.length!==8&&line.length!==10)continue;
    const e=line.slice(-8),g=e.slice(1).map((b,i)=>b.x-e[i].x);
    if(Math.max(...g)>Math.min(...g)*1.6)continue;
    if(!best||s.H>best.H)best={H:s.H,a:e[0],z:e[7],gap:(e[7].x-e[0].x)/7};
  }
  return best;
};
const cut=document.createElement('canvas'),ct=cut.getContext('2d',{willReadFrequently:true});
/* 以第一個數字為原點、沿著那排字的方向，切出一塊並轉正；單位是字高 */
const crop=(src,o,x0,x1,y0,y1,px)=>{
  const k=px/o.H,ang=Math.atan2(o.z.y-o.a.y,o.z.x-o.a.x);
  cut.width=Math.round((x1-x0)*px);cut.height=Math.round((y1-y0)*px);
  ct.fillStyle='#fff';ct.fillRect(0,0,cut.width,cut.height);
  ct.translate(-x0*px,-y0*px);ct.scale(k,k);ct.rotate(-ang);ct.translate(-o.a.x,-o.a.y);ct.drawImage(src,0,0);ct.setTransform(1,0,0,1,0,0);
};
const readRow=async(raw,o,ocr,now=new Date())=>{
  const g=o.gap/o.H,end=7*g;
  crop(raw,o,-.7*g,end+.7*g,-.85,.85,60);clean(cut,ct);
  const n=(await ocr(cut,'7','0123456789')).replace(/\D/g,'');
  if(n.length!==8||/^20[23]\d[01]\d[0-3]\d$/.test(n))return null;
  crop(raw,o,-3.1*Math.max(g,.8),-.5*Math.min(g,1)-.02,-.8,.8,60);clean(cut,ct,.8,.96);
  const m=/([A-Z]{2})$/.exec((await ocr(cut,'7','ABCDEFGHIJKLMNOPQRSTUVWXYZ')).replace(/[^A-Z]/g,''));
  // 月份：先看上方的「中華民國115年11-12月份」，沒有再看下方淡淡的大字
  const y=now.getFullYear()-1911;let id=0;
  // 「月份」兩個字常被讀成數字，所以只看橫線兩邊是不是連號的月份
  const pair=s=>{
    for(const q of s.matchAll(/(\d{1,8})-+(\d{1,8})/g))for(const mo of [11,9,7,5,3,1])
      if(q[1].endsWith(mo)&&(q[2].startsWith(mo+1)||q[2].startsWith('0'+(mo+1))))return mo;
    return 0;
  };
  const see=async(x0,a,b,lo,hi,mode)=>{crop(raw,o,x0,end+1.4*g,a,b,56);clean(cut,ct,lo,hi);return pair((await ocr(cut,mode,'0123456789-')).replace(/ /g,''))};
  for(const v of [[3.9,-4.9,-3.6,.86,.97,'7'],[3.9,-4.9,-3.6,.8,.96,'6'],[2,-5,-3.4,.84,.99,'6'],[-1.6*g,.45,2.1,.8,.96,'11']]){
    const mo=await see(...v);
    if(mo){id=(mo>now.getMonth()+1?y-1:y)*100+mo;break}
  }
  if(!m&&!id)return null; // 只有 8 個數字，可能是統一編號，不能當發票號碼
  return{no:(m?m[1]+'-':'')+n,n,w:m?1:.5,...settle(m&&m[1],id,now)};
};

/* 整理畫面 → 先找傳統發票那排數字 → 不夠再讀整塊文字，兩邊互相補 */
const look=async(c,x,mode,ocr,now=new Date())=>{
  const raw=look.raw||(look.raw=document.createElement('canvas'));
  raw.width=c.width;raw.height=c.height;raw.getContext('2d').drawImage(c,0,0);
  clean(c,x);
  const o=rowOf(c,x),a=o?await readRow(raw,o,ocr,now):null;
  if(a&&a.iw>=1)return a;
  const b=textOf(await ocr(c,mode,'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/.'),now);
  if(a&&b&&a.n===b.n)return{...a,no:b.w===1?b.no:a.no,w:1,...(b.iw>a.iw?{id:b.id,iw:b.iw}:{})};
  return a&&(a.w>=1||!b)?a:b;
};

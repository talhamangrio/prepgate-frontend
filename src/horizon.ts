// A procedural night sky. Static detail is cached, with only the light,
// wave crests and a handful of stars redrawn while the scene is visible.
export function horizon(canvas:HTMLCanvasElement) {
  const host=canvas.parentElement!;
  const ctx=canvas.getContext('2d')!;
  const sky=document.createElement('canvas'),s=sky.getContext('2d')!;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let w=0,h=0,x=0,y=0,unit=1,visible=false,raf=0,prev=0,dx=0,dy=0,tx=0,ty=0;
  let seed=1;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const glow=(c:CanvasRenderingContext2D,a:number,b:number,r:number,color:string)=>{
    const g=c.createRadialGradient(a,b,0,a,b,r);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    c.fillStyle=g;c.fillRect(a-r,b-r,2*r,2*r)
  };
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
    const d=Math.min(devicePixelRatio,1.7);
    canvas.width=sky.width=Math.ceil(w*d);canvas.height=sky.height=Math.ceil(h*d);
    s.scale(d,d);ctx.scale(d,d);
    const mobile=w<740||h>w;
    unit=mobile?Math.min(.72,w/585):Math.min(h/560,w/1160);
    x=mobile?w*.50:w*.748;y=mobile?h-68*unit:h*.753;
    seed=932;
    s.fillStyle='#070e29';s.fillRect(0,0,w,h);
    glow(s,x,y,675*unit,'#163fcf');
    glow(s,x,y,390*unit,'#407fff');
    glow(s,x,y-70*unit,200*unit,'#a4caff');
    for(let i=0;i<w*h/370;i++){
      const a=random()*w,b=random()*h;
      s.fillStyle='rgba(200,225,255,'+random()*.82+')';
      s.beginPath();s.arc(a,b,.12+random()**3*.96,0,Math.PI*2);s.fill()
    }
    s.save();s.translate(x,y);s.scale(unit,unit);
    for(const radius of [241,312,315,441]){
      s.strokeStyle='#c8e3ff35';s.lineWidth=.65;s.beginPath();
      s.arc(0,-95,radius,0,Math.PI*2);s.stroke();
    }
    // A series of illuminated arches receding towards the opening.
    const arch=(radius:number,top:number)=>{
      s.beginPath();s.moveTo(-radius,1);s.lineTo(-radius,-top);
      s.arc(0,-top,radius,Math.PI,2*Math.PI);s.lineTo(radius,1)
    }
    for(let j=0;j<16;j++){
      const r=128-j*3.85,top=159-j*3.35;
      arch(r,top);
      const g=s.createLinearGradient(-r,-260,r,0);
      g.addColorStop(0,'#739bff');g.addColorStop(.33,'#153fbb');g.addColorStop(.68,'#071b63');g.addColorStop(1,'#426bff');
      s.fillStyle=g;s.fill();s.lineWidth=j===0?2.2:1;
      s.strokeStyle=j===0?'#dceaff':'#accdffbc';s.stroke()
    }
    arch(67,106);
    const door=s.createLinearGradient(0,-176,0,0);
    ['#72a5ff','#bde3ff','#fff8e4','#ffcb7c'].forEach((col,i)=>door.addColorStop(i/3,col));
    s.fillStyle=door;s.fill();s.strokeStyle='#fff9da';s.lineWidth=3;s.stroke();
    s.clip();
    for(let j=0;j<4;j++){
      s.fillStyle=['#ffcb94','#ffb47c','#d48875','#865d81'][j];s.beginPath();
      for(let i=-80;i<=80;i++)s.lineTo(i,-34+j*9+7*Math.sin(i/21+j*3)+2*Math.cos(i/6)+random()*1.7);
      s.lineTo(80,0);s.lineTo(-80,0);s.fill()
    }
    s.restore();
    // Fine-grained stars and distant foothills.
    s.save();s.translate(x,y);s.scale(unit,unit);
    for(let layer=0;layer<5;layer++){
      s.fillStyle=['#467dfb','#295ae3','#153cb2','#112f8c','#0a1f62'][layer];
      s.beginPath();
      for(let i=-1300;i<=1000;i+=2){
        const edge=Math.min(1,Math.abs(i)/310);
        const b=17+layer*7-edge*(64-layer*6+30*Math.sin(i*.012+layer)+9*Math.cos(i/14+layer)+random()*4);
        s.lineTo(i,b)
      }
      s.lineTo(1000,700);s.lineTo(-1300,700);s.fill()
    }
    s.restore();draw(0)
  }
  function draw(t:number){
    if(!w||!h)return;
    ctx.drawImage(sky,0,0,w,h);
    ctx.save();ctx.translate(x,y);ctx.scale(unit,unit);
    glow(ctx,dx*7,-26,158+6*Math.sin(t),'#fff3c799');
    for(let i=0;i<32;i++){
      const a=Math.sin(i*54.3)*467+dx*8,b=-60-(i*87.29)%346+dy*6;
      const r=1.6+Math.sin(i+t*1.1)*1.3;
      ctx.fillStyle='#fff6d7';ctx.fillRect(a-r,b,r*2,.8);ctx.fillRect(a,b-r,.8,r*2)
    }
    for(let i=0;i<3;i++){
      const angle=3.62+i*1.02+.13*Math.sin(.28*t+i)+.035*dx;
      const radius=[312,241,315][i],a=radius*Math.cos(angle),b=radius*Math.sin(angle)-95;
      glow(ctx,a,b,15,'#ffdea5');ctx.fillStyle='#fff4c9';ctx.beginPath();ctx.arc(a,b,3,0,7);ctx.fill()
    }
    // Animated contour field and perspective stair treads.
    const left=-x/unit,right=(w-x)/unit;
    for(let j=0;j<56;j++){
      ctx.beginPath();
      for(let a=left-8;a<right+10;a+=6){
        const f=Math.min(1,Math.abs(a)/330);
        const b=9+j*3.5+f*(44*Math.sin(a*.008+j*.049+t*.26+dx*.17)+15*Math.sin(a*.017-j*.056+t*.36)+dy*8-12);
        ctx.lineTo(a,b)
      }
      ctx.lineTo(right,400);ctx.lineTo(left-8,400);ctx.fillStyle='#081947';ctx.fill();
      ctx.strokeStyle='rgba(102,164,255,'+(.32+.25*Math.cos(j*.28-t))+')';ctx.lineWidth=.9;ctx.stroke()
    }
    for(let j=0;j<18;j++){
      const a=65+j*3.6+j*j*.27,b=j*4+j*j*.39;
      ctx.fillStyle='#132769';ctx.fillRect(-a,b,a*2,22);
      const g=ctx.createLinearGradient(-a,0,a,0);
      g.addColorStop(0,'#739dff');g.addColorStop(.5,'#ffebbe');g.addColorStop(1,'#739dff');
      ctx.fillStyle=g;ctx.fillRect(-a,b,a*2,1.6+j*.15);
    }
    ctx.restore();
    const shade=w<740||h>w?ctx.createLinearGradient(0,0,0,h):ctx.createLinearGradient(0,0,w*.65,0);
    shade.addColorStop(0,'#070e29f5');shade.addColorStop(.5,'#070e29b5');if(h>w)shade.addColorStop(.72,'#070e2900');shade.addColorStop(1,'#070e2900');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
  }
  function frame(now:number){
    if(now-prev>36){dx+=(tx-dx)*.1;dy+=(ty-dy)*.1;draw(now*.001);prev=now}
    raf=requestAnimationFrame(frame)
  }
  function sync(){
    cancelAnimationFrame(raf);
    if(visible&&!document.hidden&&!reduced.matches)raf=requestAnimationFrame(frame);
    else draw(0)
  }
  host.addEventListener('pointermove',e=>{const r=host.getBoundingClientRect();tx=(e.clientX-r.left)/w*2-1;ty=(e.clientY-r.top)/h*2-1});
  host.addEventListener('pointerleave',()=>{tx=ty=0});
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()}).observe(canvas);
  new ResizeObserver(resize).observe(canvas);
  reduced.addEventListener('change',sync);document.addEventListener('visibilitychange',sync)
}

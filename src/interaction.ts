const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const mouse=matchMedia('(hover:hover) and (pointer:fine)');
const ease='cubic-bezier(.16,1,.3,1)';

function roll(el:HTMLElement) {
  const text=el.firstChild;
  if(text?.nodeType!==Node.TEXT_NODE || !text.textContent?.trim())return;
  const label=text.textContent.trim();
  const track=document.createElement('span');
  track.className='roll-label';
  track.setAttribute('aria-hidden','true');
  el.setAttribute('aria-label',label);
  [...label].forEach((letter,i)=>{
    const glyph=document.createElement('i');
    glyph.textContent=letter;
    glyph.dataset.echo=letter;
    glyph.style.transitionDelay=i*16+'ms';
    track.appendChild(glyph);
  });
  el.replaceChild(track,text);
}

export function headerEffects(){
  document.querySelectorAll<HTMLElement>('.site-links > *, .topnav .nav-btn,#join button').forEach(el=>{
    roll(el);
    el.addEventListener('pointermove',ev=>{
      if(!mouse.matches||reduce.matches||ev.pointerType!=='mouse')return;
      const r=el.getBoundingClientRect();
      el.style.translate=`${(ev.clientX-r.left-r.width/2)*.14}px ${(ev.clientY-r.top-r.height/2)*.2}px`;
    });
    el.addEventListener('pointerleave',()=>el.style.removeProperty('translate'));
  });
  document.querySelectorAll<HTMLElement>('.catalogue h1>*').forEach(line=>{
    const words=line.textContent!;
    line.setAttribute('aria-label',words);
    line.textContent='';
    for(const word of words.split(' ')){
      const part=document.createElement('b');
      part.textContent=word;
      part.addEventListener('pointerenter',ev=>{
        if(reduce.matches||ev.pointerType!=='mouse')return;
        part.getAnimations().forEach(a=>a.cancel());
        part.animate([{transform:'translateY(0)'},{transform:'translateY(-.075em) skew(-4deg)',offset:.4},{transform:'translateY(0)'}],{duration:570,easing:'ease-in-out'});
      });
      if(line.childNodes.length)line.append(' ');
      line.append(part);
    }
  });
}

const shapes=[
  '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  '<path d="M4 20Q2 6 20 3Q22 21 4 20ZM3 21 15 9M9 15V9M9 15h6"/>',
  '<ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(45 12 12)"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-45 12 12)"/><circle cx="12" cy="12" r="1"/>',
  '<path d="M2 5Q8 3 12 6Q16 3 22 5V20Q16 18 12 21Q8 18 2 20ZM12 6V21"/>',
  '<path d="M4 5h6M7 2v6m-3 9 6-6m-6 0 6 6M14 5h7m-7 8h7m-7 4h7"/>',
  '<path d="M9 3h6M10 3v6L3 20Q3 21 5 21h14Q21 21 21 20L14 9V3M7 14h10"/>'
];
export function subjectIcon(subject:string){
  const n=subject==='All'?0:/biolog|mdcat/i.test(subject)?1:/phys|ecat/i.test(subject)?2:/math|quant/i.test(subject)?4:/chem/i.test(subject)?5:3;
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[n]}</svg>`;
}

export function keyEffects(root:HTMLElement){
  const keys=Array.from(root.querySelectorAll<HTMLButtonElement>('.pill'));
  const clear=()=>keys.forEach(key=>key.style.removeProperty('--lift'));
  keys.forEach((key,i)=>{
    function lift(){
      if(reduce.matches)return;
      keys.forEach((k,j)=>k.style.setProperty('--lift',String([1,.42,.13][Math.abs(i-j)]||0)));
    }
    key.onpointerenter=e=>{if(mouse.matches&&e.pointerType==='mouse')lift()};
    key.onpointerleave=clear;
    key.onfocus=()=>{if(key.matches(':focus-visible'))lift()};
    key.onblur=clear;
    key.addEventListener('click',()=>{
      if(reduce.matches)return;
      keys.forEach((k,j)=>{
        const dist=Math.abs(i-j);
        if(dist>5)return;
        const icon=k.querySelector('svg')!;
        icon.getAnimations().forEach(a=>a.cancel());
        icon.animate([{transform:'translateY(0)'},{transform:'translateY(3px)',offset:.17},
          {transform:`translateY(-${dist?7-dist:11}px) rotate(${dist?0:-15}deg)`,offset:.5},
          {transform:'translateY(0)',easing:ease}],{duration:490,delay:36*dist,easing:'ease-in-out'});
      });
    });
  });
}

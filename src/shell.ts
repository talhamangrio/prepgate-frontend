// Match the portfolio: full motion by default, with a per-visit low-motion URL.
export const motionOff=new URLSearchParams(location.search).get('motion')==='reduce';
document.documentElement.classList.toggle('still',motionOff);

export function setupChapters(){
  const marks=[
    '<path d="M-29 -6H-15L19 -21V22L-15 7H-29ZM-19 8L-14 24H-4L-9 10M28 -9Q37 0 28 9"/>',
    '<path d="M-12 -17L-29 0L-12 17M12 -17L29 0L12 17M5 -25L-5 25"/>',
    '<rect x="-28" y="-19" width="56" height="38" rx="4"/><path d="M-27 -16L0 4L27 -16"/>'
  ];
  document.querySelectorAll('.chapter').forEach((section,i)=>{
    const tracks=Array.from({length:13},(_,n)=>`<ellipse cx="227" cy="128" rx="${111+n*6}" ry="${72+n*3}" transform="rotate(${-35+n*4} 227 128)"/>`).join('');
    section.insertAdjacentHTML('beforeend',`<svg class="orbit-art" aria-hidden="true" viewBox="0 0 450 255" fill="none">
      <g stroke="#a9eed9" stroke-width=".7" opacity=".58">${tracks}</g>
      <g class="traveller"><circle cx="227" cy="128" r="52" fill="#17654e" stroke="#88e8cb"/>
      <g transform="translate(227 128)" stroke="#ffe1a4" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">${marks[i]}</g></g>
      <g class="satellite" fill="#ffe1a4"><circle cx="339" cy="128" r="6"/><circle cx="100" cy="128" r="3"/></g>
    </svg>`);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      const menu=document.querySelector<HTMLElement>('#site-header .nav-menu.open');
      if(menu){const btn=menu.querySelector<HTMLButtonElement>('button')!;btn.click();btn.focus()}
    }
  });
}

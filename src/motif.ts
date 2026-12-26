// Parametric illustrations for the test covers.
const art=new Map<number,string>();
export function motif(theme:number){
  if(art.has(theme))return art.get(theme);
  let lines='';
  for(let n=0;n<36;n++){
    const t=n/35;
    if(theme===0){
      const y=8+n*4.5;
      const a=48*Math.sin(n*.18-1.6);
      lines+=`<path d="M${89-a} ${y}Q89 ${y+9} ${89+a} ${y}"/><circle cx="${89+a}" cy="${y}" r="2"/><circle cx="${89-a}" cy="${y}" r="1.6"/>`;
    }else if(theme===1){
      lines+=`<path d="M88 147Q${64-t*54} ${131-t*33} 10 ${149-t*80}L${8+t*23} ${28-t*22}Q67 ${10+t*20} 88 47Q121 ${12+t*35} ${165-t*34} ${12+t*15}L167 ${116-t*22}Q132 ${95+t*20} 88 147Z"/>`
    }else lines+=`<ellipse cx="88" cy="88" rx="76" ry="${theme===2?26:12+t*59}" transform="rotate(${n*(theme===2?5:3)} 88 88)"/>`
  }
  const svg=`<svg class="motif" aria-hidden="true" viewBox="0 0 176 176" fill="none" stroke="currentColor" stroke-width=".92">${lines}</svg>`;
  art.set(theme,svg);return svg
}

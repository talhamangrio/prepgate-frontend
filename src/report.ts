import {subjectIcon} from './interaction';

function summit(){
  const stars=Array.from({length:78},(_,n)=>`<circle cx="${(n*177)%501}" cy="${(n*n*19+31)%267}" r="${n%4===0?1.35:.7}" fill="white" opacity="${.22+(n%6)*.11}"/>`).join('');
  const contours=Array.from({length:24},(_,n)=>`<path d="M-20 ${225+n*5} Q110 ${194+6*n} 220 ${248+4*n} T540 ${188+6*n}" fill="none" stroke="#a2edd6" opacity=".36" stroke-width=".8"/>`).join('');
  return `<svg class="summit" viewBox="0 0 500 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><radialGradient id="twilight" cx=".78" cy=".66" r=".71"><stop stop-color="#ffbf92"/><stop offset=".18" stop-color="#89e8cb"/><stop offset=".44" stop-color="#2ead87"/><stop offset="1" stop-color="#0e392c"/></radialGradient></defs>
    <rect width="500" height="320" fill="url(#twilight)"/>${stars}
    <g fill="none" stroke="#d4f6ec" opacity=".26"><circle cx="390" cy="203" r="113"/><circle cx="390" cy="203" r="153"/><circle cx="390" cy="203" r="158"/></g>
    <circle cx="390" cy="203" r="51" fill="#ffe5ae"/>
    <path d="M0 235 109 197 187 224 254 192 286 201 326 172 372 207 421 181 459 199 500 164V320H0Z" fill="#4cae90"/>
    <path d="M0 212 104 241 154 229 191 235 249 214 271 218 324 192 354 201 389 179 433 208 470 213 500 199V320H0Z" fill="#1e7057"/>
    <path d="M0 244 101 224 171 247 279 230 333 219 367 202 389 179 403 190 420 233 500 265V320H0Z" fill="#14503e"/>
    <path d="M389 179 367 202 333 219 278 231 345 208Z" fill="#b4f0de"/>
    <path d="M0 219Q85 207 203 249T500 219V320H0Z" fill="#0d3b2d"/>${contours}
    <path class="trail" d="M88 321Q132 273 258 270T291 239Q241 230 320 223T389 179" fill="none" stroke="#ffe0a2" stroke-width="2.4" pathLength="1"/>
    <path d="M389 180V130" stroke="white" stroke-width="2"/><path class="pennant" d="M389 130Q403 124 422 134L412 140 421 150Q401 141 389 147Z" fill="#ffce76"/>
  </svg>`;
}

export function report(r:any,answered:number,ranking:boolean,escape:(v:any)=>string,duration:(v:number)=>string){
  const total=r.totalQuestions,correct=r.correctCount,wrong=Math.max(0,answered-correct),skipped=Math.max(0,total-answered);
  const items=[['Correct',correct],['Incorrect',wrong],['Skipped',skipped]] as const;
  const left=r.attemptsLeft;
  return `<header class="report-heading"><div><p>${subjectIcon(r.test.subject||'General')}${escape(r.test.subject||'General')} <span>/</span> Results</p>
  <h1>${escape(r.test.name)}</h1></div><div class="finished">✓ &nbsp; Submitted</div></header>
  <div class="report-grid">
    <section class="score-art">${summit()}<div class="score-copy"><h2>Your score</h2>
      <strong><span id="score-number">${r.percentage}</span><i>%</i></strong>
      <p>${correct} of ${total} correct</p></div></section>
    <section class="breakdown"><h2>Answer breakdown</h2>
      <div class="distribution" aria-hidden="true">${items.map(([name,count])=>count?`<span class="${name}" style="flex:${count}"></span>`:'').join('')}</div>
      <div class="answer-key">${items.map(([name,count])=>`<div><span class="${name}"></span>${name}<b>${count}</b></div>`).join('')}</div>
      <dl><div><dt>Time taken</dt><dd>${duration(r.timeTakenSeconds)}</dd></div>
      <div><dt>Best score</dt><dd>${r.bestCorrectCount??correct} / ${total}</dd></div>
      ${ranking?'<div><dt>Best rank</dt><dd id="result-rank">—</dd></div>':''}</dl>
    </section>
  </div>
  <footer class="report-base"><div class="left">${left===undefined?'':`<div class="attempt-marks" aria-hidden="true">${[0,1,2].map(n=>`<i class="${n<3-left?'spent':''}"></i>`).join('')}</div><strong>${left===0?'All three attempts completed':left+' of 3 attempts left'}</strong>`}
    <p>${r.isNewBest===false?'Your previous best still stands.':ranking?'Your best attempt counts toward your rank.':'Your result has been recorded.'}</p></div>
    <div class="report-links">${ranking?'<button class="btn btn-ghost" id="result-view-ranking">View rankings</button>':''}
    ${left>0?'<button class="btn btn-primary" id="retry">Review test details →</button>':'<button class="btn btn-primary" data-nav="tests">Test library →</button>'}</div>
  </footer>`;
}

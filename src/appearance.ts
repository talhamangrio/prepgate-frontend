import './appearance.css';

const root = document.documentElement;
const buttons: HTMLButtonElement[] = [];
function paint() {
  const dark = root.dataset.pgMode === 'night';
  for (const button of buttons) {
    button.title = dark ? 'Switch to day mode' : 'Switch to night mode';
    button.setAttribute('aria-label', button.title);
    button.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
      : '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>'}</svg>`;
  }
}
document.querySelectorAll('.topnav-actions,.auth-brand,.admin-sidebar .topnav-brand,.admin-mobile-nav,.exam-topbar-inner').forEach(host=>{
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-toggle';
  button.onclick = () => {
    root.dataset.pgMode = root.dataset.pgMode === 'night' ? 'day' : 'night';
    try { localStorage.setItem('pg-theme',root.dataset.pgMode); } catch {}
    paint();
  };
  if(host.matches('.admin-mobile-nav,.topnav-actions')) host.prepend(button);
  else if(host.matches('.exam-topbar-inner')) host.insertBefore(button,host.querySelector('.exam-timer'));
  else host.append(button);
  buttons.push(button);
});
paint();

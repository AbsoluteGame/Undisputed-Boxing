import { profile, winrate, rename, formatPlaytime } from '../data/profile.js';
import { BADGES } from '../data/achievements.js';
import { badgeSVG } from '../ui/badge.js';

export function openProfile(onChange) {
  const show = profile.showcase.map(id => BADGES.find(b => b.id === id)).filter(Boolean);
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `
    <div class="modal-box">
      <h2>${profile.name}</h2>
      ${show.length ? `<div class='showcase'>${show.map(b => `<div class='sbadge'>${badgeSVG(b)}</div>`).join('')}</div>` : ''}
      <div class="stat-row"><span>Level</span><span>${profile.level}</span></div>
      <div class="stat-row"><span>Time played</span><span>${formatPlaytime()}</span></div>
      <div class="stat-row"><span>KOs</span><span>${profile.kos}</span></div>
      <div class="stat-row"><span>Wins</span><span>${profile.wins}</span></div>
      <div class="stat-row"><span>Losses</span><span>${profile.losses}</span></div>
      <div class="stat-row"><span>Win rate</span><span>${winrate()}%</span></div>
      <div class="stat-row"><span>Best win streak</span><span>${profile.st.best}</span></div>
      <input id="nameInput" maxlength="14" placeholder="New name">
      <div class="modal-actions">
        <button id="closeBtn">Close</button>
        <button id="saveBtn" class="primary">Rename</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#closeBtn').onclick = close;
  modal.querySelector('#saveBtn').onclick = () => {
    rename(modal.querySelector('#nameInput').value);
    close(); onChange();
  };
  modal.addEventListener('pointerdown', e => { if (e.target === modal) close(); });
}

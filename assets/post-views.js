'use strict';
window.createPostViews = function(section, sort, notice) {
  const periods = [1, 3, 7, 30];
  let days = 7, counts = null, generation = 0, entries = [], picker;
  const note = '일반 조회 기준 · 한국 시간 오늘 포함 · 누적은 수집된 전체 기간';
  function update() {
    const metric = sort.value;
    for (const item of entries) {
      const values = counts?.[item.key];
      item.total = values?.total ?? 0;
      item.recent = values?.[days] ?? 0;
      for (const name of ['total','recent']) {
        item[name+'Cell'].textContent = counts && item.key ? item[name].toLocaleString('ko-KR') : '—';
      }
    }
    const ordered = entries.slice();
    if (counts && metric !== 'default') ordered.sort((a,b)=>b[metric]-a[metric]);
    const parent = entries[0]?.row.parentNode;
    if (parent) ordered.forEach(item=>parent.appendChild(item.row));
    sort.disabled = !counts;
    sort.options[2].textContent = '최근 '+days+'일 조회수순';
    if (picker) picker.value = String(days);
  }
  sort.onchange = update;
  function header(parent, tag) {
    entries = [];
    const total = document.createElement(tag), recent = document.createElement(tag);
    total.className = 'pv-cell';
    total.textContent = '누적 조회수';
    recent.className = 'pv-cell';
    picker = document.createElement('select');
    picker.setAttribute('aria-label','조회수 집계 기간');
    for (const n of periods) picker.add(new Option('최근 '+n+'일',String(n)));
    picker.value = String(days);
    picker.onchange = () => { days = Number(picker.value); update(); };
    recent.append(picker);
    parent.append(total,recent);
  }
  function row(node,key,tag) {
    const totalCell=document.createElement(tag), recentCell=document.createElement(tag);
    totalCell.className='pv-cell';
    recentCell.className='pv-cell pv-recent';
    entries.push({row:node,key,totalCell,recentCell});
    node.append(totalCell,recentCell);
  }
  async function refresh() {
    const run = ++generation;
    counts = null;
    notice.textContent = '조회수 집계 중…';
    update();
    try {
      const token = await window.JAKAdminSession.token();
      const response = await fetch('/api/visit-analytics?views='+section, {
        cache:'no-store', headers:{Authorization:'Bearer '+token}
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (run !== generation) return;
      if (!data.views || data.section !== section) throw Error();
      counts = data.views;
      notice.textContent = note;
    } catch {
      if (run !== generation) return;
      notice.textContent = '조회수를 불러오지 못했습니다. ';
      const retry=document.createElement('button');
      retry.type='button';
      retry.textContent='다시 시도';
      retry.onclick=refresh;
      notice.append(retry);
    }
    update();
  }
  return {header,row,update,refresh};
};

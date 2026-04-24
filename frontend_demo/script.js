import { getDashboard, getTools, getGraph, getAlerts, simulateBreach, resolveAlert as resolveAlertApi } from './src/services/api.js';

let dashboardData = null;
let toolsData = [];
let graphData = null;
let alertsData = [];

// Page routing
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('nav a').forEach(a => a.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  document.getElementById('nav-' + id).classList.add('active');
  if (id === 'graph') setTimeout(initGraph, 100);
  if (id === 'simulate') setTimeout(initSimGraph, 100);
}

// Graph filter state
const activeRiskLevels = new Set(['critical', 'high', 'medium', 'safe', 'low']);
const activeToolTypes = new Set(['ai / llm', 'productivity', 'dev tools', 'automation', 'developer', 'design', 'platform', 'communications', 'development']);
const activePerms = new Set();

function toggleChip(el) {
  el.classList.toggle('active');
  const label = el.textContent.trim().toLowerCase().replace(/\s*[●·]\s*/, '');
  const group = el.closest('.filter-group');
  const groupLabel = group ? group.querySelector('.filter-group-label').textContent.toLowerCase() : '';
  if (groupLabel.includes('risk')) {
    if (el.classList.contains('active')) activeRiskLevels.add(label); else activeRiskLevels.delete(label);
  } else if (groupLabel.includes('tool')) {
    if (el.classList.contains('active')) activeToolTypes.add(label); else activeToolTypes.delete(label);
  } else {
    if (el.classList.contains('active')) activePerms.add(label); else activePerms.delete(label);
  }
  applyGraphFilters();
}

function applyGraphFilters() {
  // Re-init graph with filtered nodes visible
  const canvas = document.getElementById('graph-canvas');
  if (!canvas || !canvas._init) return;
  // Rebuild visible set
  canvas._visibleNodes = graphNodes.filter(n => {
    const riskMap = { '#ff2d55': 'critical', '#ffaa00': 'high', '#00c8f0': 'medium', '#00d4ff': 'medium', '#00f090': 'safe' };
    const nr = (riskMap[n.color] || 'safe');
    return activeRiskLevels.has(nr) || activeRiskLevels.has('safe');
  });
}

// Mini graph canvas
(function () {
  const canvas = document.getElementById('mini-graph');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth || 400, H = 180;
  canvas.width = W; canvas.height = H;
  const nodes = [
    { x: W * 0.5, y: H * 0.45, r: 20, color: '#00c8f0', label: 'Org Hub' },
    { x: W * 0.15, y: H * 0.25, r: 15, color: '#ff2d55', label: 'Zapier' },
    { x: W * 0.82, y: H * 0.2, r: 15, color: '#ff2d55', label: 'Copilot' },
    { x: W * 0.25, y: H * 0.72, r: 13, color: '#ffaa00', label: 'Notion' },
    { x: W * 0.72, y: H * 0.7, r: 13, color: '#ffaa00', label: 'Linear' },
    { x: W * 0.5, y: H * 0.88, r: 12, color: '#00f090', label: 'Slack' },
    { x: W * 0.92, y: H * 0.55, r: 12, color: '#00f090', label: 'Figma' },
    { x: W * 0.07, y: H * 0.6, r: 12, color: '#ffaa00', label: 'Drive' },
  ];
  const edges = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [1, 3], [2, 6], [3, 5]];
  let t = 0;
  function draw() {
    ctx.clearRect(0, 0, W, H);
    edges.forEach(([a, b]) => {
      const n1 = nodes[a], n2 = nodes[b];
      ctx.beginPath();
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = -t * 0.5;
      ctx.strokeStyle = 'rgba(0,200,240,0.15)';
      ctx.lineWidth = 1;
      ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.stroke();
    });
    ctx.setLineDash([]);
    nodes.forEach(n => {
      // Outer glow
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 5, 0, Math.PI * 2);
      ctx.fillStyle = n.color + '18'; ctx.fill();
      // Main circle
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = n.color + '40'; ctx.fill();
      ctx.strokeStyle = n.color; ctx.lineWidth = 1.8; ctx.stroke();
      // Label
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.max(9, n.r * 0.6)}px "Syne",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(n.label, n.x, n.y);
    });
    t++; requestAnimationFrame(draw);
  }
  draw();
})();

// Full graph
const graphNodes = [
  { id: 0, x: 0, y: 0, r: 28, color: '#00c8f0', label: 'Org Hub', risk: '—', perms: ['admin:read'], type: 'core' },
  { id: 1, x: 0, y: 0, r: 22, color: '#ff2d55', label: 'Zapier', risk: '94 CRITICAL', perms: ['admin:all', 'write:org', 'read:users'], type: 'automation' },
  { id: 2, x: 0, y: 0, r: 22, color: '#ff2d55', label: 'Copilot', risk: '88 CRITICAL', perms: ['repo:all', 'secrets:read'], type: 'dev' },
  { id: 3, x: 0, y: 0, r: 20, color: '#ff2d55', label: 'Cursor AI', risk: '82 CRITICAL', perms: ['fs:read', 'env:access'], type: 'dev' },
  { id: 4, x: 0, y: 0, r: 18, color: '#ffaa00', label: 'Notion', risk: '72 HIGH', perms: ['workspace:read', 'pages:edit'], type: 'productivity' },
  { id: 5, x: 0, y: 0, r: 18, color: '#ffaa00', label: 'Linear', risk: '61 HIGH', perms: ['issues:write', 'teams:read'], type: 'productivity' },
  { id: 6, x: 0, y: 0, r: 17, color: '#ffaa00', label: 'Jira', risk: '58 HIGH', perms: ['projects:write'], type: 'dev' },
  { id: 7, x: 0, y: 0, r: 16, color: '#ffaa00', label: 'Asana', risk: '54 HIGH', perms: ['tasks:all'], type: 'productivity' },
  { id: 8, x: 0, y: 0, r: 16, color: '#00c8f0', label: 'Vercel', risk: '42 MED', perms: ['deploy:write'], type: 'dev' },
  { id: 9, x: 0, y: 0, r: 16, color: '#00c8f0', label: 'Figma', risk: '35 MED', perms: ['files:read', 'comments:write'], type: 'design' },
  { id: 10, x: 0, y: 0, r: 16, color: '#00f090', label: 'Slack', risk: '38 LOW', perms: ['channels:read', 'messages:write'], type: 'comm' },
  { id: 11, x: 0, y: 0, r: 14, color: '#00f090', label: 'Google Drive', risk: '28 LOW', perms: ['files:read'], type: 'productivity' },
  { id: 12, x: 0, y: 0, r: 14, color: '#00f090', label: 'Loom', risk: '22 LOW', perms: ['videos:read'], type: 'productivity' },
];
const graphEdges = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8], [0, 9], [0, 10], [0, 11], [0, 12], [1, 4], [1, 5], [1, 10], [2, 8], [2, 3], [4, 11], [5, 6], [6, 8], [9, 11]];

function initGraph() {
  const canvas = document.getElementById('graph-canvas');
  if (!canvas || canvas._init) return;
  canvas._init = true;
  const wrap = document.getElementById('graph-canvas-wrap');
  const W = wrap.offsetWidth || 700, H = 580;
  canvas.width = W; canvas.height = H;
  // Arrange in circle
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.35;
  graphNodes[0].x = cx; graphNodes[0].y = cy;
  for (let i = 1; i < graphNodes.length; i++) {
    const a = (i - 1) / (graphNodes.length - 1) * Math.PI * 2;
    graphNodes[i].x = cx + R * Math.cos(a);
    graphNodes[i].y = cy + R * Math.sin(a);
  }
  const ctx = canvas.getContext('2d');
  let t = 0, hoveredNode = null;
  function draw() {
    ctx.clearRect(0, 0, W, H);
    graphEdges.forEach(([a, b]) => {
      const n1 = graphNodes[a], n2 = graphNodes[b];
      ctx.beginPath();
      ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 0.4;
      const isAlert = (n1.color === '#ff2d55' || n2.color === '#ff2d55');
      ctx.strokeStyle = isAlert ? 'rgba(255,45,85,0.2)' : 'rgba(0,200,240,0.1)';
      ctx.lineWidth = 1;
      ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.stroke();
    });
    ctx.setLineDash([]);
    graphNodes.forEach(n => {
      const glow = hoveredNode === n;
      // Outer pulse ring
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 8, 0, Math.PI * 2);
      ctx.fillStyle = n.color + (glow ? '22' : '0d'); ctx.fill();
      // Inner fill
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = n.color + (glow ? '55' : '35'); ctx.fill();
      ctx.strokeStyle = n.color + (glow ? 'ff' : 'cc');
      ctx.lineWidth = glow ? 2.5 : 1.8;
      if (glow) { ctx.shadowBlur = 20; ctx.shadowColor = n.color; }
      ctx.stroke(); ctx.shadowBlur = 0;
      // Label — white, bold, scaled to node size
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.max(10, Math.min(n.r * 0.7, 14))}px "Syne",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(n.label, n.x, n.y);
    });
    t++; requestAnimationFrame(draw);
  }
  draw();
  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const scaleX = W / rect.width, scaleY = H / rect.height;
    const cx2 = mx * scaleX, cy2 = my * scaleY;
    let found = null;
    graphNodes.forEach(n => {
      if (Math.hypot(n.x - cx2, n.y - cy2) < n.r + 6) found = n;
    });
    hoveredNode = found;
    const tt = document.getElementById('node-tooltip');
    if (found) {
      tt.classList.add('visible');
      document.getElementById('tt-name').textContent = found.label;
      document.getElementById('tt-risk').innerHTML = `<span style="font-family:var(--mono);font-size:12px;color:${found.color}">Risk Score: ${found.risk}</span>`;
      document.getElementById('tt-perms').innerHTML = found.perms.map(p => `<span class="perm-tag">${p}</span>`).join('');
      const left = Math.min(e.clientX - wrap.getBoundingClientRect().left + 12, W - 240);
      const top = Math.min(e.clientY - wrap.getBoundingClientRect().top - 20, H - 200);
      tt.style.left = left + 'px'; tt.style.top = top + 'px';
    } else tt.classList.remove('visible');
  });
  canvas.addEventListener('mouseleave', () => { document.getElementById('node-tooltip').classList.remove('visible'); hoveredNode = null; });
}

// Sim graph
const simNodes = [
  { id: 0, x: 0, y: 0, r: 24, color: '#00c8f0', label: 'Org Hub', base: '#00c8f0' },
  { id: 1, x: 0, y: 0, r: 20, color: '#ff2d55', label: 'Zapier', base: '#ff2d55' },
  { id: 2, x: 0, y: 0, r: 20, color: '#ff2d55', label: 'Copilot', base: '#ff2d55' },
  { id: 3, x: 0, y: 0, r: 18, color: '#ffaa00', label: 'Notion', base: '#ffaa00' },
  { id: 4, x: 0, y: 0, r: 18, color: '#ffaa00', label: 'Linear', base: '#ffaa00' },
  { id: 5, x: 0, y: 0, r: 16, color: '#00f090', label: 'Slack', base: '#00f090' },
  { id: 6, x: 0, y: 0, r: 16, color: '#00f090', label: 'Figma', base: '#00f090' },
  { id: 7, x: 0, y: 0, r: 16, color: '#00f090', label: 'Drive', base: '#00f090' },
  { id: 8, x: 0, y: 0, r: 16, color: '#ffaa00', label: 'Jira', base: '#ffaa00' },
  { id: 9, x: 0, y: 0, r: 15, color: '#00c8f0', label: 'Vercel', base: '#00c8f0' },
];
const simEdges = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8], [0, 9], [1, 3], [1, 5], [2, 9], [3, 7], [4, 8]];
let simAnimFrame, compromisedNodes = new Set(), simT = 0;

function initSimGraph() {
  const canvas = document.getElementById('sim-canvas');
  if (!canvas) return;
  const wrap = canvas.parentElement;
  const W = wrap.offsetWidth || 600, H = 500;
  canvas.width = W; canvas.height = H;
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.35;
  simNodes[0].x = cx; simNodes[0].y = cy;
  for (let i = 1; i < simNodes.length; i++) {
    const a = (i - 1) / (simNodes.length - 1) * Math.PI * 2;
    simNodes[i].x = cx + R * Math.cos(a); simNodes[i].y = cy + R * Math.sin(a);
  }
  simNodes.forEach(n => n.color = n.base);
  compromisedNodes.clear();
  drawSimGraph(canvas, 0);
}

function drawSimGraph(canvas, t) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  simEdges.forEach(([a, b]) => {
    const n1 = simNodes[a], n2 = simNodes[b];
    const bothComp = compromisedNodes.has(a) && compromisedNodes.has(b);
    ctx.beginPath(); ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 0.3;
    ctx.strokeStyle = bothComp ? 'rgba(255,45,85,0.4)' : 'rgba(0,200,240,0.12)';
    ctx.lineWidth = bothComp ? 1.5 : 1;
    ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.stroke();
  });
  ctx.setLineDash([]);
  simNodes.forEach((n, i) => {
    const comp = compromisedNodes.has(i);
    const pulse = comp ? (0.85 + 0.15 * Math.sin(t * 0.1 + i)) : 1;
    const col = comp ? '#ff2d55' : n.base;
    const r = n.r * pulse;
    // Outer glow ring
    ctx.beginPath(); ctx.arc(n.x, n.y, r + 8, 0, Math.PI * 2);
    ctx.fillStyle = col + (comp ? '30' : '0d'); ctx.fill();
    // Main fill
    ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fillStyle = col + (comp ? '55' : '40'); ctx.fill();
    ctx.strokeStyle = col + (comp ? 'ff' : 'cc');
    ctx.lineWidth = comp ? 2.5 : 1.8;
    if (comp) { ctx.shadowBlur = 24; ctx.shadowColor = '#ff2d55'; }
    ctx.stroke(); ctx.shadowBlur = 0;
    // White bold label scaled to node size
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.max(10, Math.min(r * 0.65, 14))}px "Syne",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(n.label, n.x, n.y);
  });
}

function showToast(msg, type = 'info') {
  const existing = document.getElementById('toast-msg');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.id = 'toast-msg';
  const colors = { info: 'var(--cyan)', success: 'var(--green)', danger: 'var(--red)', warning: 'var(--amber)' };
  t.style.cssText = `position:fixed;bottom:28px;right:28px;z-index:9999;background:var(--bg3);border:1px solid ${colors[type] || colors.info};color:${colors[type] || colors.info};padding:12px 22px;border-radius:10px;font-family:var(--mono);font-size:12px;box-shadow:0 4px 24px rgba(0,0,0,0.4);animation:fadeInUp .3s ease;`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

function confirmRevoke(name) {
  const ok = window.confirm(`Revoke access for "${name}"?\nThis will immediately disconnect all integrations.`);
  if (ok) showToast(`✓ Access revoked for ${name}`, 'danger');
}

function openReview(name) {
  showToast(`Opening review for ${name}…`, 'info');
}

function runSimulation() {
  const tool = document.getElementById('breach-tool').value;
  if (!tool) { showToast('Please select a tool', 'warning'); return; }
  const btn = document.querySelector('.sim-ctrl .btn-danger');
  if (btn) { btn.textContent = '⏳ Running…'; btn.disabled = true; }
  simulateBreach(tool).then(result => {
    if (btn) { btn.textContent = '▶ Simulate Breach'; btn.disabled = false; }
    if (!result) return;
    const affSys = result.affected_systems || [];
    const critSys = affSys.filter(s => ['AWS', 'GitHub', 'MongoDB', 'Google Workspace'].includes(s));
    document.getElementById('blast-radius').textContent = result.blast_radius != null ? `${result.blast_radius} tools` : '—';
    document.getElementById('blast-time').textContent = result.time_to_compromise_minutes != null ? `~${result.time_to_compromise_minutes} min` : '—';
    document.getElementById('blast-data').textContent = affSys.length ? affSys.join(', ') : '—';
    document.getElementById('blast-systems').textContent = critSys.length ? `${critSys.length} critical` : '0';
    const path = result.propagation_path || [];
    document.getElementById('prop-steps').innerHTML = path.map((s, i) => `<div class="prop-step"><div class="prop-step-num">${i + 1}</div><div class="prop-step-text">${s}</div></div>`).join('');
    document.getElementById('rec-actions').innerHTML = (result.recommended_actions || []).map(r => `<div class="rec-item"><span class="rec-icon">›</span><span>${r}</span></div>`).join('');
    document.getElementById('sim-idle').style.display = 'none';
    document.getElementById('sim-output').style.display = 'block';
    // Animate breach and stop
    const canvas = document.getElementById('sim-canvas');
    simNodes.forEach(n => n.color = n.base);
    compromisedNodes.clear();
    const toolIdx = simNodes.findIndex(n => n.label.toLowerCase().replace(/\s/g, '_') === tool || n.label === tool);
    const startNode = toolIdx >= 0 ? toolIdx : 1;
    const propOrder = [startNode, ...simNodes.map((_, i) => i).filter(i => i !== startNode)];
    if (simAnimFrame) cancelAnimationFrame(simAnimFrame);
    let t = 0;
    const maxFrames = propOrder.length * 30 + 60;
    function animateSim() {
      t++;
      const step = Math.floor(t / 30);
      for (let i = 0; i <= Math.min(step, propOrder.length - 1); i++) compromisedNodes.add(propOrder[i]);
      drawSimGraph(canvas, t);
      if (t < maxFrames) simAnimFrame = requestAnimationFrame(animateSim);
    }
    animateSim();
  }).catch(err => {
    if (btn) { btn.textContent = '▶ Simulate Breach'; btn.disabled = false; }
    showToast('Error running simulation', 'danger');
    console.error(err);
  });
}

// Alerts data - will be loaded from API


let currentAlertFilter = 'all';
function filterAlerts(type, el) {
  currentAlertFilter = type;
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderAlerts();
}

function resolveAlert(alertId) {
  resolveAlertApi(alertId).then(updatedStats => {
    // Update local alert state
    const a = alertsData.find(x => x.alert_id === alertId);
    if (a) { a.is_resolved = true; }
    showToast(`✓ Alert ${alertId} marked resolved`, 'success');
    renderAlerts();
    // Update dashboard stats with new counts
    if (updatedStats) {
      dashboardData = updatedStats;
      renderDashboard();
    }
  }).catch(err => {
    showToast(`Error resolving alert: ${err.message}`, 'error');
  });
}

function investigateAlert(alertId) {
  const a = alertsData.find(x => x.alert_id === alertId);
  showToast(`🔍 Investigating: ${a ? a.title : 'Alert ' + alertId}`, 'info');
}

function renderAlerts() {
  const list = document.getElementById('alerts-list');
  if (!list) return;
  const filtered = alertsData.filter(a => {
    const sev = (a.severity || '').toLowerCase();
    const resolved = a.is_resolved || false;
    if (currentAlertFilter === 'all') return true;
    if (currentAlertFilter === 'resolved') return resolved;
    return sev === currentAlertFilter && !resolved;
  });
  if (!filtered.length) {
    list.innerHTML = `<div style="text-align:center;padding:48px;color:var(--text3);font-family:var(--mono);font-size:12px;">No alerts in this category</div>`;
    return;
  }
  list.innerHTML = filtered.map(a => {
    const sev = (a.severity || 'medium').toLowerCase();
    const resolved = a.is_resolved || false;
    const ts = a.created_at ? new Date(a.created_at).toLocaleString() : '—';
    return `
    <div class="alert-card ${resolved ? 'resolved' : sev}">
      <span class="sev-badge ${resolved ? 'resolved' : sev}">${resolved ? 'RESOLVED' : (a.severity || 'MEDIUM').toUpperCase()}</span>
      <div class="alert-body">
        <div class="alert-tool-name">${a.tool_name || 'Unknown'}</div>
        <div class="alert-type">${a.type || 'ALERT'}</div>
        <div class="alert-title-text" style="font-weight:600;font-size:12px;margin-bottom:4px;color:var(--text)">${a.title || ''}</div>
        <div class="alert-desc">${a.description || ''}</div>
        <div class="alert-footer">
          <span class="alert-ts">${ts}</span>
          <div class="alert-actions">
            <button class="btn btn-ghost" style="font-size:10px;" onclick="investigateAlert('${a.alert_id}')">🔍 Investigate</button>
            ${!resolved ? `<button class="btn btn-primary" style="font-size:10px;" onclick="resolveAlert('${a.alert_id}')">✓ Resolve</button>` : ''}
          </div>
        </div>
      </div>
    </div>`;
  }).join('');
}

// Tools data - will be loaded from API


function filterTools(q) {
  const query = q.toLowerCase();
  document.querySelectorAll('.tool-card').forEach(card => {
    const name = card.querySelector('.tool-info-name').textContent.toLowerCase();
    card.style.display = name.includes(query) ? '' : 'none';
  });
}

const TOOL_ICONS = { AI: '🤖', Developer: '💻', Productivity: '📝', Communications: '💬', Design: '🎨', Platform: '⚡', Development: '🔧' };

function renderTools() {
  const grid = document.getElementById('tools-grid');
  if (!grid) return;
  if (!toolsData.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--text3);font-family:var(--mono);font-size:12px;">No tools connected</div>`;
    return;
  }
  grid.innerHTML = toolsData.map(t => {
    const sev = (t.risk_label || 'medium').toLowerCase();
    const icon = TOOL_ICONS[t.category] || '⚙️';
    const scopes = (t.oauth_scopes || []).join(', ') || '—';
    const ts = t.last_active ? new Date(t.last_active).toLocaleDateString() : '—';
    const name = t.name || t.tool_name || 'Unknown';
    return `
    <div class="tool-card">
      <div class="tool-card-header">
        <div class="tool-logo" style="background:rgba(255,100,0,0.15)">${icon}</div>
        <div style="flex:1;">
          <div class="tool-info-name">${name}</div>
          <div class="tool-cat">${t.category || 'Other'}</div>
        </div>
        <span class="risk-badge ${sev}">${t.risk_score || 0}</span>
      </div>
      <div class="tool-meta">
        <span class="meta-chip">🔑 ${(t.oauth_scopes || []).length} scopes</span>
        <span class="meta-chip">🕐 ${ts}</span>
      </div>
      <div class="tool-scopes" style="font-family:var(--mono);font-size:10px;color:var(--text3);margin-bottom:12px;">${scopes}</div>
      <div class="tool-footer">
        <button class="btn btn-ghost" onclick="showPage('graph')">View Details</button>
        <button class="btn btn-danger" onclick="confirmRevoke('${name}')">Revoke</button>
      </div>
    </div>`;
  }).join('');
}

// Initialize - Load data from backend
async function initializeApp() {
  try {
    // Load tools
    const tools = await getTools();
    if (Array.isArray(tools)) {
      toolsData = tools;
    }
    renderTools();

    // Load alerts
    const alerts = await getAlerts();
    if (Array.isArray(alerts)) {
      alertsData = alerts;
    }
    renderAlerts();

    // Load graph data
    const graph = await getGraph();
    if (graph) {
      graphData = graph;
      // Update graph nodes with real data if available
      if (graph.nodes && Array.isArray(graph.nodes)) {
        graphNodes.length = 0;
        const RISK_COLORS = {
          "Critical": "#ff2d55",
          "High": "#ffaa00",
          "Medium": "#00d4ff",
          "Low": "#00ff88",
        };
        graph.nodes.forEach((node, i) => {
          graphNodes.push({
            id: node.id,
            x: 0,
            y: 0,
            r: Math.max(8, 20 - i),
            color: RISK_COLORS[node.risk_label] || "#cccccc",
            label: node.name,
            risk: `${node.risk_score} ${node.risk_label}`,
            perms: node.permissions || [],
            type: node.category,
          });
        });
        if (graph.links && Array.isArray(graph.links)) {
          graphEdges.length = 0;
          graph.links.forEach(link => {
            const sourceIdx = graphNodes.findIndex(n => n.id === link.source);
            const targetIdx = graphNodes.findIndex(n => n.id === link.target);
            if (sourceIdx >= 0 && targetIdx >= 0) {
              graphEdges.push([sourceIdx, targetIdx]);
            }
          });
        }
      }
    }

    // Load dashboard
    const dashboard = await getDashboard();
    if (dashboard) {
      dashboardData = dashboard;
    }

    // Populate breach tool dropdown
    const breachToolSelect = document.getElementById('breach-tool');
    if (breachToolSelect && toolsData.length > 0) {
      breachToolSelect.innerHTML = toolsData
        .map(t => `<option value="${t.tool_id}">${t.name} (Risk: ${t.risk_score})</option>`)
        .join('');
    }
  } catch (err) {
    console.error('Error initializing app:', err);
  }

  // Canvas setup
  setTimeout(() => { const c = document.getElementById('mini-graph'); if (c) { const W = c.parentElement.offsetWidth - 40 || 360; c.width = W; } }, 100);
}

// ── Add Tool Modal ──────────────────────────────────────────────
function openAddToolModal() {
  const m = document.getElementById('add-tool-modal');
  m.style.display = 'flex';
  document.getElementById('at-name').value = '';
  document.getElementById('at-scopes').value = '';
  document.getElementById('at-systems').value = '';
}

function closeAddToolModal() {
  document.getElementById('add-tool-modal').style.display = 'none';
}

function submitAddTool() {
  const name = document.getElementById('at-name').value.trim();
  if (!name) { showToast('Tool name is required', 'warning'); return; }
  const cat = document.getElementById('at-cat').value;
  const scopes = document.getElementById('at-scopes').value.split(',').map(s => s.trim()).filter(Boolean);
  const systems = document.getElementById('at-systems').value.split(',').map(s => s.trim()).filter(Boolean);

  // Compute risk locally (mirrors backend RiskScorer)
  let score = 0;
  scopes.forEach(s => {
    const n = s.toLowerCase();
    if (['admin', 'full_access'].includes(n)) score += 25;
    else if (['write', 'delete'].includes(n)) score += 15;
    else if (['read', 'send'].includes(n)) score += 5;
  });
  const critSys = ['AWS', 'GitHub', 'MongoDB', 'Google Workspace'];
  systems.forEach(s => score += critSys.includes(s) ? 10 : 5);
  score = Math.min(score, 100);
  const label = score >= 80 ? 'Critical' : score >= 60 ? 'High' : score >= 40 ? 'Medium' : 'Low';

  const newTool = {
    tool_id: name.toLowerCase().replace(/\s+/g, '_'),
    name, category: cat,
    oauth_scopes: scopes,
    connected_systems: systems,
    risk_score: score,
    risk_label: label,
    last_active: new Date().toISOString(),
  };

  toolsData.unshift(newTool);
  renderTools();
  closeAddToolModal();
  showToast(`✓ ${name} connected successfully`, 'success');
}

// Close modal on backdrop click
document.getElementById('add-tool-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('add-tool-modal')) closeAddToolModal();
});

// Expose functions to window so inline onclick handlers work with type="module"
window.showPage = showPage;
window.toggleChip = toggleChip;
window.runSimulation = runSimulation;
window.filterAlerts = filterAlerts;
window.filterTools = filterTools;
window.confirmRevoke = confirmRevoke;
window.openReview = openReview;
window.resolveAlert = resolveAlert;
window.investigateAlert = investigateAlert;
window.openAddToolModal = openAddToolModal;
window.closeAddToolModal = closeAddToolModal;
window.submitAddTool = submitAddTool;

// Start the app
initializeApp();
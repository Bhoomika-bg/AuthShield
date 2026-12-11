import { getDashboard, getTools, getGraph, getAlerts, resetDemo, simulateBreach, resolveAlert as resolveAlertApi, revokeTool as revokeToolApi } from './src/services/api.js?v=3';

let dashboardData = null;
let toolsData = [];
let graphData = null;
let alertsData = [];
let lastOrgRiskScore = null;
const localToolIds = new Set();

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
const activeRiskLevels = new Set(['critical', 'high', 'medium', 'low']);
const activeToolTypes = new Set(['ai', 'productivity', 'dev', 'automation']);
const activePerms = new Set();

function toggleChip(el) {
  el.classList.toggle('active');
  const activeFilters = {
    risk: activeRiskLevels,
    type: activeToolTypes,
    permission: activePerms,
  }[el.dataset.filterGroup];
  if (!activeFilters) return;
  if (el.classList.contains('active')) activeFilters.add(el.dataset.filterValue);
  else activeFilters.delete(el.dataset.filterValue);
  applyGraphFilters();
}

function updateGraphStats(graph) {
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  const links = Array.isArray(graph.links) ? graph.links : [];
  const riskScore = node => Number(node.risk_score) || 0;
  const criticalCount = nodes.filter(node =>
    (node.risk_label || '').toLowerCase() === 'critical' || riskScore(node) >= 80
  ).length;
  const highRiskCount = nodes.filter(node =>
    (node.risk_label || '').toLowerCase() === 'critical' ||
    (node.risk_label || '').toLowerCase() === 'high' ||
    riskScore(node) >= 60
  ).length;
  const highestRiskNode = nodes.reduce(
    (highest, node) => !highest || riskScore(node) > riskScore(highest) ? node : highest,
    null
  );
  const sensitivityRank = { low: 0, medium: 1, high: 2, critical: 3 };
  const highestRiskLink = highestRiskNode
    ? links
      .filter(link => String(link.source) === String(highestRiskNode.id))
      .sort((a, b) =>
        (sensitivityRank[(b.sensitivity || '').toLowerCase()] || 0) -
        (sensitivityRank[(a.sensitivity || '').toLowerCase()] || 0)
      )[0]
    : null;

  document.getElementById('graph-node-count').textContent = nodes.length;
  document.getElementById('graph-critical-count').textContent = criticalCount;
  document.getElementById('graph-high-risk-count').textContent = highRiskCount;
  document.getElementById('graph-connection-count').textContent = links.length;
  document.getElementById('graph-highest-risk-path').textContent = highestRiskNode
    ? `${highestRiskNode.name}→${highestRiskLink ? highestRiskLink.target : '—'}`
    : '—';
}

function applyGraphFilters() {
  const canvas = document.getElementById('graph-canvas');
  if (!canvas || !canvas._init) return;

  const filterByType = activeToolTypes.size !== 4;
  canvas._visibleNodes = graphNodes.filter(n => {
    const risk = (n.riskLabel || 'low').toLowerCase();
    const typeAndName = `${n.type || ''} ${n.label || ''}`.toLowerCase();
    const scopes = (n.perms || []).map(scope => scope.toLowerCase());
    const matchesType = !filterByType || (
      (activeToolTypes.has('ai') && /\b(ai|llm)\b/.test(typeAndName)) ||
      (activeToolTypes.has('productivity') && typeAndName.includes('productivity')) ||
      (activeToolTypes.has('dev') && /\b(dev|developer|development|platform)\b/.test(typeAndName)) ||
      (activeToolTypes.has('automation') && typeAndName.includes('automation'))
    );
    const matchesPermission = activePerms.size === 0 || [...activePerms].some(permission => {
      if (permission === 'admin') return scopes.some(scope => /\badmin\b|full[_ -]?access/.test(scope));
      if (permission === 'write') return scopes.some(scope => /(?:^|[:_\s-])(write|delete|send)(?:$|[:_\s-])/.test(scope));
      return scopes.length > 0 && scopes.every(scope => /\bread\b/.test(scope));
    });
    return activeRiskLevels.has(risk) && matchesType && matchesPermission;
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
  { id: 0, x: 0, y: 0, r: 28, color: '#00c8f0', label: 'Org Hub', risk: '—', riskLabel: 'low', perms: ['admin:read'], type: 'core' },
  { id: 1, x: 0, y: 0, r: 22, color: '#ff2d55', label: 'Zapier', risk: '94 CRITICAL', riskLabel: 'critical', perms: ['admin:all', 'write:org', 'read:users'], type: 'automation' },
  { id: 2, x: 0, y: 0, r: 22, color: '#ff2d55', label: 'Copilot', risk: '88 CRITICAL', riskLabel: 'critical', perms: ['repo:all', 'secrets:read'], type: 'dev' },
  { id: 3, x: 0, y: 0, r: 20, color: '#ff2d55', label: 'Cursor AI', risk: '82 CRITICAL', riskLabel: 'critical', perms: ['fs:read', 'env:access'], type: 'dev' },
  { id: 4, x: 0, y: 0, r: 18, color: '#ffaa00', label: 'Notion', risk: '72 HIGH', riskLabel: 'high', perms: ['workspace:read', 'pages:edit'], type: 'productivity' },
  { id: 5, x: 0, y: 0, r: 18, color: '#ffaa00', label: 'Linear', risk: '61 HIGH', riskLabel: 'high', perms: ['issues:write', 'teams:read'], type: 'productivity' },
  { id: 6, x: 0, y: 0, r: 17, color: '#ffaa00', label: 'Jira', risk: '58 HIGH', riskLabel: 'high', perms: ['projects:write'], type: 'dev' },
  { id: 7, x: 0, y: 0, r: 16, color: '#ffaa00', label: 'Asana', risk: '54 HIGH', riskLabel: 'high', perms: ['tasks:all'], type: 'productivity' },
  { id: 8, x: 0, y: 0, r: 16, color: '#00c8f0', label: 'Vercel', risk: '42 MED', riskLabel: 'medium', perms: ['deploy:write'], type: 'dev' },
  { id: 9, x: 0, y: 0, r: 16, color: '#00c8f0', label: 'Figma', risk: '35 MED', riskLabel: 'medium', perms: ['files:read', 'comments:write'], type: 'design' },
  { id: 10, x: 0, y: 0, r: 16, color: '#00f090', label: 'Slack', risk: '38 LOW', riskLabel: 'low', perms: ['channels:read', 'messages:write'], type: 'comm' },
  { id: 11, x: 0, y: 0, r: 14, color: '#00f090', label: 'Google Drive', risk: '28 LOW', riskLabel: 'low', perms: ['files:read'], type: 'productivity' },
  { id: 12, x: 0, y: 0, r: 14, color: '#00f090', label: 'Loom', risk: '22 LOW', riskLabel: 'low', perms: ['videos:read'], type: 'productivity' },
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
  applyGraphFilters();
  const ctx = canvas.getContext('2d');
  let t = 0, hoveredNode = null;
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const visibleNodes = canvas._visibleNodes || graphNodes;
    const visibleNodeSet = new Set(visibleNodes);
    graphEdges.forEach(([a, b]) => {
      const n1 = graphNodes[a], n2 = graphNodes[b];
      if (!visibleNodeSet.has(n1) || !visibleNodeSet.has(n2)) return;
      ctx.beginPath();
      ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 0.4;
      const isAlert = (n1.color === '#ff2d55' || n2.color === '#ff2d55');
      ctx.strokeStyle = isAlert ? 'rgba(255,45,85,0.2)' : 'rgba(0,200,240,0.1)';
      ctx.lineWidth = 1;
      ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.stroke();
    });
    ctx.setLineDash([]);
    visibleNodes.forEach(n => {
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
    (canvas._visibleNodes || graphNodes).forEach(n => {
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

async function confirmRevoke(toolId) {
  const tool = toolsData.find(item => item.tool_id === toolId);
  if (!tool) {
    showToast('Tool not found', 'warning');
    return;
  }
  if (tool.is_revoked) {
    showToast(`Access for ${tool.name} is already revoked`, 'info');
    return;
  }
  if (!window.confirm(`Revoke access for "${tool.name}" in this demo?\nIts active alerts will be marked resolved.`)) {
    return;
  }

  try {
    const result = localToolIds.has(toolId)
      ? { resolved_alert_ids: [] }
      : await revokeToolApi(toolId);
    const resolvedIds = new Set(result.resolved_alert_ids || []);
    const resolvedAt = new Date().toISOString();
    let newlyResolvedCount = 0;
    alertsData = alertsData.map(alert => {
      if (!resolvedIds.has(alert.alert_id) || alert.is_resolved) return alert;
      newlyResolvedCount++;
      return { ...alert, is_resolved: true, resolved_at: resolvedAt };
    });
    tool.is_revoked = true;
    renderTools();
    renderTopRiskyTools();
    renderAlerts();
    showToast(
      `Access revoked for ${tool.name}; ${newlyResolvedCount} alert(s) moved to Resolved`,
      'success'
    );
  } catch (err) {
    showToast(`Error revoking ${tool.name}: ${err.message}`, 'error');
    console.error(err);
  }
}

function openReview(toolId) {
  const tool = toolsData.find(item => item.tool_id === toolId);
  if (!tool) {
    showToast('Tool details are unavailable', 'warning');
    return;
  }

  const relatedAlerts = alertsData.filter(
    alert => (alert.tool_name || '').toLowerCase() === tool.name.toLowerCase()
  );
  const activeAlerts = relatedAlerts.filter(alert => !alert.is_resolved);
  const lastActive = tool.last_active ? new Date(tool.last_active) : null;
  const lastActiveText = lastActive && !Number.isNaN(lastActive.getTime())
    ? lastActive.toLocaleString()
    : 'Not available';
  const relatedAlertsText = relatedAlerts.length
    ? relatedAlerts.map(alert => `${alert.severity}: ${alert.title} (${alert.is_resolved ? 'resolved' : 'open'})`).join('; ')
    : 'No related alerts';

  showToolDetails(
    'TOOL ACCESS REVIEW',
    tool.name,
    `<span class="risk-badge ${(tool.risk_label || 'low').toLowerCase()}">RISK ${escapeHtml(tool.risk_score)} · ${escapeHtml(tool.risk_label || 'Unknown')}</span>
     <span class="meta-chip">${tool.is_revoked ? 'REVOKED' : 'CONNECTED'}</span>`,
    tool.is_revoked
      ? 'Access has been revoked in this demo. Review the recorded permissions and related alerts below.'
      : "Review this tool's access, risk, and related alerts before deciding whether to revoke it.",
    [
      ['Tool ID', tool.tool_id],
      ['Category', tool.category || 'Not specified'],
      ['Access status', tool.is_revoked ? 'Revoked' : 'Connected'],
      ['Risk score', `${tool.risk_score} / 100 (${tool.risk_label})`],
      ['Last active', lastActiveText],
      ['OAuth scopes', Array.isArray(tool.oauth_scopes) && tool.oauth_scopes.length ? tool.oauth_scopes.join(', ') : 'Not available'],
      ['Connected systems', Array.isArray(tool.connected_systems) && tool.connected_systems.length ? tool.connected_systems.join(', ') : 'Not available'],
      [`Related alerts (${activeAlerts.length} active)`, relatedAlertsText],
    ]
  );
}

function runSimulation() {
  const tool = document.getElementById('breach-tool').value;
  const attackVector = document.getElementById('breach-vector').value;
  if (!tool) { showToast('Please select a tool', 'warning'); return; }
  const btn = document.querySelector('.sim-ctrl .btn-danger');
  if (btn) { btn.textContent = '⏳ Running…'; btn.disabled = true; }
  simulateBreach(tool, attackVector).then(result => {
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
  resolveAlertApi(alertId).then(() => {
    // Update local alert state
    const a = alertsData.find(x => x.alert_id === alertId);
    if (a) {
      a.is_resolved = true;
      a.resolved_at = new Date().toISOString();
    }
    showToast(`✓ Alert ${alertId} marked resolved`, 'success');
    renderAlerts();
  }).catch(err => {
    showToast(`Error resolving alert: ${err.message}`, 'error');
  });
}

function investigateAlert(alertId) {
  const a = alertsData.find(x => x.alert_id === alertId);
  if (!a) {
    showToast(`Alert ${alertId} was not found`, 'warning');
    return;
  }

  const tool = toolsData.find(
    item => (item.name || '').toLowerCase() === (a.tool_name || '').toLowerCase()
  );
  const severity = (a.severity || 'Unknown').toLowerCase();
  const resolved = Boolean(a.is_resolved);
  const createdAt = a.created_at ? new Date(a.created_at) : null;
  const createdAtText = createdAt && !Number.isNaN(createdAt.getTime())
    ? createdAt.toLocaleString()
    : 'Not available';
  const detailRows = [
    ['Alert ID', a.alert_id],
    ['Alert type', a.type || 'Not specified'],
    ['Status', resolved ? 'Resolved' : 'Open'],
    ['Detected', createdAtText],
    ['Tool category', tool ? tool.category : 'Tool details unavailable'],
    ['Risk score', tool ? `${tool.risk_score} / 100 (${tool.risk_label})` : 'Not available'],
    ['Connected systems', tool && Array.isArray(tool.connected_systems) && tool.connected_systems.length ? tool.connected_systems.join(', ') : 'Not available'],
    ['OAuth scopes', tool && Array.isArray(tool.oauth_scopes) && tool.oauth_scopes.length ? tool.oauth_scopes.join(', ') : 'Not available'],
  ];

  showToolDetails(
    'ALERT INVESTIGATION',
    a.title || 'Alert details',
    `<span class="sev-badge ${resolved ? 'resolved' : severity}">${resolved ? 'RESOLVED' : escapeHtml(a.severity || 'UNKNOWN')}</span>
     <span class="meta-chip">${escapeHtml(a.tool_name || 'Unknown tool')}</span>`,
    a.description || 'No description is available for this alert.',
    detailRows
  );
}

function showToolDetails(eyebrow, title, badgesHtml, description, detailRows) {
  const modal = document.getElementById('alert-investigation-modal');
  document.getElementById('investigation-eyebrow').textContent = eyebrow;
  document.getElementById('investigation-title').textContent = title;
  document.getElementById('investigation-description').textContent = description;
  document.getElementById('investigation-badges').innerHTML = badgesHtml;
  document.getElementById('investigation-details').innerHTML = detailRows.map(([label, value]) => `
    <div class="investigation-detail">
      <div class="investigation-detail-label">${escapeHtml(label)}</div>
      <div class="investigation-detail-value">${escapeHtml(value)}</div>
    </div>
  `).join('');
  investigationPreviousFocus = document.activeElement;
  modal.style.display = 'flex';
  modal.setAttribute('aria-hidden', 'false');
  document.getElementById('close-investigation').focus();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

let investigationPreviousFocus = null;
function closeInvestigation() {
  const modal = document.getElementById('alert-investigation-modal');
  modal.style.display = 'none';
  modal.setAttribute('aria-hidden', 'true');
  if (investigationPreviousFocus && investigationPreviousFocus.isConnected) {
    investigationPreviousFocus.focus();
  }
}

function renderAlerts() {
  const list = document.getElementById('alerts-list');
  if (!list) return;
  const alertCounts = {
    all: alertsData.length,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    resolved: alertsData.filter(a => a.is_resolved).length,
  };
  alertsData.forEach(a => {
    if (a.is_resolved) return;
    const severity = (a.severity || '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(alertCounts, severity)) {
      alertCounts[severity]++;
    }
  });
  document.querySelectorAll('.filter-tab[data-alert-filter]').forEach(tab => {
    const filter = tab.dataset.alertFilter;
    const label = tab.textContent.replace(/\s*\(\d+\)$/, '');
    tab.textContent = `${label} (${alertCounts[filter]})`;
  });
  document.getElementById('dashboard-active-alerts').textContent =
    String(alertCounts.critical + alertCounts.high + alertCounts.medium + alertCounts.low);
  document.getElementById('dashboard-resolved-alerts').textContent =
    `${alertCounts.resolved} resolved`;
  renderDashboardMetrics(alertCounts);
  renderDashboardAlerts();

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

function renderDashboardMetrics() {
  const connectedTools = toolsData.filter(tool => !tool.is_revoked);
  const revokedCount = toolsData.length - connectedTools.length;
  const toolSummary = `${connectedTools.length} connected · ${revokedCount} revoked · ${toolsData.length} total`;
  const severityWeights = { critical: 8, high: 5, medium: 3, low: 1 };
  const getAlertWeight = alert => severityWeights[(alert.severity || '').toLowerCase()] || 0;
  const totalAlertWeight = alertsData.reduce((total, alert) => total + getAlertWeight(alert), 0);
  const activeAlertWeight = alertsData.reduce(
    (total, alert) => total + (alert.is_resolved ? 0 : getAlertWeight(alert)),
    0
  );
  const alertPressure = totalAlertWeight ? (activeAlertWeight / totalAlertWeight) * 100 : 0;
  const averageToolRisk = connectedTools.length
    ? connectedTools.reduce((total, tool) => total + (Number(tool.risk_score) || 0), 0) / connectedTools.length
    : 0;
  const riskScore = Math.max(0, Math.min(100, Math.round(averageToolRisk * 0.4 + alertPressure * 0.6)));

  const criticalAlertToolNames = new Set(
    alertsData
      .filter(alert => (alert.severity || '').toLowerCase() === 'critical')
      .map(alert => (alert.tool_name || '').toLowerCase())
  );
  const activeCriticalToolNames = new Set(
    alertsData
      .filter(alert => !alert.is_resolved && (alert.severity || '').toLowerCase() === 'critical')
      .map(alert => (alert.tool_name || '').toLowerCase())
  );
  const criticalToolCount = connectedTools.filter(tool => {
    const name = (tool.name || '').toLowerCase();
    return activeCriticalToolNames.has(name) ||
      ((Number(tool.risk_score) || 0) >= 80 && !criticalAlertToolNames.has(name));
  }).length;
  const resolvedCriticalCount = alertsData.filter(
    alert => alert.is_resolved && (alert.severity || '').toLowerCase() === 'critical'
  ).length;
  const connectedSystems = new Set();
  connectedTools.forEach(tool => {
    if (Array.isArray(tool.connected_systems)) {
      tool.connected_systems.forEach(system => connectedSystems.add(system));
    }
  });

  document.getElementById('dashboard-connected-tools').textContent = String(connectedTools.length);
  document.getElementById('dashboard-revoked-tools').textContent =
    `${revokedCount} revoked · ${toolsData.length} total`;
  document.getElementById('alerts-tool-counts').textContent = toolSummary;
  document.getElementById('tools-tool-counts').textContent = toolSummary;
  document.getElementById('dashboard-critical-tools').textContent = String(criticalToolCount);
  document.getElementById('dashboard-critical-resolved').textContent =
    `${resolvedCriticalCount} critical alerts resolved`;
  document.getElementById('dashboard-systems-protected').textContent = String(connectedSystems.size);

  const scoreElement = document.getElementById('dashboard-risk-score');
  const riskArc = document.getElementById('dashboard-risk-arc');
  const riskLabel = document.getElementById('dashboard-risk-label');
  const riskTrend = document.getElementById('dashboard-risk-trend');
  const riskClass = riskScore >= 80 ? 'critical' : riskScore >= 60 ? 'high' : riskScore >= 40 ? 'medium' : 'low';
  const riskColors = { critical: '#ff2d55', high: '#ff2d55', medium: '#ffaa00', low: '#00f090' };
  const riskNames = { critical: 'Critical Risk', high: 'High Risk', medium: 'Moderate Risk', low: 'Low Risk' };

  scoreElement.textContent = String(riskScore);
  scoreElement.setAttribute('fill', riskColors[riskClass]);
  const arcLength = riskArc.getTotalLength();
  riskArc.setAttribute('stroke-dasharray', `${arcLength * riskScore / 100} ${arcLength}`);
  riskLabel.className = `gauge-tag ${riskClass}`;
  riskLabel.textContent = `⚠ ${riskNames[riskClass]}`;

  if (lastOrgRiskScore === null) {
    riskTrend.textContent = 'Weighted tools and active alerts';
  } else if (riskScore > lastOrgRiskScore) {
    riskTrend.textContent = `↑ ${riskScore - lastOrgRiskScore} since last update`;
  } else if (riskScore < lastOrgRiskScore) {
    riskTrend.textContent = `↓ ${lastOrgRiskScore - riskScore} since last update`;
  } else {
    riskTrend.textContent = 'No risk score change';
  }
  lastOrgRiskScore = riskScore;
}

function renderDashboardAlerts() {
  const list = document.getElementById('dashboard-recent-alerts');
  const countBadge = document.getElementById('dashboard-recent-alerts-count');
  if (!list || !countBadge) return;

  const activeCount = alertsData.filter(alert => !alert.is_resolved).length;
  countBadge.textContent = `${activeCount} Active`;
  countBadge.classList.toggle('red', activeCount > 0);
  countBadge.classList.toggle('cyan', activeCount === 0);

  const recentAlerts = alertsData.slice().sort((a, b) => {
    const timestamp = alert => {
      const date = new Date(alert.resolved_at || alert.created_at || 0);
      return Number.isNaN(date.getTime()) ? 0 : date.getTime();
    };
    return timestamp(b) - timestamp(a);
  }).slice(0, 5);

  if (!recentAlerts.length) {
    list.innerHTML = '<div class="dashboard-alert-empty">No alerts to display</div>';
    return;
  }

  list.innerHTML = recentAlerts.map(alert => {
    const resolved = Boolean(alert.is_resolved);
    const severity = (alert.severity || 'low').toLowerCase();
    const indicator = resolved ? 'resolved' : severity;
    const status = resolved ? 'RESOLVED' : severity.toUpperCase();
    const occurredAt = alert.resolved_at || alert.created_at;
    const date = occurredAt ? new Date(occurredAt) : null;
    const timestamp = date && !Number.isNaN(date.getTime())
      ? date.toLocaleString()
      : 'Time unavailable';

    return `
      <div class="alert-item">
        <div class="alert-sev ${indicator}"></div>
        <div>
          <div class="alert-title">${escapeHtml(alert.tool_name || 'Unknown tool')} — ${escapeHtml(alert.title || 'Security alert')}</div>
          <div class="alert-meta">${status} · ${escapeHtml(timestamp)}</div>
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

function renderTopRiskyTools() {
  const body = document.getElementById('top-risky-tools');
  if (!body) return;
  const topTools = toolsData
    .filter(tool => !tool.is_revoked)
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 5);

  if (!topTools.length) {
    body.innerHTML = '<tr><td colspan="5">No tools connected</td></tr>';
    return;
  }

  body.innerHTML = topTools.map(tool => {
    const score = Math.max(0, Math.min(Number(tool.risk_score) || 0, 100));
    const riskBand = score >= 60 ? 'high' : score >= 40 ? 'medium' : 'low';
    const icon = TOOL_ICONS[tool.category] || '⚙️';
    const scopes = Array.isArray(tool.oauth_scopes) ? tool.oauth_scopes.join(' · ') : '';
    const systems = Array.isArray(tool.connected_systems) ? tool.connected_systems.length : 0;
    let action;
    if (tool.is_revoked) {
      action = '<span class="tool-revoked-label">Revoked</span>';
    } else if (score >= 80) {
      action = `<button class="btn btn-danger" onclick="confirmRevoke('${escapeHtml(tool.tool_id)}')">Revoke</button>`;
    } else {
      action = `<button class="btn btn-ghost" onclick="openReview('${escapeHtml(tool.tool_id)}')">Review</button>`;
    }

    return `
      <tr>
        <td><div class="tool-name-cell"><div class="tool-icon" style="background:rgba(0,200,240,0.1)">${icon}</div>${escapeHtml(tool.name)}</div></td>
        <td><span class="scope-badge">${escapeHtml(scopes || 'No scopes')}</span></td>
        <td><div class="risk-bar-wrap"><div class="risk-bar ${riskBand}" style="width:${score}%"></div></div>
          <span class="risk-score-label ${riskBand}">${score}</span></td>
        <td><span class="connection-count">${systems} systems</span></td>
        <td>${action}</td>
      </tr>`;
  }).join('');
}

function renderTools() {
  const grid = document.getElementById('tools-grid');
  renderTopRiskyTools();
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
        <button class="btn btn-ghost" onclick="openReview('${escapeHtml(t.tool_id)}')">Review</button>
        ${t.is_revoked
          ? '<button class="btn btn-ghost" disabled>Revoked</button>'
          : `<button class="btn btn-danger" onclick="confirmRevoke('${escapeHtml(t.tool_id)}')">Revoke</button>`}
      </div>
    </div>`;
  }).join('');
}

// Initialize - Load data from backend
async function initializeApp() {
  try {
    await resetDemo();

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
      updateGraphStats(graph);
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
            riskLabel: node.risk_label,
            perms: node.permissions || (toolsData.find(tool => tool.tool_id === node.id) || {}).oauth_scopes || [],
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
        applyGraphFilters();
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
    showToast(`Error initializing demo: ${err.message}`, 'error');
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
    is_revoked: false,
  };

  localToolIds.add(newTool.tool_id);
  toolsData.unshift(newTool);
  renderTools();
  renderDashboardMetrics();
  closeAddToolModal();
  showToast(`✓ ${name} connected successfully`, 'success');
}

// Close modal on backdrop click
document.getElementById('add-tool-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('add-tool-modal')) closeAddToolModal();
});

document.getElementById('close-investigation').addEventListener('click', closeInvestigation);
document.getElementById('done-investigation').addEventListener('click', closeInvestigation);
document.getElementById('alert-investigation-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('alert-investigation-modal')) closeInvestigation();
});
document.addEventListener('keydown', e => {
  const modal = document.getElementById('alert-investigation-modal');
  if (e.key === 'Escape' && modal.getAttribute('aria-hidden') === 'false') {
    closeInvestigation();
  }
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
/* Hangar6 mockup helpers: HTML strings shared by the previews. */
(function () {
  var P = {
    check: '<path d="M3 8.5l3.2 3L13 4.5"/>',
    x: '<path d="M4 4l8 8M12 4l-8 8"/>',
    warn: '<path d="M8 2l6.5 11.5h-13z"/><path d="M8 6.5v3.2M8 11.6v.1"/>',
    err: '<path d="M5.2 1.8h5.6l3.4 3.4v5.6l-3.4 3.4H5.2l-3.4-3.4V5.2z"/><path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4"/>',
    info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.9v.1"/>',
    ok: '<circle cx="8" cy="8" r="6.2"/><path d="M5.2 8.3l2 1.9 3.6-4"/>',
    dash: '<circle cx="8" cy="8" r="6.2" stroke-dasharray="2.4 2.4"/>',
    spin: '<path d="M8 1.8a6.2 6.2 0 1 1-6.2 6.2"/>',
    hour: '<path d="M4 2h8M4 14h8M5 2c0 3 3 4 3 6s-3 3-3 6M11 2c0 3-3 4-3 6s3 3 3 6"/>',
    lock: '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2"/>',
    down: '<path d="M4 6l4 4 4-4"/>',
    copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5v-1h-8v8h1"/>'
  };
  function icon(n, cls) {
    return '<svg class="' + (cls || 'i') + (n === 'spin' ? ' spin' : '') + '" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[n] + '</svg>';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function btn(label, o) {
    o = o || {};
    return '<button type="button" class="btn ' + (o.kind || '') + (o.focus ? ' focus' : '') + (o.sm ? ' sm' : '') + (o.wide ? ' wide' : '') + '"' +
      (o.disabled || o.busy ? ' disabled' : '') + (o.busy ? ' aria-busy="true"' : '') + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : '') + '>' +
      (o.busy ? icon('spin') : '') + (o.icon ? icon(o.icon) : '') + esc(label) + '</button>';
  }
  function ferr(t) { return '<div class="ferr" role="alert">' + icon('err') + '<span>' + esc(t) + '</span></div>'; }
  /* o: value, mask, select, error, focus, off, mono, placeholder */
  function input(o) {
    o = o || {};
    var v = o.mask ? (o.value ? '••••••••••' : '') : esc(o.value || '');
    if (!v && o.placeholder) v = '<span class="muted">' + esc(o.placeholder) + '</span>';
    return '<span class="input' + (o.select ? ' select' : '') + (o.error ? ' invalid' : '') + (o.focus ? ' focus' : '') + (o.off ? ' off' : '') + (o.mono ? ' mono' : '') + '">' +
      '<span>' + (v || '&nbsp;') + '</span>' + (o.select ? icon('down') : '') + '</span>';
  }
  function field(label, o) {
    o = o || {};
    return '<div class="field"><span class="label">' + esc(label) + '</span>' + input(o) + (o.error ? ferr(o.error) : '') + '</div>';
  }
  function checkbox(label, on) { return '<span class="check"><span class="box' + (on ? ' on' : '') + '" role="checkbox" aria-checked="' + !!on + '">' + (on ? icon('check') : '') + '</span>' + esc(label) + '</span>'; }
  function tabs(list, active) { return '<div role="tablist" class="tabs">' + list.map(function (t) { return '<button type="button" role="tab" class="tab" aria-selected="' + (t === active) + '">' + t + '</button>'; }).join('') + '</div>'; }
  var TONE = { success: 'ok', error: 'err', warning: 'warn', neutral: 'info', info: 'info' };
  function badge(text, tone, ic) { return '<span class="badge ' + tone + '">' + icon(ic || TONE[tone]) + esc(text) + '</span>'; }
  function banner(tone, html, o) {
    o = o || {};
    return '<div class="banner ' + tone + '" role="' + (o.role || (tone === 'error' ? 'alert' : 'note')) + '">' + icon(TONE[tone]) + '<div>' + html + '</div></div>';
  }
  function code(text, o) {
    o = o || {};
    return '<pre class="code">' + (o.html || esc(text)) + (o.nocopy ? '' : btn('Copy', { sm: true, icon: 'copy' })) + '</pre>';
  }
  var STEP_ICON = { pending: 'dash', running: 'spin', ok: 'ok', waiting: 'hour', failed: 'err' };
  var STEPS = ['Create key and CSR', 'Request reissue at Namecheap', 'Write validation CNAME', 'Wait for issuance', 'Download and verify certificate', 'Remove validation CNAME', 'Deploy to hosts'];
  function steps(statuses, only) {
    return '<ol class="steps" aria-label="Steps">' + statuses.map(function (s, i) {
      return '<li class="step ' + s + '"><span class="n">' + (i + 1) + '</span>' + icon(STEP_ICON[s], 's') + '<span>' + (only ? only[i] : STEPS[i]) + '</span><span class="w">' + s + '</span></li>';
    }).join('') + '</ol>';
  }
  function status(level, text) {
    level = level || 'info';
    return '<footer class="status ' + (level === 'info' ? '' : level) + '" role="status">' + icon(TONE[level]) + '<span>' + esc(text || 'Ready') + '</span></footer>';
  }
  function side(label, o) {
    o = o || {};
    return '<button type="button" class="side' + (o.active ? ' active' : '') + (o.hover ? ' hover' : '') + '"><span>' + esc(label) + '</span>' +
      (o.failed ? '<span class="fail">' + icon('err') + '<span>(failed: ' + esc(o.failed) + ')</span></span>' : '') + '</button>';
  }
  function sidebar(active, failed) {
    return '<nav class="sidebar" aria-label="Tools"><div class="brand"><img alt="" src="' + H.ICON + '">Hangar6</div>' +
      '<div class="nav">' + side('Certificates', { active: active === 'cert', failed: failed }) + '</div>' +
      '<div class="nav bottom">' + side('Settings', { active: active === 'settings' }) + side('Lock now') + side('Logs', { active: active === 'logs' }) + '</div></nav>';
  }
  function shell(o) {
    return '<div class="window' + (o.tall ? ' tall' : '') + '"><div class="wbody">' + sidebar(o.active, o.failed) +
      '<main class="content">' + o.body + '</main></div>' + status(o.level, o.status) +
      (o.dialog ? '<div class="scrim">' + o.dialog + '</div>' : '') + '</div>';
  }
  function gate(html) { return '<div class="window"><div class="center"><img class="mascot" alt="" src="' + H.ICON + '"><div class="col">' + html + '</div></div></div>'; }
  function pane(html, w) { return '<div class="pane" style="width:' + (w || 1100) + 'px">' + html + '</div>'; }
  /* every frame is drawn twice: light, then dark */
  function board(list) {
    var el = document.getElementById('r');
    el.className = 'h6board';
    el.innerHTML = list.map(function (f) {
      return ['light', 'dark'].map(function (t) {
        return '<section class="h6frame" data-theme="' + t + '"><div class="cap" style="background:var(--bg);padding:4px 8px">' + esc(f[0]) + ' · ' + t + '</div><div class="h6">' + f[1] + '</div></section>';
      }).join('');
    }).join('');
  }
  var H = { icon: icon, btn: btn, ferr: ferr, input: input, field: field, checkbox: checkbox, tabs: tabs, badge: badge, banner: banner, code: code, steps: steps, status: status, side: side, sidebar: sidebar, shell: shell, gate: gate, pane: pane, board: board, ICON: '' };
  window.Hangar6 = H;
})();

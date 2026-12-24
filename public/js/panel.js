'use strict';
/* Painel do KEY MANAGER 2.0. Nenhuma senha ou regra mora aqui: tudo é pedido ao servidor.
   Dados vindos do servidor entram só por textContent/atributos (nunca innerHTML). */
(() => {
  const $app = document.getElementById('app'), DAY = 86400000;
  let me = null, view = 'dash', online = true, seq = 0;

  /* ---------------------------------------------------------------- base */
  function h(tag, a, kids) {
    const e = document.createElement(tag);
    if (a != null && (Array.isArray(a) || typeof a !== 'object' || a.nodeType)) { kids = a; a = {}; }
    a = a || {};
    Object.keys(a).forEach(k => { const v = a[k]; if (v == null || v === false) return; if (k === 'class') e.className = v; else if (k === 'on') Object.keys(v).forEach(ev => e.addEventListener(ev, v[ev])); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); });
    (function add(list) { [].concat(list == null ? [] : list).forEach(c => { if (Array.isArray(c)) return add(c); if (c == null || c === false) return; e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); }); })(kids);
    return e;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, a) { const e = document.createElementNS(NS, tag); Object.keys(a || {}).forEach(k => e.setAttribute(k, a[k])); return e; }
  const IC = {
    dash: ['M3 3h7v9H3z', 'M14 3h7v5h-7z', 'M14 12h7v9h-7z', 'M3 16h7v5H3z'], plus: ['M12 5v14', 'M5 12h14'], key: ['M21 2l-9.6 9.6', 'M15.5 7.5l3 3L22 7l-3-3', 'M13 15.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z'],
    users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
    refresh: ['M3 12a9 9 0 0 1 15-6.7L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-15 6.7L3 16', 'M3 21v-5h5'], hist: ['M12 7v5l3 2', 'M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
    set: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'], out: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.3-4.3'], copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'], eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
    eyeoff: ['M17.9 17.9A10.1 10.1 0 0 1 12 19c-6 0-10-7-10-7a18 18 0 0 1 4.1-5', 'M9.9 5.2A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-2.2 3.2', 'M1 1l22 22', 'M10 10a3 3 0 0 0 4 4'],
    shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'], check: ['M20 6L9 17l-5-5'], x: ['M18 6L6 18', 'M6 6l12 12'], lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4'],
    phone: ['M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z', 'M11 18h2'], camera: ['M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z', 'M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
    trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'], more: ['M5 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0z', 'M11 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0z', 'M17 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0z'],
    chevL: ['M15 18l-6-6 6-6'], chevR: ['M9 18l6-6-6-6'], alert: ['M12 9v4', 'M12 17h.01', 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'], bolt: ['M13 2L3 14h9l-1 8 10-12h-9z'],
    inf: ['M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8'], ban: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M4.9 4.9l14.2 14.2'], clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
    user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'], link: ['M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1', 'M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1'],
    edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'], layers: ['M12 2l10 5-10 5L2 7z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'], act: ['M22 12h-4l-3 9L9 3l-3 9H2'], menu: ['M3 6h18', 'M3 12h18', 'M3 18h18'],
    server: ['M2 4h20v7H2z', 'M2 13h20v7H2z', 'M6 8h.01', 'M6 17h.01'], gift: ['M20 12v10H4V12', 'M2 7h20v5H2z', 'M12 22V7', 'M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7z', 'M12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z'], star: ['M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z']
  };
  const ic = (n, cls) => { const s = svg('svg', { viewBox: '0 0 24 24', class: 'i' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' }); (IC[n] || IC.key).forEach(d => s.appendChild(svg('path', { d }))); return s; };
  const fmtD = t => t ? new Date(t).toLocaleDateString('pt-BR') : '—';
  const fmtDT = t => t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const fmtT = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function ago(t) { if (!t) return '—'; const s = Math.max(0, (Date.now() - t) / 1000); if (s < 60) return 'agora'; if (s < 3600) return 'há ' + Math.floor(s / 60) + ' min'; if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h'; if (s < 86400 * 30) return 'há ' + Math.floor(s / 86400) + ' d'; return fmtD(t); }
  function dayLabel(t) { const d = new Date(t), n = new Date(), k = x => x.toDateString(); if (k(d) === k(n)) return 'Hoje'; if (k(d) === k(new Date(n - DAY))) return 'Ontem'; return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }); }
  const STAT = { active: 'Ativa', available: 'Disponível', expired: 'Expirada', revoked: 'Revogada', consumed: 'Somada', none: 'Sem KEY' };
  const tag = (s, txt) => h('span', { class: 'tag t-' + s, text: txt || STAT[s] || s });
  const planOf = k => (k.kind === 'perm' || k.permanent) ? 'Permanente' : ((k.days || k.plan) ? (k.days || k.plan) + ' dias' : '—');
  const EV = {
    created: ['KEY gerada', 'plus', '--c:#ff6a73'], activated: ['KEY ativada', 'check', '--c:#34d399'], renewed: ['Acesso renovado', 'refresh', '--c:#62b3ff'], assigned: ['KEY vinculada pelo admin', 'link', '--c:#62b3ff'], expired: ['KEY expirou', 'clock', '--c:#f5b53d'],
    revoked: ['KEY revogada', 'ban', '--c:#ff6670'], unrevoked: ['KEY reativada', 'check', '--c:#34d399'], duration_changed: ['Duração alterada', 'edit', '--c:#f5b53d'], reuse_attempt: ['Tentativa de reuso', 'alert', '--c:#ff6670'], activation_failed: ['Ativação recusada', 'alert', '--c:#ff6670'],
    account_created: ['Conta criada', 'user', '--c:#c9a8ff'], account_recovered: ['Conta recuperada', 'lock', '--c:#c9a8ff'], recovery_rotated: ['Código de recuperação trocado', 'lock', '--c:#c9a8ff'], device_linked: ['Aparelho vinculado', 'phone', '--c:#34d399'],
    device_unlinked: ['Aparelho desvinculado', 'phone', '--c:#ff6670'], device_blocked: ['Aparelho bloqueado (limite cheio)', 'phone', '--c:#ff6670'], device_limit: ['Limite de aparelhos alterado', 'phone', '--c:#f5b53d'], profile_updated: ['Perfil atualizado', 'user', '--c:#62b3ff']
  };
  function evDesc(e) { const p = []; if (e.hint) p.push('KEY …' + e.hint); if (e.account_id) p.push('conta ' + e.account_id); if (e.days) p.push((e.type === 'device_limit' ? e.days + ' aparelho(s)' : '+' + e.days + ' dias')); if (e.detail) p.push(e.detail); return p.join(' · '); }

  function toast(m, bad) {
    const t = h('div', { class: 'toast' + (bad ? ' err' : ''), role: 'status' }, [h('span', { class: 'tic' }, ic(bad ? 'x' : 'check')), h('span', { text: m })]);
    document.getElementById('toasts').appendChild(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 3600);
  }
  function api(method, path, body) {
    const o = { method, headers: { 'X-Requested-With': 'keymanager' }, credentials: 'same-origin' };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/api/admin' + path, o).then(r => { online = true; return r.json().catch(() => ({})).then(j => { if (r.status === 401 && me) { me = null; login('Sessão expirada. Entre novamente.'); } if (!r.ok) { const e = new Error(j.error || 'Erro ' + r.status); e.status = r.status; throw e; } return j; }); }, () => { online = false; throw new Error('Não foi possível conectar ao servidor.'); });
  }
  function copy(txt) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Copiado.'), () => { const t = h('textarea', { text: txt }); document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('Copiado.'); } catch (e) { toast('Não foi possível copiar.', true); } t.remove(); }); }
  function busy(btn, p, quiet) { btn.disabled = true; const sp = h('span', { class: 'spin' }); btn.prepend(sp); const done = () => { btn.disabled = false; sp.remove(); }; return p.then(r => { done(); return r; }, e => { done(); if (!quiet) toast(e.message, true); throw e; }); }
  const skel = () => h('div', { class: 'skgrid' }, [1, 2, 3, 4, 5, 6].map(() => h('div', { class: 'sk' })));
  const emptyBox = (icon, title, text) => h('div', { class: 'empty' }, [h('div', { class: 'ic' }, ic(icon)), h('b', { text: title }), h('span', { text })]);
  const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?';
  /* avatar: foto do servidor (autenticada por cookie) ou iniciais. Só pede a imagem quando sabe que existe. */
  function ava(o, size) {
    const cls = 'ava' + (size ? ' ' + size : '');
    if (o.dataUrl) return h('img', { class: cls, src: o.dataUrl, alt: '' });
    if (o.has && o.account) return h('img', { class: cls, src: '/api/admin/avatar/account/' + o.account + '?v=' + (o.ver || 0), alt: '' });
    if (o.has && o.keyId) return h('img', { class: cls, src: '/api/admin/avatar/key/' + o.keyId + '?v=' + (o.ver || 0), alt: '' });
    return h('div', { class: cls, text: initials(o.name || o.account) });
  }

  /* ---------------------------------------------------------------- modal / menu */
  function modal(opts) {
    const close = () => { m.remove(); document.removeEventListener('keydown', esc); }, esc = e => { if (e.key === 'Escape') close(); };
    const body = h('div', { class: 'mb' }, opts.body), foot = opts.actions ? h('div', { class: 'mf' }, opts.actions(close)) : null;
    const m = h('div', { class: 'modal', on: { mousedown: e => { if (e.target === m) close(); } } }, h('div', { class: 'mbox' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' }, [h('div', { class: 'mh' }, [h('h3', { text: opts.title }), h('button', { class: 'btn ico ghost', 'aria-label': 'Fechar', on: { click: close } }, ic('x'))]), opts.tabs || null, body, foot]));
    document.body.appendChild(m); document.addEventListener('keydown', esc); return { close, body, el: m, foot };
  }
  function confirmBox(title, text, okLabel, fn, danger) {
    modal({ title, body: h('p', { class: 'help', text }), actions: close => [h('button', { class: 'btn', text: 'Cancelar', on: { click: close } }), h('button', { class: 'btn ' + (danger ? 'bad' : 'pri'), text: okLabel, on: { click: e => { busy(e.currentTarget, fn()).then(close, () => {}); } } })] });
  }
  function daysBox(title, help, fn, allowPerm, label) {
    const i = h('input', { class: 'in', placeholder: allowPerm ? 'Dias ou "perm"' : 'Quantidade de dias', inputmode: 'numeric' });
    modal({ title, body: h('div', { class: 'fld' }, [h('p', { class: 'help', text: help }), i]), actions: close => [h('button', { class: 'btn', text: 'Cancelar', on: { click: close } }), h('button', { class: 'btn pri', text: label || 'Confirmar', on: { click: e => { let v = i.value.trim().toLowerCase(); v = v.indexOf('perm') === 0 && allowPerm ? 'permanent' : parseInt(v, 10); if (!v) return toast('Informe os dias.', true); busy(e.currentTarget, fn(v)).then(close, () => {}); } } })] });
    setTimeout(() => i.focus(), 60);
  }
  function popMenu(btn, items) {
    document.querySelectorAll('.pop').forEach(x => x.remove());
    const m = h('div', { class: 'pop' }, items.map(it => it === '-' ? h('hr') : h('button', { class: it.bad ? 'bad' : '', on: { click: () => { m.remove(); it.fn(); } } }, [ic(it.icon || 'more'), it.label])));
    document.body.appendChild(m); const r = btn.getBoundingClientRect(), w = m.offsetWidth, hh = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = (r.bottom + hh + 12 > innerHeight ? Math.max(8, r.top - hh - 6) : r.bottom + 6) + 'px';
    setTimeout(() => document.addEventListener('click', function f() { m.remove(); document.removeEventListener('click', f); }, { once: true }), 0);
  }

  /* ---------------------------------------------------------------- foto de perfil (reduz no navegador; o servidor valida de novo) */
  function fileToAvatar(file) {
    return new Promise((ok, no) => {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return no(new Error('Use uma imagem PNG, JPEG ou WebP.'));
      if (file.size > 8 * 1048576) return no(new Error('Imagem grande demais (máximo 8 MB).'));
      const fr = new FileReader(); fr.onerror = () => no(new Error('Não foi possível ler o arquivo.'));
      fr.onload = () => { const im = new Image(); im.onerror = () => no(new Error('Imagem inválida.')); im.onload = () => { const s = Math.min(im.width, im.height), c = h('canvas', { width: 256, height: 256 }), g = c.getContext('2d'); g.fillStyle = '#14141b'; g.fillRect(0, 0, 256, 256); g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 256, 256); ok(c.toDataURL('image/jpeg', .86)); }; im.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  function photoPicker(init, nameFn) {
    let val; const prev = h('div'), file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true }), rm = h('button', { class: 'btn sm bad', type: 'button', on: { click: () => { val = null; draw(); } } }, [ic('trash'), 'Remover']);
    function draw() { const has = val === undefined ? !!(init && (init.dataUrl || init.has)) : !!val; prev.replaceChildren(val ? ava({ dataUrl: val }, 'xl') : (val === undefined && init && (init.dataUrl || init.has)) ? ava(init, 'xl') : ava({ name: nameFn() }, 'xl')); rm.style.display = has ? '' : 'none'; }
    file.addEventListener('change', () => { const f = file.files[0]; if (!f) return; fileToAvatar(f).then(d => { val = d; draw(); }, e => toast(e.message, true)); file.value = ''; });
    draw();
    return { el: h('div', { class: 'photo' }, [prev, h('div', { class: 'acts' }, [h('button', { class: 'btn sm', type: 'button', on: { click: () => file.click() } }, [ic('camera'), 'Enviar foto']), rm, file])]), get: () => val, redraw: draw };
  }

  /* ---------------------------------------------------------------- login */
  function login(msg) {
    const pw = h('input', { class: 'in', type: 'password', autocomplete: 'current-password', placeholder: 'Digite sua senha', 'aria-label': 'Senha do administrador' }), er = h('div'), st = h('div', { class: 'authline' });
    const eye = h('button', { type: 'button', 'aria-label': 'Mostrar ou ocultar senha', on: { click: () => { const s = pw.type === 'password'; pw.type = s ? 'text' : 'password'; eye.replaceChildren(ic(s ? 'eyeoff' : 'eye')); pw.focus(); } } }, ic('eye'));
    const go = h('button', { class: 'btn pri lg', type: 'submit' }, [ic('lock'), 'ENTRAR']);
    function showErr(t) { er.replaceChildren(t ? h('div', { class: 'errbox err', role: 'alert' }, [ic('alert'), h('span', { text: t })]) : ''); }
    function submit(e) { e.preventDefault(); showErr(''); st.replaceChildren(h('span', { class: 'spin' }), 'Autenticando com o servidor…'); busy(go, api('POST', '/login', { password: pw.value }), true).then(boot, x => { st.replaceChildren(); showErr(x.message); pw.select(); }); }
    showErr(msg);
    $app.replaceChildren(h('div', { class: 'login' }, [
      h('div', { class: 'lg-art' }, [h('div', { class: 'lg-brand' }, [h('img', { src: 'img/logo.png', alt: '' }), h('div', [h('b', { text: 'JHÔNATA SENSI' }), h('small', { text: 'KEY MANAGER' })])]),
        h('div', { class: 'lg-hero' }, [h('h1', ['CONTROLE ', h('span', { text: 'TOTAL' }), ' DE ACESSO']), h('p', { text: 'Gere KEYs, gerencie perfis, aparelhos e renovações do JHÔNATA SENSI em um painel feito para você.' })]),
        h('div', { class: 'lg-feat' }, [h('span', [ic('shield'), 'Senha só no servidor']), h('span', [ic('phone'), 'Controle de aparelhos']), h('span', [ic('bolt'), 'Tempo real'])])]),
      h('div', { class: 'lg-form' }, h('form', { class: 'lg-card', on: { submit } }, [h('div', { class: 'lg-m' }, [h('img', { src: 'img/logo.png', alt: '' }), h('div', [h('b', { text: 'JHÔNATA SENSI' }), h('small', { text: 'KEY MANAGER' })])]),
        h('div', [h('h2', { text: 'Acesso administrativo' })]), h('p', { class: 'sub help', text: 'Entre com a senha do desenvolvedor para continuar.' }),
        h('input', { type: 'text', name: 'username', autocomplete: 'username', value: 'jhonata', hidden: true, 'aria-hidden': 'true', tabindex: '-1' }), h('div', { class: 'fld' }, [h('label', { text: 'Senha' }), h('div', { class: 'pw' }, [pw, eye])]), er, go, st]))]));
    setTimeout(() => pw.focus(), 60);
  }
  function boot() { api('GET', '/me').then(m => { me = m; shell(); }, () => login()); }

  /* ---------------------------------------------------------------- shell */
  const NAV = [['dash', 'Dashboard', 'dash'], ['gen', 'Gerar KEY', 'plus'], ['keys', 'Todas as KEYs', 'key'], ['users', 'Usuários', 'users'], ['renew', 'Renovações', 'refresh'], ['hist', 'Histórico', 'hist'], ['set', 'Configurações', 'set']];
  const PAGES = { dash: dash, gen: gen, keys: keys, users: users, renew: renew, hist: hist, set: settings };
  let main;
  function logout() { api('POST', '/logout').then(() => { me = null; login(); }); }
  function shell() {
    main = h('main', { class: 'main' });
    const side = h('nav', { class: 'side', 'aria-label': 'Menu principal' }, [h('div', { class: 'brand' }, [h('img', { src: 'img/logo.png', alt: '' }), h('div', [h('b', { text: 'JHÔNATA SENSI' }), h('small', { text: 'KEY MANAGER' })])]), h('div', { class: 'nlabel', text: 'NAVEGAÇÃO' })]);
    NAV.forEach(n => side.appendChild(h('button', { class: 'nav', 'data-v': n[0], 'aria-label': n[1], title: n[1], on: { click: () => go(n[0]) } }, [ic(n[2]), h('span', { text: n[1] })])));
    side.appendChild(h('div', { class: 'grow' }));
    side.appendChild(h('div', { class: 'me' }, [h('div', { class: 'ava', text: 'J' }), h('div', [h('b', { text: 'Jhônata' }), h('small', { text: 'Desenvolvedor' })])]));
    side.appendChild(h('button', { class: 'nav', 'aria-label': 'Sair', title: 'Sair', on: { click: logout } }, [ic('out'), h('span', { text: 'Sair' })]));
    const bn = h('div', { class: 'bn' }, [['dash', 'Painel', 'dash'], ['gen', 'Gerar', 'plus'], ['keys', 'KEYs', 'key'], ['users', 'Usuários', 'users']].map(n => h('button', { 'data-v': n[0], 'aria-label': n[1] + ' (menu inferior)', on: { click: () => go(n[0]) } }, [ic(n[2]), n[1]])).concat([h('button', { 'data-v': 'more', 'aria-label': 'Mais opções', on: { click: moreSheet } }, [ic('menu'), 'Mais'])]));
    $app.replaceChildren(h('div', { class: 'shell' }, [side, main]), bn);
    window.onhashchange = route; route();
  }
  function moreSheet() {
    const m = modal({ title: 'Menu', body: h('div', { class: 'quick' }, [['renew', 'Renovações', 'refresh'], ['hist', 'Histórico', 'hist'], ['set', 'Configurações', 'set']].map(n => h('button', { class: 'qk', on: { click: () => { m.close(); go(n[0]); } } }, [h('span', { class: 'ic' }, ic(n[2])), h('b', { text: n[1] })])).concat([h('button', { class: 'qk', on: { click: () => { m.close(); logout(); } } }, [h('span', { class: 'ic' }, ic('out')), h('b', { text: 'Sair' })])])) });
  }
  function go(v) { if (location.hash === '#/' + v) route(); else location.hash = '#/' + v; }
  function route() {
    const v = (location.hash.match(/^#\/(\w+)/) || [])[1]; view = PAGES[v] ? v : 'dash'; const my = ++seq;
    document.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view || (b.dataset.v === 'more' && ['renew', 'hist', 'set'].includes(view))));
    const page = h('div', { class: 'page' }); main.replaceChildren(page); window.scrollTo(0, 0);
    page.dataset.seq = my; PAGES[view](page);
  }
  function top(t, sub, extra) { return h('div', { class: 'topbar' }, [h('div', [h('h2', { text: t }), sub ? h('p', { text: sub }) : null]), extra || null]); }
  const greeting = () => { const hr = new Date().getHours(); return hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'; };
  function countUp(el, n) { const t0 = performance.now(), d = 800; (function f(t) { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(n * e); if (k < 1) requestAnimationFrame(f); })(t0); }
  function pager(r, set) { const pages = Math.max(1, Math.ceil(r.total / r.size)); return h('div', { class: 'pager' }, [h('span', { text: r.total + ' ' + (r.total === 1 ? 'item' : 'itens') + ' · página ' + r.page + ' de ' + pages }), h('div', { class: 'pp' }, [h('button', { class: 'btn sm ico', 'aria-label': 'Página anterior', disabled: r.page <= 1, on: { click: () => set(r.page - 1) } }, ic('chevL')), h('button', { class: 'btn sm ico', 'aria-label': 'Próxima página', disabled: r.page >= pages, on: { click: () => set(r.page + 1) } }, ic('chevR'))])]); }
  const searchBox = (ph, onInput) => { const i = h('input', { class: 'in', placeholder: ph, 'aria-label': ph }); i.addEventListener('input', () => { clearTimeout(i._t); i._t = setTimeout(() => onInput(i.value.trim()), 300); }); return { i, el: h('div', { class: 'search' }, [ic('search'), i]) }; };
  const chipRow = (list, cur, set) => h('div', { class: 'chips' }, list.map(f => h('button', { class: 'chip' + (cur === f[0] ? ' on' : ''), text: f[1], on: { click: () => set(f[0]) } })));
  const errPage = (box, e) => box.replaceChildren(emptyBox('alert', 'Não foi possível carregar', e.message));

  /* ---------------------------------------------------------------- dashboard */
  function dash(page) {
    const conn = h('span', { class: 'conn', style: 'padding:0;border:0;background:none;color:inherit;font-size:14px' }, [h('span', { class: 'dot' }), 'Conectado ao servidor']);
    page.appendChild(h('section', { class: 'hero' }, [h('span', { class: 'role' }, [ic('shield'), 'JHÔNATA — DESENVOLVEDOR']), h('h2', { text: greeting() + ', Jhônata! 👑' }), h('p', { text: 'Bem-vindo de volta ao seu painel de desenvolvedor.' }),
      h('div', { class: 'meta' }, [h('div', [h('small', { text: 'Cargo' }), h('span', { text: 'Desenvolvedor' })]), h('div', [h('small', { text: 'Sistema' }), h('span', { text: me.system })]), h('div', [h('small', { text: 'Área' }), h('span', { text: me.area })]), h('div', [h('small', { text: 'Conexão' }), conn])])]));
    const box = h('div', skel()); page.appendChild(box);
    api('GET', '/stats').then(s => {
      const max = Math.max(s.total, 1), C = [['Total de KEYs', s.total, 'layers', '#ff6a73', s.total ? 100 : 0], ['KEYs ativas', s.active, 'check', '#34d399', s.active / max * 100], ['KEYs expiradas', s.expired, 'clock', '#f5b53d', s.expired / max * 100], ['KEYs permanentes', s.permanent, 'inf', '#c9a8ff', s.permanent / max * 100], ['KEYs revogadas', s.revoked, 'ban', '#ff6670', s.revoked / max * 100], ['Usuários cadastrados', s.accounts, 'users', '#62b3ff', Math.min(100, s.accounts / max * 100)]];
      const nums = [];
      const cards = h('div', { class: 'stats' }, C.map((c, i) => { const num = h('b', { text: '0' }); nums.push([num, c[1]]); const bar = h('i'); setTimeout(() => bar.style.setProperty('--w', Math.round(c[4]) + '%'), 120); bar.style.width = '0'; setTimeout(() => { bar.style.width = Math.round(c[4]) + '%'; }, 120);
        return h('div', { class: 'stat', style: '--c:' + c[3] + ';animation-delay:' + i * 55 + 'ms' }, [h('div', { class: 'top' }, [h('span', { text: c[0] }), h('span', { class: 'ic' }, ic(c[2]))]), num, h('div', { class: 'bar' }, bar)]); }));
      /* gráfico: ativações dos últimos 14 dias */
      const pd = s.perDay, top1 = Math.max(4, Math.max.apply(null, pd.map(d => d.n))), W = 560, H = 190, L = 30, B = 24, bw = (W - L) / pd.length;
      const ch = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': 'Ativações nos últimos 14 dias' }), df = svg('defs'), lg = svg('linearGradient', { id: 'gb', x1: 0, y1: 0, x2: 0, y2: 1 }); lg.appendChild(svg('stop', { offset: '0', 'stop-color': '#ff6a73' })); lg.appendChild(svg('stop', { offset: '1', 'stop-color': '#e02532', 'stop-opacity': '.55' })); df.appendChild(lg); ch.appendChild(df);
      [0, .5, 1].forEach(k => { const y = H - B - (H - B - 10) * k; ch.appendChild(svg('line', { x1: L, x2: W, y1: y, y2: y, class: 'g' })); const t = svg('text', { x: 0, y: y + 3 }); t.textContent = Math.round(top1 * k); ch.appendChild(t); });
      pd.forEach((d, i) => { const bh = Math.max(d.n ? 4 : 2, (H - B - 10) * d.n / top1), x = L + i * bw + bw * .18, r = svg('rect', { x, y: H - B - bh, width: bw * .64, height: bh, rx: 4, class: 'b' }), t = svg('title'); t.textContent = d.n + ' ativação(ões) · ' + fmtD(d.day); r.appendChild(t); ch.appendChild(r); if (i % 2 === 0 || pd.length < 8) { const tx = svg('text', { x: x + bw * .32, y: H - 6, 'text-anchor': 'middle' }); tx.textContent = new Date(d.day).getUTCDate(); ch.appendChild(tx); } });
      /* rosca: distribuição das KEYs */
      const seg = [['Ativas', s.active, '#34d399'], ['Disponíveis', s.available, '#62b3ff'], ['Expiradas', s.expired, '#f5b53d'], ['Revogadas', s.revoked, '#ff6670'], ['Somadas', s.consumed, '#5f6170']], tot = seg.reduce((a, x) => a + x[1], 0), R = 60, CF = 2 * Math.PI * R;
      const dn = svg('svg', { viewBox: '0 0 156 156', class: 'donut', 'aria-hidden': 'true' }); dn.appendChild(svg('circle', { cx: 78, cy: 78, r: R, stroke: '#1b1b24' })); let off = 0;
      if (tot) seg.forEach(x => { if (!x[1]) return; const len = x[1] / tot * CF, c = svg('circle', { cx: 78, cy: 78, r: R, stroke: x[2], 'stroke-dasharray': len + ' ' + (CF - len), 'stroke-dashoffset': -off }); dn.appendChild(c); off += len; });
      const feed = s.recent.length ? s.recent.map(e => { const v = EV[e.type] || [e.type, 'act', '']; return h('div', { class: 'fi' }, [h('div', { class: 'ev', style: v[2] }, ic(v[1])), h('div', [h('b', { text: v[0] }), h('span', { text: [e.hint ? 'KEY …' + e.hint : '', e.account_id || ''].filter(Boolean).join(' · ') })]), h('small', { text: ago(e.ts) })]); }) : [emptyBox('act', 'Sem atividade ainda', 'As ativações e renovações aparecem aqui.')];
      box.replaceChildren(cards,
        h('div', { class: 'grid2' }, [h('div', { class: 'card' }, [h('div', { class: 'head' }, [h('div', [h('h3', { text: 'Ativações' }), h('div', { class: 'sub', text: 'Últimos 14 dias' })])]), ch]),
          h('div', { class: 'card' }, [h('div', { class: 'head' }, [h('div', [h('h3', { text: 'Status das KEYs' }), h('div', { class: 'sub', text: 'Distribuição atual' })])]), h('div', { class: 'donutw' }, [h('div', { class: 'dw' }, [dn, h('div', { class: 'c' }, [h('div', [h('b', { text: tot }), h('small', { text: 'KEYs' })])])]), h('div', { class: 'legend' }, seg.map(x => h('div', [h('i', { style: 'background:' + x[2] }), x[0], h('b', { text: x[1] })])))])])]),
        h('div', { class: 'grid2' }, [h('div', { class: 'card' }, [h('div', { class: 'head' }, [h('div', [h('h3', { text: 'Atividades recentes' }), h('div', { class: 'sub', text: 'Ativações e renovações' })]), h('button', { class: 'btn sm', on: { click: () => go('hist') } }, 'Ver tudo')]), h('div', { class: 'feed' }, feed)]),
          h('div', { class: 'card' }, [h('div', { class: 'head' }, [h('div', [h('h3', { text: 'Navegação rápida' }), h('div', { class: 'sub', text: 'Atalhos do dia a dia' })])]), h('div', { class: 'quick', style: 'grid-template-columns:1fr' }, [['gen', 'Gerar nova KEY', 'Escolha duração, aparelhos e perfil', 'plus'], ['keys', 'Central de KEYs', 'Pesquise, filtre e administre', 'key'], ['users', 'Usuários', 'Perfis, fotos e aparelhos', 'users'], ['renew', 'Renovar acesso', 'Some dias a um usuário', 'refresh']].map(q => h('button', { class: 'qk', on: { click: () => go(q[0]) } }, [h('span', { class: 'ic' }, ic(q[3])), h('div', [h('b', { text: q[1] }), h('small', { text: q[2] })])])))])]));
      nums.forEach(n => countUp(n[0], n[1]));
    }, e => { errPage(box, e); conn.replaceChildren(h('span', { class: 'dot off' }), 'Sem conexão'); });
  }

  /* ---------------------------------------------------------------- gerar KEY */
  function gen(page) {
    page.appendChild(top('GERAR NOVA KEY', 'Cada KEY é aleatória, única e só funciona em uma conta. Os dias começam a contar quando o jogador ativa.'));
    let sel = 30, dev = 1; const DUR = [1, 3, 7, 15, 30, 60, 90, 180, 365, 'perm', 'x'], DEVS = [1, 2, 3, 4, 5, 'x'];
    const durC = h('div', { class: 'chips' }), devC = h('div', { class: 'chips' }), custom = h('input', { class: 'in', type: 'number', min: 1, max: 36500, placeholder: 'Dias (1 a 36500)', 'aria-label': 'Dias personalizados' }), customDev = h('input', { class: 'in', type: 'number', min: 1, max: 20, placeholder: 'Aparelhos (1 a 20)', 'aria-label': 'Aparelhos personalizados' }), qty = h('input', { class: 'in', type: 'number', min: 1, max: 200, value: 1, 'aria-label': 'Quantidade de KEYs' }), note = h('input', { class: 'in', maxlength: 80, placeholder: 'Ex.: cliente João' }), pname = h('input', { class: 'in', maxlength: 40, placeholder: 'Nome que aparece no app' });
    const photo = photoPicker(null, () => pname.value), profBox = h('div', { class: 'sect' });
    const out = h('div'), form = h('div');
    const dl = d => d === 'perm' ? 'Permanente' : d === 'x' ? 'Personalizada' : d + (d === 1 ? ' dia' : ' dias'), vl = d => d === 'x' ? 'Outra' : d + (d === 1 ? ' dispositivo' : ' dispositivos');
    function drawChips() {
      durC.replaceChildren(...DUR.map(d => h('button', { type: 'button', class: 'chip' + (sel === d ? ' on' : ''), text: dl(d), on: { click: () => { sel = d; drawChips(); if (d === 'x') custom.focus(); } } })));
      devC.replaceChildren(...DEVS.map(d => h('button', { type: 'button', class: 'chip' + (dev === d ? ' on' : ''), text: vl(d), on: { click: () => { dev = d; drawChips(); if (d === 'x') customDev.focus(); } } })));
      custom.style.display = sel === 'x' ? '' : 'none'; customDev.style.display = dev === 'x' ? '' : 'none';
    }
    function syncProf() { profBox.style.display = (+qty.value || 1) > 1 ? 'none' : ''; }
    qty.addEventListener('input', syncProf); pname.addEventListener('input', photo.redraw);
    const goBtn = h('button', { class: 'btn pri lg', type: 'button' }, [ic('bolt'), 'GERAR KEY']);
    goBtn.addEventListener('click', () => {
      const days = sel === 'perm' ? 'permanent' : sel === 'x' ? +custom.value : sel, devices = dev === 'x' ? +customDev.value : dev, count = +qty.value || 1;
      if (!days) return toast('Informe a quantidade de dias.', true); if (!devices) return toast('Informe o limite de aparelhos.', true);
      const body = { days, count, devices, note: note.value }; const pv = photo.get();
      if (count === 1 && (pname.value.trim() || pv)) { body.profile = {}; if (pname.value.trim()) body.profile.name = pname.value.trim(); if (pv) body.profile.avatar = pv; }
      busy(goBtn, api('POST', '/keys', body)).then(r => { toast(r.keys.length + (r.keys.length === 1 ? ' KEY gerada.' : ' KEYs geradas.')); showResult(r.keys, body.profile); }, () => {});
    });
    function showResult(list, prof) {
      const one = list.length === 1, mk = k => h('div', { class: 'keycard' }, [h('div', { class: 'ok' }, [h('span', { class: 'ck' }, ic('check')), 'KEY gerada com sucesso']),
        h('div', { class: 'kcode' }, [h('span', { text: k.code }), h('button', { class: 'btn sm', 'aria-label': 'Copiar KEY', on: { click: () => copy(k.code) } }, [ic('copy'), 'Copiar'])]),
        h('div', { class: 'kmeta' }, [h('div', [h('small', { text: 'Tipo de plano' }), h('span', { text: k.kind === 'perm' ? 'Permanente' : 'Temporária' })]), h('div', [h('small', { text: 'Duração' }), h('span', { text: k.kind === 'perm' ? 'Sem vencimento' : k.days + ' dias' })]), h('div', [h('small', { text: 'Dispositivos' }), h('span', { text: k.maxDevices + (k.maxDevices === 1 ? ' aparelho' : ' aparelhos') })]), h('div', [h('small', { text: 'Criada em' }), h('span', { text: fmtDT(k.createdAt) })]), h('div', [h('small', { text: 'Status' }), tag('available')]), h('div', [h('small', { text: 'Perfil' }), h('span', { text: prof && prof.name ? prof.name : 'Não personalizado' })])])]);
      const acts = h('div', { class: 'btnrow' }, [one && !prof ? h('button', { class: 'btn', on: { click: () => keyProfile(list[0], null) } }, [ic('user'), 'Personalizar perfil']) : null, !one ? h('button', { class: 'btn', on: { click: () => copy(list.map(k => k.code).join('\n')) } }, [ic('copy'), 'Copiar todas']) : null, h('button', { class: 'btn', on: { click: () => go('keys') } }, [ic('key'), 'Ver na central']), h('button', { class: 'btn ghost', on: { click: () => { out.replaceChildren(placeholder()); } } }, 'Gerar outra')]);
      out.replaceChildren(h('div', { class: 'result' }, [one ? mk(list[0]) : h('div', { class: 'result' }, list.slice(0, 50).map(mk)), acts]));
    }
    const placeholder = () => h('div', { class: 'card' }, emptyBox('key', 'Sua KEY aparece aqui', 'Escolha as opções ao lado e toque em GERAR KEY. O código vem direto do servidor.'));
    out.appendChild(placeholder());
    profBox.append(h('div', { class: 'lbl', text: 'Perfil do usuário (opcional)' }), h('div', { class: 'prof' }, [photo.el, h('div', { class: 'fld', style: 'flex:1;min-width:200px' }, [h('label', { text: 'Nome' }), pname])]), h('p', { class: 'help', text: 'O nome e a foto chegam ao app quando a pessoa ativa esta KEY. Dá para editar depois em Usuários.' }));
    form.appendChild(h('div', { class: 'card gen' }, [
      h('div', { class: 'sect' }, [h('div', { class: 'lbl', text: 'Duração' }), durC, custom]),
      h('div', { class: 'sect' }, [h('div', { class: 'lbl', text: 'Limite de dispositivos' }), devC, customDev, h('p', { class: 'help', text: 'Quantos aparelhos podem usar a mesma conta com esta KEY. Cada KEY tem seu limite.' })]),
      h('div', { class: 'row2' }, [h('div', { class: 'fld' }, [h('label', { text: 'Quantidade de KEYs' }), qty]), h('div', { class: 'fld' }, [h('label', { text: 'Observação' }), note])]),
      profBox, goBtn]));
    drawChips(); page.appendChild(h('div', { class: 'genwrap' }, [form, out]));
  }
  /* perfil de uma KEY (antes de ativar) ou da conta dela (depois) */
  function keyProfile(k, done) {
    const name = h('input', { class: 'in', maxlength: 40, value: k.profileName || '', placeholder: 'Nome que aparece no app' }), pk = photoPicker(k.hasAvatar ? { has: true, keyId: k.id, account: k.accountId, ver: k.avatarVer } : null, () => name.value);
    if (k.accountId && k.hasAvatar) pk.redraw(); name.addEventListener('input', pk.redraw);
    modal({ title: 'Perfil do usuário', body: [h('p', { class: 'help', text: k.accountId ? 'Esta KEY já está em uma conta; as mudanças valem para ela.' : 'O perfil fica guardado no servidor e chega ao app quando a KEY for ativada.' }), pk.el, h('div', { class: 'fld' }, [h('label', { text: 'Nome' }), name])],
      actions: close => [h('button', { class: 'btn', text: 'Cancelar', on: { click: close } }), h('button', { class: 'btn pri', text: 'Salvar perfil', on: { click: e => { const b = { name: name.value }; if (pk.get() !== undefined) b.avatar = pk.get(); busy(e.currentTarget, api('POST', '/keys/' + k.id + '/profile', b)).then(() => { toast('Perfil salvo.'); close(); if (done) done(); }, () => {}); } } })] });
  }

  /* ---------------------------------------------------------------- central de KEYs */
  function keys(page) {
    page.appendChild(top('Central de KEYs', 'Todas as KEYs geradas, com busca, filtros e ações administrativas.', h('button', { class: 'btn pri', on: { click: () => go('gen') } }, [ic('plus'), 'Nova KEY'])));
    let st = 'all', q = '', pg = 1, sort = 'new'; const box = h('div'), F = [['all', 'Todas'], ['available', 'Disponíveis'], ['active', 'Ativas'], ['expired', 'Expiradas'], ['revoked', 'Revogadas'], ['permanent', 'Permanentes']];
    const chips = h('div'), s = searchBox('Buscar por final, conta, nota ou lote', v => { q = v; pg = 1; load(); });
    const so = h('select', { class: 'in', style: 'width:auto;min-width:170px', 'aria-label': 'Ordenar' }, [['new', 'Mais recentes'], ['old', 'Mais antigas'], ['exp', 'Vencimento próximo'], ['status', 'Por status'], ['days', 'Maior duração']].map(o => h('option', { value: o[0], text: o[1] }))); so.addEventListener('change', () => { sort = so.value; pg = 1; load(); });
    function load() {
      chips.replaceChildren(chipRow(F, st, v => { st = v; pg = 1; load(); }));
      api('GET', '/keys?status=' + st + '&search=' + encodeURIComponent(q) + '&page=' + pg + '&sort=' + sort).then(r => {
        const rows = r.items.map((k, i) => {
          const who = k.accountId ? h('div', { class: 'cell' }, [ava({ name: k.profileName || k.accountName || k.accountId, has: k.hasAvatar, account: k.accountId, ver: k.avatarVer }, 'sm'), h('div', [h('b', { text: k.profileName || k.accountName || 'Sem nome' }), h('small', { class: 'mono', text: k.accountId })])]) : h('span', { class: 'help', text: k.profileName ? 'Reservada para ' + k.profileName : 'Não vinculada' });
          const m = h('button', { class: 'btn sm ico', 'aria-label': 'Ações da KEY ' + k.id, on: { click: e => { e.stopPropagation(); popMenu(e.currentTarget, keyActions(k, load)); } } }, ic('more'));
          return h('tr', { style: 'animation-delay:' + Math.min(i, 12) * 25 + 'ms' }, [h('td', { 'data-l': 'Código', class: 'nl' }, h('div', { class: 'cell' }, [h('div', [h('b', { class: 'mono', text: 'JSEN-••••-••••-' + k.hint }), h('small', { text: '#' + k.id + (k.note ? ' · ' + k.note : '') })])])), h('td', { 'data-l': 'Usuário' }, who), h('td', { 'data-l': 'Tipo' }, k.kind === 'perm' ? tag('perm', 'Permanente') : h('span', { text: 'Temporária' })), h('td', { 'data-l': 'Duração', text: planOf(k) + ' · ' + k.maxDevices + ' ap.' }),
            h('td', { 'data-l': 'Status' }, tag(k.status)), h('td', { 'data-l': 'Criação', text: fmtD(k.createdAt) }), h('td', { 'data-l': 'Expiração', text: k.kind === 'perm' ? '∞' : k.expiresAt ? fmtD(k.expiresAt) + (k.daysLeft != null ? ' (' + k.daysLeft + 'd)' : '') : '—' }),
            h('td', { 'data-l': 'Ações' }, h('div', { class: 'btnrow', style: 'flex-wrap:nowrap;justify-content:flex-end' }, [h('button', { class: 'btn sm ico', 'aria-label': 'Copiar KEY ' + k.id, title: 'Copiar KEY', on: { click: () => reveal(k, true) } }, ic('copy')), h('button', { class: 'btn sm', on: { click: () => keyDetail(k, load) } }, 'Detalhes'), m]))]);
        });
        box.replaceChildren(h('div', { class: 'card pad0' }, [rows.length ? h('div', { class: 'tscroll' }, h('table', { class: 'tbl cards' }, [h('thead', h('tr', ['Código', 'Usuário vinculado', 'Tipo', 'Duração', 'Status', 'Criação', 'Expiração', 'Ações'].map(t => h('th', { text: t })))), h('tbody', rows)])) : emptyBox('key', 'Nenhuma KEY encontrada', 'Ajuste a busca ou o filtro, ou gere uma nova KEY.'), rows.length ? pager(r, p => { pg = p; load(); }) : null]));
      }, e => errPage(box, e));
    }
    page.append(h('div', { class: 'bar2' }, [s.el, so]), h('div', { style: 'margin-bottom:14px' }, chips), box); load();
  }
  function reveal(k, copyIt, fn) { return api('POST', '/keys/' + k.id + '/reveal', {}).then(r => { if (copyIt) copy(r.code); if (fn) fn(r.code); }, e => toast(e.message, true)); }
  function keyActions(k, reload) {
    const a = [{ label: 'Ver detalhes', icon: 'eye', fn: () => keyDetail(k, reload) }, { label: 'Copiar KEY', icon: 'copy', fn: () => reveal(k, true) }, { label: 'Perfil do usuário', icon: 'user', fn: () => keyProfile(k, reload) }, { label: 'Limite de dispositivos', icon: 'phone', fn: () => devLimit(k, reload) }, '-'];
    if (k.kind === 'temp' && k.accountId && k.status !== 'revoked') a.push({ label: 'Somar dias', icon: 'refresh', fn: () => daysBox('Somar dias à KEY #' + k.id, 'Soma ao vencimento atual (ou a partir de hoje, se já venceu).', d => api('POST', '/keys/' + k.id + '/renew', { days: d }).then(() => { toast('+' + d + ' dias.'); reload(); }), false, 'Renovar') });
    if (k.status !== 'revoked') a.push({ label: 'Alterar duração', icon: 'edit', fn: () => daysBox('Alterar duração da KEY #' + k.id, 'Informe os dias ou escreva "perm" para permanente.', d => api('POST', '/keys/' + k.id + '/duration', { days: d }).then(() => { toast('Duração alterada.'); reload(); }), true) });
    if (k.status === 'available') a.push({ label: 'Vincular a uma conta', icon: 'link', fn: () => { const i = h('input', { class: 'in', placeholder: 'JS-XXXXX-XXXXX' }); modal({ title: 'Vincular KEY #' + k.id, body: [h('p', { class: 'help', text: 'Informe o ID da conta (aparece em Usuários).' }), i], actions: c => [h('button', { class: 'btn', text: 'Cancelar', on: { click: c } }), h('button', { class: 'btn pri', text: 'Vincular', on: { click: e => busy(e.currentTarget, api('POST', '/keys/' + k.id + '/assign', { accountId: i.value.trim().toUpperCase() })).then(() => { toast('KEY vinculada e ativada.'); c(); reload(); }, () => {}) } })] }); } });
    a.push('-');
    if (k.status === 'revoked') a.push({ label: 'Reativar KEY', icon: 'check', fn: () => confirmBox('Reativar KEY', 'A KEY volta ao estado anterior à revogação.', 'Reativar', () => api('POST', '/keys/' + k.id + '/unrevoke', {}).then(() => { toast('KEY reativada.'); reload(); })) });
    else a.push({ label: 'Revogar KEY', icon: 'ban', bad: true, fn: () => confirmBox('Revogar KEY', 'O app perde o acesso na próxima verificação. Pode ser desfeito depois.', 'Revogar', () => api('POST', '/keys/' + k.id + '/revoke', {}).then(() => { toast('KEY revogada.'); reload(); }), true) });
    return a;
  }
  function devLimit(k, reload) {
    daysBox('Limite de dispositivos · KEY #' + k.id, 'Hoje: ' + k.maxDevices + ' (em uso: ' + k.devicesUsed + '). Informe o novo limite, de 1 a 20.', n => api('POST', '/keys/' + k.id + '/devices', { max: n }).then(() => { toast('Limite alterado para ' + n + '.'); reload(); }), false, 'Salvar limite');
  }
  function keyDetail(k, reload) {
    let code = null; const cv = h('span', { class: 'mono', text: 'JSEN-••••-••••-••••-••••-' + k.hint }), eye = h('button', { class: 'btn sm', on: { click: () => { if (code) { code = null; cv.textContent = 'JSEN-••••-••••-••••-••••-' + k.hint; eye.replaceChildren(ic('eye'), 'Revelar'); return; } reveal(k, false, c => { code = c; cv.textContent = c; eye.replaceChildren(ic('eyeoff'), 'Ocultar'); }); } } }, [ic('eye'), 'Revelar']);
    const tl = h('div', { class: 'tl' }, [h('div', { class: 'sk', style: 'height:60px' })]);
    api('GET', '/history?key=' + k.id + '&size=30').then(r => tl.replaceChildren(...timeline(r.items)), () => tl.replaceChildren(h('p', { class: 'help', text: 'Não foi possível carregar o histórico.' })));
    modal({ title: 'KEY #' + k.id, wide: true, body: [h('div', { class: 'kcode', style: 'border-color:var(--ln2)' }, [cv, h('div', { class: 'btnrow' }, [eye, h('button', { class: 'btn sm', on: { click: () => reveal(k, true) } }, [ic('copy'), 'Copiar'])])]),
      h('div', { class: 'kv' }, [['Status', tag(k.status)], ['Tipo', k.kind === 'perm' ? 'Permanente' : 'Temporária'], ['Duração', planOf(k)], ['Dispositivos', k.devicesUsed + ' de ' + k.maxDevices], ['Criada em', fmtDT(k.createdAt)], ['Ativada em', fmtDT(k.activatedAt)], ['Expira em', k.kind === 'perm' ? 'Nunca' : fmtDT(k.expiresAt)], ['Dias restantes', k.daysLeft == null ? '—' : k.daysLeft], ['Usuário', k.profileName || k.accountName || '—'], ['Conta', k.accountId || 'Não vinculada'], ['Observação', k.note || '—'], ['Lote', k.batch || '—']].map(x => h('div', [h('small', { text: x[0] }), h('span', typeof x[1] === 'string' ? { text: x[1] } : {}, typeof x[1] === 'string' ? null : x[1])]))),
      h('div', { class: 'lbl', text: 'Histórico desta KEY' }), tl], actions: c => [h('button', { class: 'btn', on: { click: () => { c(); keyActions(k, reload)[2].fn(); } } }, [ic('user'), 'Perfil']), h('button', { class: 'btn pri', text: 'Fechar', on: { click: c } })] });
  }

  /* ---------------------------------------------------------------- linha do tempo */
  function timeline(items, admin) {
    if (!items.length) return [emptyBox('hist', 'Nada por aqui', 'Quando algo acontecer, aparece nesta linha do tempo.')];
    const out = []; let last = '';
    items.forEach((e, i) => {
      const d = dayLabel(e.ts); if (d !== last) { out.push(h('div', { class: 'tday', text: d })); last = d; }
      const v = admin ? ['Ação administrativa', 'shield', '--c:#ff6a73'] : (EV[e.type] || [e.type, 'act', '']);
      out.push(h('div', { class: 'ti', style: 'animation-delay:' + Math.min(i, 14) * 22 + 'ms' }, [h('div', { class: 'ev', style: v[2] }, ic(v[1])), h('div', { class: 'bx' }, [h('div', { class: 'l1' }, [h('b', { text: admin ? e.action : v[0] }), h('small', { text: fmtT(e.ts) + (e.actor ? ' · ' + (e.actor === 'admin' ? 'administrador' : e.actor === 'app' ? 'aplicativo' : e.actor) : '') })]), (admin ? [e.target, e.detail, e.ip].filter(Boolean).join(' · ') : evDesc(e)) ? h('p', { text: admin ? [e.target, e.detail, e.ip].filter(Boolean).join(' · ') : evDesc(e) }) : null])]));
    });
    return out;
  }
  function hist(page) {
    page.appendChild(top('Histórico', 'Linha do tempo de tudo que acontece no sistema.'));
    let type = 'all', q = '', pg = 1; const box = h('div'), chips = h('div', { style: 'margin-bottom:16px' }), s = searchBox('Buscar conta, KEY ou detalhe', v => { q = v; pg = 1; if (type === 'log') type = 'all'; load(); });
    const T = [['all', 'Tudo'], ['created', 'Gerações'], ['activated', 'Ativações'], ['renewed', 'Renovações'], ['expired', 'Expirações'], ['revoked', 'Revogações'], ['device_linked', 'Aparelhos'], ['profile_updated', 'Perfis'], ['reuse_attempt', 'Reuso'], ['log', 'Ações do admin']];
    function load() {
      chips.replaceChildren(chipRow(T, type, v => { type = v; pg = 1; load(); }));
      const p = type === 'log' ? api('GET', '/log?page=' + pg) : api('GET', '/history?type=' + type + '&search=' + encodeURIComponent(q) + '&page=' + pg);
      p.then(r => box.replaceChildren(h('div', { class: 'card' }, [h('div', { class: 'tl' }, timeline(r.items, type === 'log')), r.items.length ? pager(r, x => { pg = x; load(); }) : null])), e => errPage(box, e));
    }
    page.append(h('div', { class: 'bar2' }, s.el), chips, box); load();
  }

  /* ---------------------------------------------------------------- usuários */
  function userCard(a, i, open) {
    const pct = a.permanent ? 100 : a.status === 'active' && a.plan ? Math.max(3, Math.min(100, (a.daysLeft || 0) / a.plan * 100)) : 0;
    return h('button', { class: 'ucard', style: 'animation-delay:' + Math.min(i, 12) * 30 + 'ms', on: { click: open }, 'aria-label': 'Abrir perfil de ' + (a.name || a.nickname || a.id) }, [
      h('div', { class: 'uh' }, [ava({ name: a.name || a.nickname || a.id, has: a.hasAvatar, account: a.id, ver: a.avatarVer }, 'lg'), h('div', [h('b', { text: a.name || a.nickname || 'Sem nome' }), h('small', { class: 'mono', text: a.id })]), tag(a.status)]),
      h('div', { class: 'life' }, h('i', { style: '--w:' + pct + '%' })),
      h('div', { class: 'ukv' }, [['KEY', a.keyHint ? '…' + a.keyHint : '—'], ['Plano', a.plan == null ? '—' : a.permanent ? 'Permanente' : a.plan + ' dias'], ['Dias restantes', a.permanent ? '∞' : a.daysLeft == null ? '—' : a.daysLeft], ['Ativação', fmtD(a.activatedAt)], ['Aparelhos', a.devicesUsed + ' de ' + a.devicesMax], ['Visto', ago(a.lastSeen)]].map(x => h('div', [h('small', { text: x[0] }), h('span', { text: x[1] })])))]);
  }
  function users(page) {
    page.appendChild(top('Usuários', 'Perfis, fotos, aparelhos e situação de cada pessoa.'));
    let st = 'all', q = '', pg = 1; const box = h('div'), chips = h('div', { style: 'margin-bottom:16px' }), s = searchBox('Buscar por nome, ID, aparelho ou final da KEY', v => { q = v; pg = 1; load(); });
    function load() {
      chips.replaceChildren(chipRow([['all', 'Todos'], ['active', 'Ativos'], ['expired', 'Expirados'], ['none', 'Sem KEY'], ['revoked', 'Revogados']], st, v => { st = v; pg = 1; load(); }));
      api('GET', '/accounts?search=' + encodeURIComponent(q) + '&status=' + st + '&page=' + pg).then(r => box.replaceChildren(r.items.length ? h('div', [h('div', { class: 'ugrid' }, r.items.map((a, i) => userCard(a, i, () => openUser(a.id, load)))), h('div', { class: 'card pad0', style: 'margin-top:14px' }, pager(r, p => { pg = p; load(); }))]) : h('div', { class: 'card' }, emptyBox('users', 'Nenhum usuário encontrado', 'As contas aparecem quando alguém abre o app ligado a este servidor.'))), e => errPage(box, e));
    }
    page.append(h('div', { class: 'bar2' }, s.el), chips, box); load();
  }
  function openUser(id, onChange) {
    let tab = 'perfil', D = null; const tabsEl = h('div', { class: 'tabs', role: 'tablist' }), m = modal({ title: 'Perfil do usuário', wide: true, tabs: tabsEl, body: [h('div', { class: 'sk', style: 'height:160px' })] });
    const T = [['perfil', 'Perfil'], ['acesso', 'Acesso'], ['aparelhos', 'Aparelhos'], ['stats', 'Estatísticas'], ['hist', 'Histórico']];
    function load() { return api('GET', '/accounts/' + id).then(d => { D = d; draw(); }, e => { m.body.replaceChildren(emptyBox('alert', 'Erro', e.message)); }); }
    function refresh() { return load().then(() => { if (onChange) onChange(); }); }
    function draw() {
      const a = D.account, cur = D.keys.find(k => k.status === 'active') || D.keys[0], used = D.devices.filter(x => !x.unlinkedAt);
      tabsEl.replaceChildren(...T.map(t => h('button', { class: 'tab' + (tab === t[0] ? ' on' : ''), role: 'tab', text: t[1], on: { click: () => { tab = t[0]; draw(); } } })));
      const head = h('div', { class: 'uhead' }, [ava({ name: a.name || a.nickname || a.id, has: a.hasAvatar, account: a.id, ver: a.avatarVer }, 'xl'), h('div', [h('h4', { text: a.name || a.nickname || 'Sem nome' }), h('small', { class: 'mono', text: a.id }), h('div', { style: 'margin-top:8px' }, tag(a.status))])]);
      let body;
      if (tab === 'perfil') {
        const name = h('input', { class: 'in', maxlength: 40, value: a.name || '', placeholder: 'Nome que aparece no app' }), pk = photoPicker(a.hasAvatar ? { has: true, account: a.id, ver: a.avatarVer } : null, () => name.value); name.addEventListener('input', pk.redraw);
        body = [h('p', { class: 'help', text: 'Esse nome e essa foto aparecem no topo do app deste usuário. A mudança chega na próxima consulta ao servidor.' }), pk.el, h('div', { class: 'fld' }, [h('label', { text: 'Nome do usuário' }), name]), h('div', { class: 'kv' }, [['Apelido no app', a.nickname || '—'], ['Cadastro', fmtDT(a.createdAt)], ['Último acesso', fmtDT(a.lastSeen)], ['Versão do app', a.appVer || '—']].map(x => h('div', [h('small', { text: x[0] }), h('span', { text: x[1] })]))),
          h('div', { class: 'btnrow' }, h('button', { class: 'btn pri', on: { click: e => { const b = { name: name.value }; if (pk.get() !== undefined) b.avatar = pk.get(); busy(e.currentTarget, api('POST', '/accounts/' + id + '/profile', b)).then(() => { toast('Perfil salvo.'); refresh(); }, () => {}); } } }, [ic('check'), 'Salvar perfil']))];
      } else if (tab === 'acesso') {
        body = [h('div', { class: 'kv' }, [['Status', tag(a.status)], ['KEY atual', a.keyHint ? '…' + a.keyHint : '—'], ['Plano', a.plan == null ? '—' : a.permanent ? 'Permanente' : a.plan + ' dias'], ['Ativação', fmtDT(a.activatedAt)], ['Vencimento', a.permanent ? 'Nunca' : fmtDT(a.expiresAt)], ['Dias restantes', a.permanent ? '∞' : a.daysLeft == null ? '—' : a.daysLeft], ['Aparelhos', a.devicesUsed + ' de ' + a.devicesMax], ['KEYs na conta', a.keysCount]].map(x => h('div', [h('small', { text: x[0] }), h('span', typeof x[1] === 'object' ? {} : { text: x[1] }, typeof x[1] === 'object' ? x[1] : null)]))),
          h('div', { class: 'btnrow' }, [cur && !a.permanent && cur.status !== 'revoked' ? h('button', { class: 'btn', on: { click: () => daysBox('Renovar ' + (a.name || a.id), 'Soma dias ao vencimento atual.', n => api('POST', '/accounts/' + id + '/renew', { days: n }).then(() => { toast('Acesso renovado.'); refresh(); }), false, 'Renovar') } }, [ic('refresh'), 'Renovar acesso']) : null,
            cur && cur.status !== 'revoked' ? h('button', { class: 'btn', on: { click: () => daysBox('Alterar duração', 'Define a duração total da KEY atual, contada desde a ativação. Escreva "perm" para permanente.', n => api('POST', '/keys/' + cur.id + '/duration', { days: n }).then(() => { toast('Duração alterada.'); refresh(); }), true) } }, [ic('edit'), 'Alterar duração']) : null,
            cur ? h('button', { class: 'btn', on: { click: () => devLimit(cur, refresh) } }, [ic('phone'), 'Limite de aparelhos']) : null,
            h('button', { class: 'btn', on: { click: () => daysBox('Conceder KEY nova', 'Cria e vincula uma KEY a esta conta. Se já houver acesso, os dias somam.', n => api('POST', '/accounts/' + id + '/grant', { days: n }).then(() => { toast('KEY concedida.'); refresh(); }), true, 'Conceder') } }, [ic('gift'), 'Conceder KEY']),
            cur && cur.status === 'revoked' ? h('button', { class: 'btn ok', on: { click: () => confirmBox('Reativar acesso', 'A KEY volta ao estado anterior.', 'Reativar', () => api('POST', '/keys/' + cur.id + '/unrevoke', {}).then(() => { toast('Acesso reativado.'); refresh(); })) } }, [ic('check'), 'Reativar acesso']) : cur ? h('button', { class: 'btn bad', on: { click: () => confirmBox('Revogar acesso', 'O usuário perde o acesso na próxima verificação do app. Pode ser desfeito.', 'Revogar', () => api('POST', '/keys/' + cur.id + '/revoke', {}).then(() => { toast('Acesso revogado.'); refresh(); }), true) } }, [ic('ban'), 'Revogar acesso']) : null]),
          h('div', { class: 'lbl', text: 'KEYs desta conta' }), D.keys.length ? h('div', { class: 'feed' }, D.keys.map(k => h('div', { class: 'fi' }, [h('div', { class: 'ev' }, ic('key')), h('div', [h('b', { class: 'mono', text: 'JSEN-••••-••••-' + k.hint }), h('span', { text: planOf(k) + ' · ' + k.maxDevices + ' aparelho(s)' })]), h('span', { style: 'margin-left:auto' }, tag(k.status))]))) : h('p', { class: 'help', text: 'Nenhuma KEY ainda.' })];
      } else if (tab === 'aparelhos') {
        body = [h('div', [h('div', { class: 'lbl', text: 'Dispositivos em uso: ' + used.length + ' de ' + a.devicesMax }), h('div', { class: 'slots' }, Array.from({ length: Math.min(a.devicesMax, 20) }, (_, i) => h('i', { class: i < used.length ? 'u' : '' })))]),
          D.devices.length ? h('div', { class: 'grow', style: 'display:grid;gap:10px' }, D.devices.map(d => h('div', { class: 'dev' + (d.unlinkedAt ? ' off' : '') }, [h('div', { class: 'ic' }, ic('phone')), h('div', [h('b', { text: d.label }), h('small', { text: 'Vinculado em ' + fmtDT(d.linkedAt) + ' · visto ' + ago(d.lastSeen) + (d.unlinkedAt ? ' · desvinculado em ' + fmtDT(d.unlinkedAt) : '') })]), d.unlinkedAt ? tag('revoked', 'Desvinculado') : h('button', { class: 'btn sm bad', on: { click: () => confirmBox('Desvincular aparelho', 'O aparelho "' + d.label + '" perde o acesso e a vaga fica livre.', 'Desvincular', () => api('POST', '/accounts/' + id + '/devices/' + d.id + '/unlink', {}).then(() => { toast('Aparelho desvinculado.'); refresh(); }), true) } }, [ic('trash'), 'Desvincular'])]))) : emptyBox('phone', 'Nenhum aparelho vinculado', 'O aparelho aparece aqui quando o app se conecta com o identificador de instalação.'),
          h('div', { class: 'hint' }, [ic('shield'), h('span', { text: 'Cada instalação do app tem um identificador aleatório e persistente. Quando o limite da KEY enche, o próximo aparelho recebe a mensagem de que todos os dispositivos permitidos já estão em uso.' })])];
      } else if (tab === 'stats') {
        const s = D.stats;
        body = s ? [h('div', { class: 'sgrid' }, [['Sensibilidades salvas', s.saved], ['Gerações', s.generations], ['Perfis criados', s.profiles], ['Favoritas', s.favorites], ['No app desde', s.joinedAt ? fmtD(s.joinedAt) : '—']].map(x => h('div', [h('b', { text: x[1] }), h('small', { text: x[0] })]))), s.activity && s.activity.length ? h('div', [h('div', { class: 'lbl', text: 'Atividade recente (por dia)' }), h('div', { class: 'mini' }, s.activity.slice(0, 30).reverse().map(x => h('i', { title: x.day + ': ' + x.n, style: 'height:' + Math.max(4, x.n / Math.max.apply(null, s.activity.map(y => y.n).concat([1])) * 100) + '%' })))]) : null, h('p', { class: 'help', text: 'Números reais enviados pelo app deste usuário · atualizado ' + ago(D.statsAt) + '.' })] : [emptyBox('act', 'Sem estatísticas ainda', 'Aparecem depois que o usuário abre o app atualizado e conectado.')];
      } else body = [h('div', { class: 'tl' }, timeline(D.events))];
      m.body.replaceChildren(head, ...body);
    }
    load();
  }

  /* ---------------------------------------------------------------- renovações */
  function renew(page) {
    page.appendChild(top('Renovações', 'Encontre o usuário, confira a situação e some dias ao acesso.'));
    let q = '', picked = null, add = 30; const list = h('div', { class: 'pick' }), side = h('div'), s = searchBox('Buscar usuário por nome, ID ou KEY', v => { q = v; loadList(); });
    function loadList() { list.replaceChildren(h('div', { class: 'sk', style: 'height:64px' })); api('GET', '/accounts?search=' + encodeURIComponent(q) + '&size=12').then(r => list.replaceChildren(...(r.items.length ? r.items.map(a => h('button', { class: 'pk' + (picked && picked.id === a.id ? ' on' : ''), on: { click: () => { picked = a; loadList(); drawSide(); } } }, [ava({ name: a.name || a.nickname || a.id, has: a.hasAvatar, account: a.id, ver: a.avatarVer }, 'sm'), h('div', { style: 'flex:1;min-width:0' }, [h('b', { text: a.name || a.nickname || 'Sem nome' }), h('small', { class: 'mono', text: a.id })]), tag(a.status)])) : [emptyBox('users', 'Ninguém encontrado', 'Tente outro termo.')])), e => list.replaceChildren(emptyBox('alert', 'Erro', e.message))); }
    function drawSide() {
      if (!picked) return side.replaceChildren(h('div', { class: 'card' }, emptyBox('refresh', 'Escolha um usuário', 'A situação atual e a prévia da renovação aparecem aqui.')));
      const a = picked, now = Date.now(), base = a.permanent ? null : Math.max(a.expiresAt || 0, now), after = base ? base + add * DAY : null, custom = h('input', { class: 'in', type: 'number', min: 1, max: 36500, placeholder: 'Outro valor', style: 'width:130px', 'aria-label': 'Dias personalizados' });
      custom.addEventListener('input', () => { if (+custom.value > 0) { add = Math.floor(+custom.value); drawSide(true); } });
      const chips2 = h('div', { class: 'chips' }, [7, 15, 30, 60, 90, 180, 365].map(d => h('button', { class: 'chip' + (add === d ? ' on' : ''), text: '+' + d + ' dias', on: { click: () => { add = d; drawSide(); } } })).concat([custom]));
      const go = h('button', { class: 'btn pri lg', disabled: a.permanent || a.status === 'none' || a.status === 'revoked' }, [ic('refresh'), 'Revisar renovação']);
      go.addEventListener('click', () => confirmBox('Confirmar renovação', 'Somar ' + add + ' dias ao acesso de ' + (a.name || a.nickname || a.id) + '? O novo vencimento será ' + fmtD(after) + '.', 'Renovar agora', () => api('POST', '/accounts/' + a.id + '/renew', { days: add }).then(() => api('GET', '/accounts/' + a.id)).then(d => { picked = d.account; toast('Renovado! Novo vencimento: ' + fmtD(d.account.expiresAt)); loadList(); drawSide(); })));
      side.replaceChildren(h('div', { class: 'card' }, [h('div', { class: 'uhead', style: 'margin-bottom:16px' }, [ava({ name: a.name || a.nickname || a.id, has: a.hasAvatar, account: a.id, ver: a.avatarVer }, 'lg'), h('div', [h('h4', { text: a.name || a.nickname || 'Sem nome' }), h('small', { class: 'mono', text: a.id })]), h('span', { style: 'margin-left:auto' }, tag(a.status))]),
        h('div', { class: 'kv' }, [['Plano', a.plan == null ? '—' : a.permanent ? 'Permanente' : a.plan + ' dias'], ['Vencimento', a.permanent ? 'Nunca' : fmtD(a.expiresAt)], ['Dias restantes', a.permanent ? '∞' : a.daysLeft == null ? '0' : a.daysLeft]].map(x => h('div', [h('small', { text: x[0] }), h('span', { text: x[1] })]))),
        a.permanent ? h('div', { class: 'hint', style: 'margin-top:16px' }, [ic('inf'), 'Acesso permanente: não precisa de renovação.']) : a.status === 'none' ? h('div', { class: 'hint', style: 'margin-top:16px' }, [ic('alert'), 'Esta conta ainda não tem KEY. Use "Conceder KEY" no perfil do usuário.']) : a.status === 'revoked' ? h('div', { class: 'hint', style: 'margin-top:16px' }, [ic('ban'), 'Acesso revogado: reative antes de renovar.']) : [h('div', { class: 'lbl', style: 'margin-top:18px', text: 'Quantos dias adicionar' }), h('div', { style: 'margin-top:9px' }, chips2),
          h('div', { class: 'preview' }, [h('div', [h('small', { text: a.status === 'expired' ? 'Venceu em' : 'Vence em' }), h('b', { text: fmtD(a.expiresAt) })]), h('span', { class: 'arr' }, ic('chevR')), h('div', [h('small', { text: 'Novo vencimento' }), h('b', { style: 'color:var(--ok)', text: fmtD(after) })])]), h('p', { class: 'help', style: 'margin-bottom:14px', text: a.status === 'expired' ? 'A KEY já venceu: os dias contam a partir de hoje.' : 'Os dias são somados ao vencimento atual.' }), go]]));
    }
    page.append(h('div', { class: 'renew' }, [h('div', { class: 'card' }, [s.el, h('div', { style: 'margin-top:12px' }, list)]), side])); loadList(); drawSide();
  }

  /* ---------------------------------------------------------------- configurações */
  function settings(page) {
    page.appendChild(top('Configurações', 'Segurança do painel e conexão com o aplicativo.'));
    const cur = h('input', { class: 'in', type: 'password', autocomplete: 'current-password' }), nx = h('input', { class: 'in', type: 'password', autocomplete: 'new-password' }), go = h('button', { class: 'btn pri', on: { click: () => busy(go, api('POST', '/password', { current: cur.value, next: nx.value })).then(() => { toast('Senha trocada. Outras sessões foram encerradas.'); cur.value = nx.value = ''; }, () => {}) } }, [ic('lock'), 'Trocar senha']);
    const ep = location.origin + '/api/app', hl = h('span', { class: 'help', text: 'verificando…' });
    fetch('/api/health').then(r => r.json()).then(j => { hl.textContent = 'Servidor online · ' + (j.runtime || 'ok') + ' · hora do servidor ' + fmtDT(j.time); }, () => { hl.textContent = 'Sem resposta do servidor.'; });
    page.append(h('div', { class: 'grid2' }, [
      h('div', { class: 'card gen' }, [h('div', { class: 'head' }, h('div', [h('h3', { text: 'Senha do administrador' }), h('div', { class: 'sub', text: 'Guardada só como hash no servidor.' })])), h('div', { class: 'fld' }, [h('label', { text: 'Senha atual' }), cur]), h('div', { class: 'fld' }, [h('label', { text: 'Nova senha (10+ caracteres, letras e números)' }), nx]), h('div', { class: 'btnrow' }, go)]),
      h('div', { class: 'card gen' }, [h('div', { class: 'head' }, h('div', [h('h3', { text: 'Conectar o aplicativo' }), h('div', { class: 'sub', text: 'Já vem configurado no app oficial.' })])), h('p', { class: 'help' }, ['No app, o endereço fica em ', h('b', { text: 'Ajustes → Servidor de KEYs' }), '. Endereço deste servidor:']), h('div', { class: 'kcode', style: 'border-color:var(--ln2);font-size:14px' }, [h('span', { text: ep }), h('button', { class: 'btn sm', on: { click: () => copy(ep) } }, [ic('copy'), 'Copiar'])]), h('div', { class: 'conn', style: 'justify-self:start' }, [ic('server'), hl]), h('p', { class: 'help', text: 'No servidor, APP_ORIGINS precisa listar a origem do app (ex.: https://seu-usuario.github.io).' })])]));
  }

  boot();
})();

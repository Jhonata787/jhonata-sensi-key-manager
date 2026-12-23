'use strict';
/* Painel do KEY MANAGER. Nenhuma senha ou regra mora aqui: tudo é pedido ao servidor. Dados do servidor entram só via textContent (sem innerHTML). */
(function () {
  var $app = document.getElementById('app'), me = null, view = 'dash', online = true;
  var DAY = 86400000;
  function h(tag, a, kids) {
    var e = document.createElement(tag); if (a != null && (Array.isArray(a) || typeof a !== 'object' || a.nodeType)) { kids = a; a = {}; } a = a || {};
    Object.keys(a).forEach(function (k) { var v = a[k]; if (v == null || v === false) return; if (k === 'class') e.className = v; else if (k === 'on') Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); });
    (kids == null ? [] : [].concat(kids)).reduce(function f(acc, c) { return acc.concat(Array.isArray(c) ? c.reduce(f, []) : [c]); }, []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return e;
  }
  var ICON = { dash: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10', key: 'M15 7a4 4 0 11-3.9 5H3v3h3v-3h5.1A4 4 0 0115 7z', users: 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21a8 8 0 0116 0', hist: 'M12 8v5l3 2M3 12a9 9 0 109-9 9 9 0 00-7 3M3 4v4h4', set: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1.3l2-1.6-2-3.4-2.4 1a7 7 0 00-2.2-1.3L14 3h-4l-.4 2.4a7 7 0 00-2.2 1.3l-2.4-1-2 3.4 2 1.6A7 7 0 005 12c0 .4 0 .9.1 1.3l-2 1.6 2 3.4 2.4-1a7 7 0 002.2 1.3L10 21h4l.4-2.4a7 7 0 002.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9 0-1.3z', out: 'M9 4H5v16h4M16 8l4 4-4 4M20 12H9', gen: 'M12 5v14M5 12h14' };
  function icon(n) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[n] || ICON.key); s.appendChild(p); return s; }
  function toast(m, bad) { var t = h('div', { class: 'toast' + (bad ? ' err' : ''), text: m }); document.getElementById('toasts').appendChild(t); setTimeout(function () { t.remove(); }, 3800); }
  function api(method, path, body) {
    var o = { method: method, headers: { 'X-Requested-With': 'keymanager' }, credentials: 'same-origin' };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('/api/admin' + path, o).then(function (r) { online = true; return r.json().catch(function () { return {}; }).then(function (j) { if (r.status === 401 && me) { me = null; login('Sessão expirada. Entre novamente.'); } if (!r.ok) { var e = new Error(j.error || 'Erro ' + r.status); e.status = r.status; throw e; } return j; }); }, function () { online = false; throw new Error('Não foi possível conectar ao servidor.'); });
  }
  var fmtD = function (t) { return t ? new Date(t).toLocaleDateString('pt-BR') : '—'; };
  var fmtDT = function (t) { return t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'; };
  var STAT = { active: 'Ativa', available: 'Disponível', expired: 'Expirada', revoked: 'Revogada', consumed: 'Somada', none: 'Sem KEY' };
  var EVT = { created: 'KEY gerada', activated: 'KEY ativada', renewed: 'Renovada', assigned: 'Vinculada pelo admin', expired: 'Expirou', revoked: 'Revogada', unrevoked: 'Reativada', duration_changed: 'Duração alterada', reuse_attempt: 'Tentativa de reuso', activation_failed: 'Ativação recusada', account_created: 'Conta criada', account_recovered: 'Conta recuperada' };
  var tag = function (s) { return h('span', { class: 'tag t-' + s, text: STAT[s] || s }); };
  var plan = function (k) { return k.kind === 'perm' ? 'Permanente' : (k.days || k.plan) + ' dias'; };
  function copy(txt) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Copiado.'); }, function () { var t = h('textarea', { text: txt }); document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('Copiado.'); } catch (e) { toast('Não foi possível copiar.', true); } t.remove(); }); }
  function busy(btn, p) { btn.disabled = true; return p.then(function (r) { btn.disabled = false; return r; }, function (e) { btn.disabled = false; toast(e.message, true); throw e; }); }
  function modal(title, body, acts) { var m = h('div', { class: 'modal', on: { click: function (e) { if (e.target === m) m.remove(); } } }, h('div', { class: 'card' }, [h('h3', { text: title }), body, h('div', { class: 'acts' }, acts(function () { m.remove(); }))])); document.body.appendChild(m); return m; }
  function ask(title, text, okLabel, fn, danger) { modal(title, h('p', { class: 'help', text: text }), function (close) { return [h('button', { class: 'btn', text: 'Cancelar', on: { click: close } }), h('button', { class: 'btn ' + (danger ? 'bad' : 'pri'), text: okLabel, on: { click: function (e) { busy(e.target, fn()).then(close, function () {}); } } })]; }); }

  /* ---------------- login ---------------- */
  function login(msg) {
    var pw = h('input', { class: 'in', type: 'password', autocomplete: 'current-password', placeholder: 'Senha do administrador' }), er = h('div', { class: 'err', text: msg || '' }), go = h('button', { class: 'btn pri', text: 'ENTRAR' });
    function submit() { er.textContent = ''; busy(go, api('POST', '/login', { password: pw.value })).then(boot, function (e) { er.textContent = e.message; }); }
    pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); go.addEventListener('click', submit);
    $app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, [h('img', { src: 'img/logo.png', alt: '' }), h('h1', { text: 'KEY MANAGER' }), h('p', { text: 'JHÔNATA SENSI · acesso administrativo' }), h('div', { class: 'fld' }, [h('label', { text: 'Senha' }), pw]), er, go])));
    setTimeout(function () { pw.focus(); }, 50);
  }
  function boot() { api('GET', '/me').then(function (m) { me = m; shell(); }, function () { login(); }); }

  /* ---------------- shell ---------------- */
  var NAV = [['dash', 'Painel', 'dash'], ['gen', 'Gerar KEYs', 'gen'], ['keys', 'KEYs', 'key'], ['users', 'Usuários', 'users'], ['hist', 'Histórico', 'hist'], ['set', 'Ajustes', 'set']];
  function shell() {
    var main = h('div', { class: 'main' });
    var side = h('nav', { class: 'side' }, [h('div', { class: 'brand' }, [h('img', { src: 'img/logo.png', alt: '' }), h('div', [h('b', { text: 'JHÔNATA SENSI' }), h('small', { text: 'KEY MANAGER' })])])]);
    NAV.forEach(function (n) { side.appendChild(h('button', { class: 'nav' + (view === n[0] ? ' on' : ''), 'aria-label': n[1], on: { click: function () { view = n[0]; shell(); } } }, [icon(n[2]), h('span', { text: n[1] })])); });
    side.appendChild(h('div', { class: 'grow' }));
    side.appendChild(h('button', { class: 'nav', 'aria-label': 'Sair', on: { click: function () { api('POST', '/logout').then(function () { me = null; login(); }); } } }, [icon('out'), h('span', { text: 'Sair' })]));
    $app.replaceChildren(h('div', { class: 'shell' }, [side, main]));
    ({ dash: dash, gen: gen, keys: keys, users: users, hist: hist, set: settings })[view](main);
  }
  function title(t, extra) { return h('div', { class: 'top' }, [h('h2', { text: t }), extra || null]); }
  function greeting() { var hr = new Date().getHours(); return hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite'; }

  /* ---------------- dashboard ---------------- */
  function dash(main) {
    var conn = h('div', { class: 'conn' }, [h('span', { class: 'dot' }), h('span', { text: 'Conectado ao servidor' })]);
    main.appendChild(h('div', { class: 'hero' }, [h('h2', { text: greeting() + ', Jhônata! 👑' }), h('p', { text: 'Bem-vindo ao seu painel administrativo. Você está conectado como ' + me.role + ' da ' + me.system + '.' }),
      h('div', { class: 'meta' }, [h('div', [h('small', { text: 'Cargo' }), 'Desenvolvedor']), h('div', [h('small', { text: 'Nome do sistema' }), me.system]), h('div', [h('small', { text: 'Área' }), me.area]), h('div', [h('small', { text: 'Status da conexão' }), conn])])]));
    var box = h('div', [h('div', { class: 'empty', text: 'Carregando…' })]); main.appendChild(box);
    api('GET', '/stats').then(function (s) {
      var C = [['Total de KEYs', s.total, 'key'], ['Ativas', s.active, 'key'], ['Expiradas', s.expired, 'hist'], ['Permanentes', s.permanent, 'key'], ['Disponíveis', s.available, 'gen'], ['Revogadas', s.revoked, 'out'], ['Contas', s.accounts, 'users']];
      var max = Math.max.apply(null, s.perDay.map(function (d) { return d.n; }).concat([1]));
      box.replaceChildren(
        h('div', { class: 'grid' }, C.map(function (c, i) { return h('div', { class: 'card st', style: 'animation-delay:' + i * 40 + 'ms' }, [h('small', [c[0], icon(c[2])]), h('b', { text: c[1] })]); })),
        h('div', { class: 'two' }, [
          h('div', { class: 'card' }, [h('h3', { text: 'Ativações nos últimos 14 dias' }), h('div', { class: 'bars' }, s.perDay.map(function (d) { return h('i', { style: 'height:' + Math.max(3, d.n / max * 100) + '%', 'data-t': d.n + ' · ' + fmtD(d.day) }); })), h('div', { class: 'axis' }, s.perDay.map(function (d) { return h('span', { text: new Date(d.day).getUTCDate() }); }))]),
          h('div', { class: 'card' }, [h('h3', { text: 'Atividade recente' }), h('div', { class: 'feed' }, s.recent.length ? s.recent.map(function (e) { return h('div', [h('b', { text: EVT[e.type] || e.type }), h('span', { class: 'mono', text: e.hint ? '…' + e.hint : '' }), h('span', { text: e.account_id || '' }), h('small', { text: fmtDT(e.ts) })]); }) : [h('div', { class: 'empty', text: 'Nenhuma ativação ainda.' })])])]));
    }, function (e) { box.replaceChildren(h('div', { class: 'empty', text: e.message })); conn.replaceChildren(h('span', { class: 'dot off' }), h('span', { text: 'Sem conexão' })); });
  }

  /* ---------------- gerador ---------------- */
  function gen(main) {
    main.appendChild(title('Gerar KEYs'));
    var sel = 30, PRE = [1, 3, 7, 15, 30, 60, 90, 180, 365, 'perm'], chips = h('div', { class: 'chips' }), custom = h('input', { class: 'in', type: 'number', min: 1, max: 36500, placeholder: 'Dias' }), qty = h('input', { class: 'in', type: 'number', min: 1, max: 200, value: 1 }), note = h('input', { class: 'in', maxlength: 80, placeholder: 'Observação (opcional)' }), out = h('div', { class: 'out' });
    function draw() { chips.replaceChildren.apply(chips, PRE.map(function (d) { return h('button', { class: 'chip' + (sel === d ? ' on' : ''), text: d === 'perm' ? 'Permanente' : d + (d === 1 ? ' dia' : ' dias'), on: { click: function () { sel = d; custom.value = ''; draw(); } } }); })); }
    custom.addEventListener('input', function () { if (custom.value) { sel = +custom.value; draw(); } });
    draw();
    var go = h('button', { class: 'btn pri', text: 'GERAR KEY' });
    go.addEventListener('click', function () {
      var days = sel === 'perm' ? 'permanent' : sel; busy(go, api('POST', '/keys', { days: days, count: +qty.value || 1, note: note.value })).then(function (r) {
        toast(r.keys.length + ' KEY(s) gerada(s).');
        out.replaceChildren.apply(out, r.keys.map(function (k) { return h('div', { class: 'keyline' }, [h('b', { text: k.code }), h('span', { class: 'tag t-available', text: k.kind === 'perm' ? 'Permanente' : k.days + ' dias' }), h('button', { class: 'btn sm', text: 'Copiar', on: { click: function () { copy(k.code); } } })]); }).concat(r.keys.length > 1 ? [h('button', { class: 'btn', text: 'Copiar todas', on: { click: function () { copy(r.keys.map(function (k) { return k.code; }).join('\n')); } } })] : []));
      }, function () {});
    });
    main.appendChild(h('div', { class: 'card gen' }, [h('div', { class: 'fld' }, [h('label', { text: 'Duração' }), chips]), h('div', { class: 'row' }, [h('div', { class: 'fld' }, [h('label', { text: 'Personalizada (dias)' }), custom]), h('div', { class: 'fld' }, [h('label', { text: 'Quantidade' }), qty]), h('div', { class: 'fld', style: 'flex:1;min-width:180px' }, [h('label', { text: 'Observação' }), note])]), go,
      h('p', { class: 'help', text: 'Cada KEY é aleatória (criptográfica), única, e só funciona numa conta. A contagem de dias começa quando o jogador ativa. Permanente nunca expira. A KEY só aparece aqui e pode ser revelada depois em KEYs (fica no log).' }), out]));
  }

  /* ---------------- KEYs ---------------- */
  function pager(box, r, set) { var pages = Math.max(1, Math.ceil(r.total / r.size)); return h('div', { class: 'pager' }, [h('button', { class: 'btn sm', text: '‹', disabled: r.page <= 1, on: { click: function () { set(r.page - 1); } } }), h('span', { text: r.page + ' / ' + pages + ' · ' + r.total + ' itens' }), h('button', { class: 'btn sm', text: '›', disabled: r.page >= pages, on: { click: function () { set(r.page + 1); } } })]); }
  function keys(main) {
    main.appendChild(title('KEYs'));
    var st = 'all', q = '', page = 1, box = h('div'), search = h('input', { class: 'in', placeholder: 'Buscar (últimos 4, conta, nota…)' }), chips = h('div', { class: 'chips' });
    var F = [['all', 'Todas'], ['available', 'Disponíveis'], ['active', 'Ativas'], ['expired', 'Expiradas'], ['revoked', 'Revogadas'], ['permanent', 'Permanentes']];
    function load() {
      chips.replaceChildren.apply(chips, F.map(function (f) { return h('button', { class: 'chip' + (st === f[0] ? ' on' : ''), text: f[1], on: { click: function () { st = f[0]; page = 1; load(); } } }); }));
      api('GET', '/keys?status=' + st + '&search=' + encodeURIComponent(q) + '&page=' + page).then(function (r) {
        var rows = r.items.map(function (k) {
          return h('tr', [h('td', { class: 'mono', text: '#' + k.id + ' …' + k.hint }), h('td', [tag(k.status)]), h('td', { text: plan(k) }), h('td', { text: k.accountId ? (k.accountName || '') + ' ' + k.accountId : '—' }), h('td', { text: fmtD(k.createdAt) }), h('td', { text: fmtD(k.activatedAt) }), h('td', { text: k.kind === 'perm' ? '∞' : fmtD(k.expiresAt) }), h('td', { text: k.daysLeft == null ? '—' : k.daysLeft }),
            h('td', h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, [h('button', { class: 'btn sm', text: 'Ver', on: { click: function () { reveal(k); } } }), actions(k)]))]);
        });
        box.replaceChildren(h('div', { class: 'card wrap' }, rows.length ? h('table', { class: 'tbl' }, [h('thead', h('tr', ['KEY', 'Status', 'Plano', 'Conta', 'Criada', 'Ativada', 'Expira', 'Dias', ''].map(function (t) { return h('th', { text: t }); }))), h('tbody', rows)]) : h('div', { class: 'empty', text: 'Nenhuma KEY encontrada.' })), pager(box, r, function (p) { page = p; load(); }));
      }, function (e) { box.replaceChildren(h('div', { class: 'empty', text: e.message })); });
    }
    function reveal(k) { api('POST', '/keys/' + k.id + '/reveal', {}).then(function (r) { modal('KEY #' + k.id, h('div', { class: 'keyline' }, [h('b', { text: r.code })]), function (c) { return [h('button', { class: 'btn', text: 'Copiar', on: { click: function () { copy(r.code); } } }), h('button', { class: 'btn pri', text: 'Fechar', on: { click: c } })]; }); }, function (e) { toast(e.message, true); }); }
    function actions(k) {
      var a = [];
      if (k.status === 'revoked') a.push(h('button', { class: 'btn sm ok', text: 'Reativar', on: { click: function () { ask('Reativar KEY', 'A KEY volta ao estado anterior.', 'Reativar', function () { return api('POST', '/keys/' + k.id + '/unrevoke', {}).then(function () { toast('KEY reativada.'); load(); }); }); } } }));
      else a.push(h('button', { class: 'btn sm bad', text: 'Revogar', on: { click: function () { ask('Revogar KEY', 'O app do jogador perde o acesso na próxima verificação. Pode ser desfeito.', 'Revogar', function () { return api('POST', '/keys/' + k.id + '/revoke', {}).then(function () { toast('KEY revogada.'); load(); }); }, true); } } }));
      if (k.kind === 'temp' && k.accountId && k.status !== 'revoked') a.push(h('button', { class: 'btn sm', text: '+ Dias', on: { click: function () { days('Somar dias à KEY #' + k.id, 'Soma ao vencimento atual (ou a partir de hoje se já venceu).', function (d) { return api('POST', '/keys/' + k.id + '/renew', { days: d }).then(function () { toast('+' + d + ' dias.'); load(); }); }); } } }));
      if (k.status !== 'revoked') a.push(h('button', { class: 'btn sm', text: 'Duração', on: { click: function () { days('Alterar duração da KEY #' + k.id, 'Use um número de dias, ou escreva "perm" para permanente.', function (d) { return api('POST', '/keys/' + k.id + '/duration', { days: d }).then(function () { toast('Duração alterada.'); load(); }); }, true); } } }));
      if (k.status === 'available') a.push(h('button', { class: 'btn sm', text: 'Vincular', on: { click: function () { var i = h('input', { class: 'in', placeholder: 'JS-XXXXX-XXXXX' }); modal('Vincular KEY #' + k.id + ' a uma conta', i, function (c) { return [h('button', { class: 'btn', text: 'Cancelar', on: { click: c } }), h('button', { class: 'btn pri', text: 'Vincular', on: { click: function (e) { busy(e.target, api('POST', '/keys/' + k.id + '/assign', { accountId: i.value.trim().toUpperCase() })).then(function () { toast('KEY vinculada e ativada.'); c(); load(); }, function () {}); } } })]; }); } } }));
      return a;
    }
    search.addEventListener('input', function () { clearTimeout(search._t); search._t = setTimeout(function () { q = search.value; page = 1; load(); }, 300); });
    main.appendChild(h('div', { class: 'bar' }, [search, chips])); main.appendChild(box); load();
  }
  function days(t, help, fn, allowPerm) {
    var i = h('input', { class: 'in', placeholder: allowPerm ? 'Dias ou perm' : 'Dias' });
    modal(t, h('div', { class: 'fld' }, [h('p', { class: 'help', text: help }), i]), function (c) { return [h('button', { class: 'btn', text: 'Cancelar', on: { click: c } }), h('button', { class: 'btn pri', text: 'Confirmar', on: { click: function (e) { var v = i.value.trim().toLowerCase(); v = v.indexOf('perm') === 0 ? 'permanent' : parseInt(v, 10); if (!v) return toast('Informe os dias.', true); busy(e.target, fn(v)).then(c, function () {}); } } })]; });
  }

  /* ---------------- usuários ---------------- */
  function users(main) {
    main.appendChild(title('Usuários'));
    var q = '', st = 'all', page = 1, box = h('div'), search = h('input', { class: 'in', placeholder: 'Buscar por ID, apelido, aparelho…' }), chips = h('div', { class: 'chips' });
    function load() {
      chips.replaceChildren.apply(chips, [['all', 'Todos'], ['active', 'Ativos'], ['expired', 'Expirados'], ['none', 'Sem KEY'], ['revoked', 'Revogados']].map(function (f) { return h('button', { class: 'chip' + (st === f[0] ? ' on' : ''), text: f[1], on: { click: function () { st = f[0]; load(); } } }); }));
      api('GET', '/accounts?search=' + encodeURIComponent(q) + '&status=' + st + '&page=' + page).then(function (r) {
        var rows = r.items.map(function (a) { return h('tr', [h('td', { class: 'mono', text: a.id }), h('td', { text: a.nickname || '—' }), h('td', { text: fmtD(a.createdAt) }), h('td', { class: 'mono', text: a.keyHint ? '…' + a.keyHint : '—' }), h('td', { text: a.plan == null ? '—' : a.permanent ? 'Permanente' : a.plan + ' dias' }), h('td', [tag(a.status)]), h('td', { text: a.permanent ? '∞' : fmtD(a.expiresAt) }), h('td', { text: a.daysLeft == null ? '—' : a.daysLeft }), h('td', h('button', { class: 'btn sm', text: 'Abrir', on: { click: function () { detail(a.id); } } }))]); });
        box.replaceChildren(h('div', { class: 'card wrap' }, rows.length ? h('table', { class: 'tbl' }, [h('thead', h('tr', ['Conta', 'Apelido', 'Cadastro', 'KEY', 'Plano', 'Ativação', 'Expira', 'Dias', ''].map(function (t) { return h('th', { text: t }); }))), h('tbody', rows)]) : h('div', { class: 'empty', text: 'Nenhuma conta ainda. Elas aparecem quando o jogador abre o app ligado a este servidor.' })), pager(box, r, function (p) { page = p; load(); }));
      }, function (e) { box.replaceChildren(h('div', { class: 'empty', text: e.message })); });
    }
    function detail(id) {
      api('GET', '/accounts/' + id).then(function (d) {
        var a = d.account, body = h('div', { class: 'feed' }, [h('div', [h('b', { text: a.nickname || 'Sem apelido' }), h('span', { class: 'mono', text: a.id }), tag(a.status)]), h('div', { text: 'Cadastro: ' + fmtDT(a.createdAt) + ' · Visto: ' + fmtDT(a.lastSeen) }), h('div', { text: 'Aparelho: ' + (a.device || '—') + ' · App ' + (a.appVer || '—') + ' · Progresso na nuvem: ' + (a.dataBytes ? Math.round(a.dataBytes / 1024) + ' KB' : 'nenhum') }), h('div', { text: 'Plano: ' + (a.plan == null ? '—' : a.permanent ? 'Permanente' : a.plan + ' dias') + ' · Dias restantes: ' + (a.daysLeft == null ? '—' : a.daysLeft) }), h('h3', { text: 'Renovações e ativações' })].concat(d.renewals.length ? d.renewals.map(function (e) { return h('div', [h('b', { text: EVT[e.type] || e.type }), h('span', { text: e.days ? '+' + e.days + ' dias' : '' }), h('small', { text: fmtDT(e.ts) + ' · ' + e.actor })]); }) : [h('div', { class: 'empty', text: 'Sem renovações.' })]));
        modal('Conta ' + a.id, body, function (c) { return [h('button', { class: 'btn', text: '+ Dias', on: { click: function () { days('Renovar conta ' + a.id, 'Soma dias ao vencimento atual.', function (n) { return api('POST', '/accounts/' + a.id + '/renew', { days: n }).then(function () { toast('Renovada.'); c(); load(); }); }); } } }), h('button', { class: 'btn pri', text: 'Conceder KEY', on: { click: function () { days('Conceder KEY nova a ' + a.id, 'Cria e vincula uma KEY. Se já tiver acesso, os dias somam.', function (n) { return api('POST', '/accounts/' + a.id + '/grant', { days: n }).then(function () { toast('KEY concedida.'); c(); load(); }); }, true); } } }), h('button', { class: 'btn', text: 'Fechar', on: { click: c } })]; });
      }, function (e) { toast(e.message, true); });
    }
    search.addEventListener('input', function () { clearTimeout(search._t); search._t = setTimeout(function () { q = search.value; page = 1; load(); }, 300); });
    main.appendChild(h('div', { class: 'bar' }, [search, chips])); main.appendChild(box); load();
  }

  /* ---------------- histórico ---------------- */
  function hist(main) {
    main.appendChild(title('Histórico'));
    var type = 'all', q = '', page = 1, tab = 'ev', box = h('div'), search = h('input', { class: 'in', placeholder: 'Buscar conta, KEY, nota…' }), chips = h('div', { class: 'chips' });
    var T = [['all', 'Tudo'], ['created', 'Geradas'], ['activated', 'Ativadas'], ['renewed', 'Renovadas'], ['expired', 'Expiradas'], ['revoked', 'Revogadas'], ['reuse_attempt', 'Reuso'], ['account_created', 'Contas'], ['log', 'Ações do admin']];
    function load() {
      chips.replaceChildren.apply(chips, T.map(function (f) { return h('button', { class: 'chip' + ((f[0] === 'log' ? tab === 'log' : tab === 'ev' && type === f[0]) ? ' on' : ''), text: f[1], on: { click: function () { if (f[0] === 'log') tab = 'log'; else { tab = 'ev'; type = f[0]; } page = 1; load(); } } }); }));
      if (tab === 'log') return api('GET', '/log?page=' + page).then(function (r) { box.replaceChildren(h('div', { class: 'card wrap' }, h('table', { class: 'tbl' }, [h('thead', h('tr', ['Quando', 'Ação', 'Alvo', 'Detalhe', 'IP'].map(function (t) { return h('th', { text: t }); }))), h('tbody', r.items.map(function (l) { return h('tr', [h('td', { text: fmtDT(l.ts) }), h('td', { text: l.action }), h('td', { text: l.target || '' }), h('td', { text: l.detail || '' }), h('td', { class: 'mono', text: l.ip || '' })]); }))])), pager(box, r, function (p) { page = p; load(); })); }, function (e) { box.replaceChildren(h('div', { class: 'empty', text: e.message })); });
      api('GET', '/history?type=' + type + '&search=' + encodeURIComponent(q) + '&page=' + page).then(function (r) {
        box.replaceChildren(h('div', { class: 'card wrap' }, r.items.length ? h('table', { class: 'tbl' }, [h('thead', h('tr', ['Quando', 'Evento', 'KEY', 'Conta', 'Dias', 'Detalhe', 'Por'].map(function (t) { return h('th', { text: t }); }))), h('tbody', r.items.map(function (e) { return h('tr', [h('td', { text: fmtDT(e.ts) }), h('td', { text: EVT[e.type] || e.type }), h('td', { class: 'mono', text: e.hint ? '…' + e.hint : '' }), h('td', { class: 'mono', text: e.account_id || '' }), h('td', { text: e.days || '' }), h('td', { text: e.detail || '' }), h('td', { text: e.actor || '' })]); }))]) : h('div', { class: 'empty', text: 'Nada por aqui.' })), pager(box, r, function (p) { page = p; load(); }));
      }, function (e) { box.replaceChildren(h('div', { class: 'empty', text: e.message })); });
    }
    search.addEventListener('input', function () { clearTimeout(search._t); search._t = setTimeout(function () { q = search.value; page = 1; tab = 'ev'; load(); }, 300); });
    main.appendChild(h('div', { class: 'bar' }, [search])); main.appendChild(h('div', { class: 'bar' }, [chips])); main.appendChild(box); load();
  }

  /* ---------------- ajustes ---------------- */
  function settings(main) {
    main.appendChild(title('Ajustes'));
    var cur = h('input', { class: 'in', type: 'password', autocomplete: 'current-password' }), nx = h('input', { class: 'in', type: 'password', autocomplete: 'new-password' }), go = h('button', { class: 'btn pri', text: 'Trocar senha' });
    go.addEventListener('click', function () { busy(go, api('POST', '/password', { current: cur.value, next: nx.value })).then(function () { toast('Senha trocada. Outras sessões foram encerradas.'); cur.value = nx.value = ''; }, function () {}); });
    main.appendChild(h('div', { class: 'card gen' }, [h('h3', { text: 'Senha do administrador' }), h('div', { class: 'fld' }, [h('label', { text: 'Senha atual' }), cur]), h('div', { class: 'fld' }, [h('label', { text: 'Nova senha (10+ caracteres, letras e números)' }), nx]), go, h('p', { class: 'help', text: 'A senha é guardada no servidor como hash (scrypt). Nunca aparece no código do site.' })]));
    main.appendChild(h('div', { class: 'card', style: 'margin-top:12px' }, [h('h3', { text: 'Conectar o aplicativo' }), h('p', { class: 'help' }, ['No app JHÔNATA SENSI, abra ', h('b', { text: 'Ajustes → Servidor de KEYs' }), ' (ou edite ', h('code', { text: 'J.access.config.endpoint' }), ') e informe este endereço:']), h('div', { class: 'keyline', style: 'margin-top:10px' }, [h('b', { text: location.origin + '/api/app' }), h('button', { class: 'btn sm', text: 'Copiar', on: { click: function () { copy(location.origin + '/api/app'); } } })]), h('p', { class: 'help', style: 'margin-top:10px', text: 'No servidor, APP_ORIGINS precisa listar a origem do app (ex.: https://seu-usuario.github.io).' })]));
  }

  boot();
})();

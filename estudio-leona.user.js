// ==UserScript==
// @name         Estúdio Eternize
// @namespace    eternize.estudio
// @icon         https://raw.githubusercontent.com/omisael-crypto/estudio-eternize-controle-remoto/main/icone.png
// @version      1.2.0
// @description  Mostra as fotos que o cliente enviou no chat da Leona, separa por pessoa e manda para o Estúdio Eternize.
// @updateURL    https://raw.githubusercontent.com/omisael-crypto/estudio-eternize-controle-remoto/main/estudio-eternize.user.js
// @downloadURL  https://raw.githubusercontent.com/omisael-crypto/estudio-eternize-controle-remoto/main/estudio-eternize.user.js
// @match        https://app.leonasolutions.io/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      127.0.0.1
// @connect      localhost
// @connect      b-cdn.net
// @connect      leona-production.b-cdn.net
// @connect      raw.githubusercontent.com
// ==/UserScript==

// CARREGADOR do Estúdio Eternize (1.2.0). Este arquivo quase nunca muda: ele baixa o código do controle remoto do GitHub, guarda uma cópia
// e roda. Ao abrir ou recarregar a Leona (e depois de hora em hora) confere se saiu versão nova; quando sai, baixa e recarrega a Leona sozinho assim que o editor
// não estiver no meio de nada (painel fechado, sem mensagem sendo digitada, sem envio em andamento).
// 1.2.0 (recuperação sozinha): só aceita código inteiro e sem erro de sintaxe; guarda a ÚLTIMA CÓPIA QUE FUNCIONOU e volta para ela se a nova não subir;
// avisa na tela quando não conseguiu rodar; menu com "voltar para a última versão que funcionou" e "limpar e baixar de novo".
(function () {
  'use strict';
  const URL_CODIGO = 'https://raw.githubusercontent.com/omisael-crypto/estudio-eternize-controle-remoto/main/estudio-eternize.js';
  const CONFERIR_A_CADA = 3600000;   // de hora em hora (e sempre que a Leona é aberta ou recarregada)
  const w = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const ARGS = ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_listValues', 'GM_registerMenuCommand', 'unsafeWindow'];
  const compilar = codigo => new Function(...ARGS, codigo);   // só confere a sintaxe: não executa nada
  const rodar = codigo => compilar(codigo)(GM_xmlhttpRequest, GM_getValue, GM_setValue, GM_deleteValue, GM_listValues, GM_registerMenuCommand, w);
  const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return t.length + ':' + h; };
  const inteiro = t => typeof t === 'string' && t.length > 100000 && /Estúdio Eternize — controle remoto/.test(t) && /\}\)\(\);\s*$/.test(t);

  const baixar = () => new Promise((ok, erro) => GM_xmlhttpRequest({
    method: 'GET', url: URL_CODIGO + '?t=' + Math.floor(Date.now() / 60000), timeout: 20000,
    onload: r => {
      if (r.status !== 200) return erro(new Error('HTTP ' + r.status));
      const t = r.responseText;
      if (!inteiro(t)) return erro(new Error('arquivo incompleto'));
      try { compilar(t); } catch (e) { return erro(new Error('código novo com erro: ' + e.message)); }
      if (hash(t) === GM_getValue('__ruim', '')) return erro(new Error('esta versão já falhou aqui'));
      ok(t);
    },
    onerror: () => erro(new Error('sem conexão')), ontimeout: () => erro(new Error('tempo esgotado')),
  }));

  // ---- aviso na tela (para o editor não ficar sem saber que parou) ----
  function avisar(msg, botao, acao) {
    try {
      const antigo = document.getElementById('estudio-aviso-carregador'); if (antigo) antigo.remove();
      const d = document.createElement('div'); d.id = 'estudio-aviso-carregador';
      d.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:2147483001;max-width:520px;background:#7a1d1d;color:#fff;border-radius:10px;padding:10px 14px;font:13px/1.4 system-ui,Segoe UI,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.5);display:flex;gap:10px;align-items:center';
      const t = document.createElement('span'); t.textContent = msg; d.appendChild(t);
      const b = document.createElement('button'); b.textContent = botao || 'Recarregar a Leona'; b.style.cssText = 'cursor:pointer;border:0;border-radius:8px;padding:6px 10px;font-weight:700';
      b.addEventListener('click', () => { try { if (acao) acao(); } catch (e) {} location.reload(); });
      d.appendChild(b); (document.body || document.documentElement).appendChild(d);
    } catch (e) {}
  }

  // ---- o editor está ocupado? (para não recarregar no meio do trabalho) ----
  let ultimoToque = Date.now();
  for (const ev of ['mousemove', 'keydown', 'pointerdown', 'wheel']) window.addEventListener(ev, () => { ultimoToque = Date.now(); }, { passive: true, capture: true });
  function ocioso() {
    if (w.__estudioOcupado > 0) return false;                                   // enviando ao chat agora
    const raiz = document.getElementById('estudio-leona-raiz');
    if (raiz && raiz.shadowRoot && raiz.shadowRoot.querySelector('#veu.on')) return false;   // painel do Estúdio aberto
    const caixa = [...document.querySelectorAll('textarea, [contenteditable="true"], input[type=text]')].find(e => /mensagem/i.test((e.getAttribute('placeholder') || '') + (e.getAttribute('aria-label') || '') + (e.getAttribute('data-placeholder') || '')));
    if (caixa && ((caixa.value || caixa.textContent || '').trim().length > 0)) return false;   // mensagem sendo digitada
    return document.visibilityState === 'hidden' || Date.now() - ultimoToque > 90 * 1000;
  }

  let pendente = false;   // já baixou uma versão nova e está esperando o editor ficar livre para recarregar
  function aplicarQuandoLivre() {
    if (pendente) return; pendente = true;
    const espera = setInterval(() => { if (ocioso()) { clearInterval(espera); location.reload(); } }, 15000);
  }
  async function conferir(emUso) {
    try {
      const novo = await baixar();
      GM_setValue('__ultima', Date.now());
      if (novo !== GM_getValue('__codigo', '')) GM_setValue('__codigo', novo);
      if (novo !== emUso) aplicarQuandoLivre();
    } catch (e) { console.warn('[Estúdio Eternize] não consegui conferir atualização:', e && e.message); }
  }

  (async () => {
    const salvo = GM_getValue('__codigo', '');
    const bom = GM_getValue('__codigo_bom', '');
    try {
      GM_registerMenuCommand('Atualizar o Estúdio agora', () => location.reload());
      GM_registerMenuCommand('Estúdio: voltar para a última versão que funcionou', () => { const b = GM_getValue('__codigo_bom', ''); if (b) { GM_setValue('__ruim', hash(GM_getValue('__codigo', ''))); GM_setValue('__codigo', b); } location.reload(); });
      GM_registerMenuCommand('Estúdio: limpar a cópia e baixar de novo', () => { GM_deleteValue('__codigo'); GM_deleteValue('__codigo_bom'); GM_deleteValue('__ruim'); location.reload(); });
    } catch (e) {}
    let codigo = salvo || bom;
    // Ao abrir/recarregar a Leona: tenta pegar a versão mais nova ANTES de rodar (espera pouco se já tem uma guardada).
    const tentativa = baixar().then(n => n, () => null);
    const novo = codigo ? await Promise.race([tentativa, new Promise(r => setTimeout(() => r(null), 2500))]) : await tentativa;
    if (novo) { codigo = novo; GM_setValue('__codigo', novo); GM_setValue('__ultima', Date.now()); }
    if (!codigo) { console.error('[Estúdio Eternize] não consegui baixar o código. Confira a internet.'); avisar('Estúdio Eternize: não consegui baixar o código (internet?).', 'Tentar de novo'); return; }
    let rodando = codigo;
    try { rodar(codigo); } catch (e) {
      console.error('[Estúdio Eternize] o código não rodou:', e);
      GM_setValue('__ruim', hash(codigo));
      if (bom && bom !== codigo) {
        try { rodar(bom); rodando = bom; GM_setValue('__codigo', bom); console.warn('[Estúdio Eternize] voltei para a última versão que funcionou.'); }
        catch (e2) { avisar('Estúdio Eternize parou e não consegui recuperar sozinho.', 'Limpar e baixar de novo', () => { GM_deleteValue('__codigo'); GM_deleteValue('__codigo_bom'); GM_deleteValue('__ruim'); }); return; }
      } else { avisar('Estúdio Eternize parou: o código baixado deu erro.', 'Limpar e baixar de novo', () => { GM_deleteValue('__codigo'); GM_deleteValue('__codigo_bom'); GM_deleteValue('__ruim'); }); return; }
    }
    if (salvo && !novo) tentativa.then(n => { if (n) { GM_setValue('__codigo', n); GM_setValue('__ultima', Date.now()); if (n !== rodando) aplicarQuandoLivre(); } });   // a internet estava lenta: aplica quando chegar
    // vigia de saúde: em 30 s o painel do Estúdio tem que ter aparecido. Se sim, esta cópia vira a "última que funcionou". Se não, volta para a anterior.
    setTimeout(() => {
      if (document.getElementById('estudio-leona-raiz')) { if (GM_getValue('__codigo_bom', '') !== rodando) GM_setValue('__codigo_bom', rodando); return; }
      const b = GM_getValue('__codigo_bom', '');
      if (b && b !== rodando && !sessionStorage.getItem('__estudio_volta')) {
        sessionStorage.setItem('__estudio_volta', '1'); GM_setValue('__ruim', hash(rodando)); GM_setValue('__codigo', b); location.reload();
      } else avisar('Estúdio Eternize não terminou de abrir nesta aba.', 'Recarregar a Leona');
    }, 30000);
    setInterval(() => conferir(rodando), CONFERIR_A_CADA);   // e de hora em hora enquanto a Leona estiver aberta
  })();
})();

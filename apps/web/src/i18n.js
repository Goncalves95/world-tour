// ============================================================================
//  Línguas: inglês por omissão (portefólio oficial), português com o botão EN/PT ou ?lang=pt.
//  A escolha fica guardada (localStorage). Mudar de língua recarrega a página com o arranque rápido:
//  as placas e os carimbos são desenhados em canvas no arranque, já na língua certa.
//
//  - t('chave', { var }) devolve o texto na língua atual (com {var} substituído);
//  - applyDom() traduz o HTML estático: data-i18n (texto), data-i18n-html (HTML), data-i18n-title (dica);
//  - localize(obj) junta as substituições de obj.pt (conteúdo em content/*.json) quando a língua é pt.
// ============================================================================
const KEY = 'wt-lang';
const pick = () => {
  if (typeof location === 'undefined') return 'en';            // testes em Node
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'pt') { try { localStorage.setItem(KEY, q); } catch { /* sem armazenamento */ } return q; }
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'pt') return s; } catch { /* idem */ }
  return 'en';
};
export const lang = pick();

const D = {
  en: {
    // HUD
    'hud.orbit': '◎ free orbit', 'hud.orbit.title': 'Free orbit: see the whole planet (O key)',
    'hud.passport': '▤ passport {n}/{total}', 'hud.passport.title': 'Passport: stamps from the places you visited (P key)',
    'hud.sound.on': '♪ sound: on', 'hud.sound.off': '♪ sound: off', 'hud.sound.title': 'Sound (M key)',
    'hud.about': '◉ about me', 'hud.about.title': 'Who I am (I key)',
    'hud.lang': 'PT', 'hud.lang.title': 'Ver em português',
    'hud.social': 'Social links',
    'hud.hint': 'WASD drive · Shift boost · Enter project · 1-8 travel · H start · P passport · I about me · V/O orbit · C Sky · Q quality · M sound · mouse: camera',
    'hud.stats': '{fps} fps ({ms} ms) · quality {q}{auto} · fur {fur} · {tri}k tri{gpu}',
    'q.alta': 'high', 'q.baixa': 'low', 'q.mínima': 'minimum',
    // destinos
    'card.view': 'view project', 'card.contacts': 'view contacts', 'card.recipe': 'view the recipe',
    'project.kicker': 'destination {n} of {total}', 'project.role': 'role', 'project.date': 'date',
    'project.recipe': 'recipe · {title}', 'project.live': 'see it live · {site}', 'project.code': 'code on GitHub',
    'project.private': 'No public demo or open-source code (private project).', 'project.back': 'back to the road',
    'project.close': 'close',
    // cartaz / sobre mim
    'intro.start': 'press any key to drive', 'intro.closeKeys': 'Esc or I to close', 'intro.closeTouch': 'tap outside to close',
    'intro.continueTouch': 'tap to continue', 'intro.drive': '▶ drive', 'intro.orKey': 'or press any key',
    'intro.keys': '<kbd>W A S D</kbd> drive <kbd>Enter</kbd> project <kbd>1-8</kbd> travel <kbd>P</kbd> passport <kbd>O</kbd> orbit <kbd>I</kbd> about me <kbd>M</kbd> sound <kbd>L</kbd> PT',
    'intro.cv': 'CV (PDF)', 'intro.classic': 'classic site',
    // ecrã tátil
    'mob.title': "You're on a touch screen.",
    'mob.text': 'World Tour is driven with a keyboard. On a phone or tablet, the full version of my portfolio is the classic site; you can also take a look at the planet in orbit mode (drag with your finger).',
    'mob.classic': 'open the classic site ↗', 'mob.orbit': '◎ explore the planet',
    // arranque
    'boot.gpu': 'detecting GPU', 'boot.mount': 'mounting /home/fernando', 'boot.mount.x': '8 projects, 1 dog, 0 known bugs',
    'boot.planet': 'generating the planet', 'boot.planet.x': '48,020 triangles, ocean, stars',
    'boot.zones': 'loading destinations', 'boot.zones.x': '{n} destinations',
    'boot.roads': 'paving roads', 'boot.roads.x': '{road} m, {bridge} m of bridges, {signs} signs',
    'boot.map': 'drawing the map', 'boot.map.x': 'sea, biomes, roads',
    'boot.start': 'building the start', 'boot.start.x': 'parking lot on the island',
    'boot.props': 'planting trees', 'boot.props.x': '{trees} trees, {cactus} cacti, {rocks} rocks',
    'boot.shaders': 'compiling shaders', 'boot.online': '{n} destinations online',
    'boot.services': 'starting services', 'boot.services.x': 'sound · passport · minimap · portal',
    'boot.login': 'login: visitor', 'boot.prompt': 'visitor@fernando-os', 'boot.cmd': './world-tour --mode=drive',
    // passaporte
    'pass.title': 'Passport · Fernando OS', 'pass.count': '{n}/{total} destinations',
    'pass.help': 'Open the card of each destination (Enter) to get its stamp.', 'pass.reset': 'restart the journey',
    'pass.stamped': '{name} · stamped', 'pass.stampAlt': 'stamp {name}',
    'done.title': 'Round the world, complete', 'done.msg': '{n}/{total} destinations stamped. Thanks for the trip! Shall we talk?',
    // placas e monumentos
    'nav.next': 'next stop', 'nav.here': 'you are at',
    'sign.start': 'Start', 'future.master': "Master's", 'future.brazil': 'Brazil',
  },
  pt: {
    'hud.orbit': '◎ órbita livre', 'hud.orbit.title': 'Órbita livre: ver o planeta todo (tecla O)',
    'hud.passport': '▤ passaporte {n}/{total}', 'hud.passport.title': 'Passaporte: carimbos dos destinos visitados (tecla P)',
    'hud.sound.on': '♪ som: ligado', 'hud.sound.off': '♪ som: desligado', 'hud.sound.title': 'Som (tecla M)',
    'hud.about': '◉ sobre mim', 'hud.about.title': 'Quem sou eu (tecla I)',
    'hud.lang': 'EN', 'hud.lang.title': 'View in English',
    'hud.social': 'Redes sociais',
    'hud.hint': 'WASD conduzir · Shift turbo · Enter projeto · 1-8 viajar · H início · P passaporte · I sobre mim · V/O órbita · C Sky · Q qualidade · M som · rato: câmara',
    'hud.stats': '{fps} fps ({ms} ms) · qualidade {q}{auto} · pelo {fur} · {tri}k tri{gpu}',
    'q.alta': 'alta', 'q.baixa': 'baixa', 'q.mínima': 'mínima',
    'card.view': 'ver projeto', 'card.contacts': 'ver contactos', 'card.recipe': 'ver a receita',
    'project.kicker': 'destino {n} de {total}', 'project.role': 'papel', 'project.date': 'data',
    'project.recipe': 'receita · {title}', 'project.live': 'ver online · {site}', 'project.code': 'código no GitHub',
    'project.private': 'Sem demo pública nem código aberto (projeto privado).', 'project.back': 'voltar à estrada',
    'project.close': 'fechar',
    'intro.start': 'carrega numa tecla para conduzir', 'intro.closeKeys': 'Esc ou I para fechar', 'intro.closeTouch': 'toca fora para fechar',
    'intro.continueTouch': 'toca para continuar', 'intro.drive': '▶ conduzir', 'intro.orKey': 'ou carrega numa tecla',
    'intro.keys': '<kbd>W A S D</kbd> conduzir <kbd>Enter</kbd> projeto <kbd>1-8</kbd> viajar <kbd>P</kbd> passaporte <kbd>O</kbd> órbita <kbd>I</kbd> sobre mim <kbd>M</kbd> som <kbd>L</kbd> EN',
    'intro.cv': 'CV (PDF)', 'intro.classic': 'site clássico',
    'mob.title': 'Estás num ecrã tátil.',
    'mob.text': 'O World Tour conduz-se com teclado. Num telemóvel ou tablet, a versão completa do meu portefólio é o site clássico; também podes espreitar o planeta em modo órbita (arrastar com o dedo).',
    'mob.classic': 'abrir o site clássico ↗', 'mob.orbit': '◎ espreitar o planeta',
    'boot.gpu': 'a detetar a GPU', 'boot.mount': 'a montar /home/fernando', 'boot.mount.x': '8 projetos, 1 cão, 0 bugs conhecidos',
    'boot.planet': 'a gerar o planeta', 'boot.planet.x': '48 020 triângulos, oceano, estrelas',
    'boot.zones': 'a carregar destinos', 'boot.zones.x': '{n} destinos',
    'boot.roads': 'a pavimentar estradas', 'boot.roads.x': '{road} m, {bridge} m de pontes, {signs} placas',
    'boot.map': 'a desenhar o mapa', 'boot.map.x': 'mar, biomas, estradas',
    'boot.start': 'a construir o início', 'boot.start.x': 'parque de estacionamento na ilha',
    'boot.props': 'a plantar árvores', 'boot.props.x': '{trees} árvores, {cactus} cactos, {rocks} rochas',
    'boot.shaders': 'a compilar shaders', 'boot.online': '{n} destinos online',
    'boot.services': 'a iniciar serviços', 'boot.services.x': 'som · passaporte · minimapa · portal',
    'boot.login': 'login: visitante', 'boot.prompt': 'visitante@fernando-os', 'boot.cmd': './world-tour --modo=conduzir',
    'pass.title': 'Passaporte · Fernando OS', 'pass.count': '{n}/{total} destinos',
    'pass.help': 'Abre o cartão de cada destino (Enter) para receber o carimbo.', 'pass.reset': 'recomeçar viagem',
    'pass.stamped': '{name} · carimbado', 'pass.stampAlt': 'carimbo {name}',
    'done.title': 'Volta ao mundo completa', 'done.msg': '{n}/{total} destinos carimbados. Obrigado pela viagem! Vamos falar?',
    'nav.next': 'próximo destino', 'nav.here': 'chegaste a',
    'sign.start': 'Início', 'future.master': 'Mestrado', 'future.brazil': 'Brasil',
  },
};

export function t(key, vars = {}) {
  const s = D[lang][key] ?? D.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

// conteúdo: campos em inglês + objeto "pt" com as substituições (recursivo só no 1.º nível)
export function localize(obj) {
  if (!obj || lang === 'en' || !obj.pt) { const { pt, ...rest } = obj || {}; return rest; }
  const { pt, ...rest } = obj;
  return { ...rest, ...pt };
}

export function applyDom(root = document) {
  document.documentElement.lang = lang === 'pt' ? 'pt-PT' : 'en';
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

// trocar de língua: guarda e recarrega com o arranque rápido (sem a animação do terminal)
export function switchLang() {
  const next = lang === 'en' ? 'pt' : 'en';
  try { localStorage.setItem(KEY, next); sessionStorage.setItem('wt-fastboot', '1'); } catch { /* idem */ }
  const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.toString();
}

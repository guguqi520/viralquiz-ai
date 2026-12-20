/* Two seeded observation games. No assets, timers or network requests. */
(function () {
  'use strict';
  const games = window.VQTwists = window.VQTwists || {};
  const ink = '#191833', gold = '#ffda87', cream = '#fff7de';
  const paint = [
    ['#7aeddf', '#21a9b5', '#206482'], ['#ffcb85', '#fb8664', '#ba4261'],
    ['#e8caff', '#aa86fc', '#6554bc'], ['#fcf28b', '#eeac42', '#c76738'],
    ['#e1ff95', '#8cd473', '#38898a'], ['#ffbddf', '#fa74ad', '#b54990']
  ];
  // Each badge is drawn around a common inlay. Its asymmetric silhouette
  // ensures that the rotations in round two are always distinguishable.
  function badge(kind, tone, mark, turn) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('transform', 'rotate(' + turn + ' 32 32)');
    g.setAttribute('stroke-linejoin', 'round');
    g.setAttribute('stroke-linecap', 'round');
    svg.append(g);
    function path(fill, d, width = 0, stroke = ink) {
      const shape = document.createElementNS(ns, 'path');
      shape.setAttribute('d', d);
      shape.setAttribute('fill', fill);
      if (width) {
        shape.setAttribute('stroke', stroke);
        shape.setAttribute('stroke-width', width);
      }
      g.append(shape);
    }
    const [light, main, shade] = paint[tone];
    if (kind === 0) { // potion
      path(gold, 'M24 5H40L38 15H26Z', 2);
      path(light, 'M22 13H42V19H39V23C61 31 55 58 32 58S3 31 25 23V19H22Z', 2);
      path(main, 'M14 36Q24 30 32 35T50 34C56 61 10 62 14 36');
      path(shade, 'M17 45Q32 56 49 42Q41 63 20 51Z');
      path('none', 'M19 31L23 28M26 16H31', 3, cream);
    } else if (kind === 1) { // parcel
      path(main, 'M10 23H54V54H10Z', 2);
      path(shade, 'M11 26H53V33L11 28Z');
      path(light, 'M32 17C5 21 10 -6 32 14C54 -6 59 21 32 17Z', 2);
      path(light, 'M6 16H58V27H6Z', 2);
      path(gold, 'M27 16H37V54H27Z', 1.5);
      path(cream, 'M10 19H21V22H10Z');
    } else if (kind === 2) { // moonlit tent
      path(main, 'M31 4L46 9L31 14Z', 2);
      path('none', 'M31 5V20', 2.5, gold);
      path(light, 'M32 15L59 54H5Z', 2);
      path(main, 'M32 16L58 53H25Z');
      path(shade, 'M32 29L46 53H18Z');
      path('none', 'M5 55H59', 3, gold);
      path('none', 'M22 35L27 27', 2.5, cream);
    } else if (kind === 3) { // field journal
      path(shade, 'M17 7H51V56H17Q10 56 10 49V14Q10 7 17 7Z', 2);
      path(cream, 'M17 47H51V54H17Q10 50 17 47Z');
      path(main, 'M17 7H52V47H17Q12 47 11 51V14Q11 7 17 7Z', 2);
      path(light, 'M18 8H23V46H18Z');
      path(gold, 'M36 47H45V60L41 56L36 60Z', 1.5);
      path('none', 'M28 16H44', 3, cream);
    } else if (kind === 4) { // cut stone
      path(main, 'M5 24L17 10H47L59 24L32 57Z', 2);
      path(light, 'M6 24L18 11H46L58 24Z');
      path(shade, 'M5 24H20L32 57L44 24H59L32 57Z');
      path(cream, 'M20 24L32 11L44 24Z');
      path('none', 'M11 21L17 15', 2.5, cream);
    } else { // lantern
      path('none', 'M24 16C19 2 45 2 40 16', 4, gold);
      path(light, 'M20 15H44Q66 34 44 51H20Q-2 34 20 15Z', 2);
      path(main, 'M24 15H40Q54 34 40 51H24Q10 34 24 15');
      path(shade, 'M19 47Q30 51 45 45L41 51H23Z');
      path(gold, 'M18 12H46V18H18ZM18 49H46V55H18ZM29 55H35V61H29Z', 2);
      path('none', 'M16 27L19 23', 2.5, cream);
    }
    path(ink, 'M20 34A12 12 0 1 0 44 34A12 12 0 1 0 20 34');
    path(cream, [
      'M32 24L35 31L42 31L36 36L38 43L32 39L26 43L28 36L22 31L29 31Z',
      'M32 24L40 34L32 44L24 34Z',
      'M24 34A8 8 0 1 0 40 34A8 8 0 1 0 24 34',
      'M24 26H40V42H24Z'
    ][mark]);
    return svg;
  }

  // Shared round logic. The first try counts. A mistake before the last
  // round allows a retry, while any final choice immediately settles play.
  function rounds(ctx, count, render) {
    const { root, tr, el, button } = ctx;
    const title = tr('Round', '第', '第', 'Ronda', 'Rodada', 'ラウンド', 'Runde', 'Manche', 'Babak', '라운드');
    const next = tr('Next round', '下一轮', '下一輪', 'Siguiente ronda', 'Próxima rodada', '次のラウンド', 'Nächste Runde', 'Manche suivante', 'Babak berikutnya', '다음 라운드');
    const retry = tr('Try again.', '再试一次。', '再試一次。', 'Inténtalo de nuevo.', 'Tente de novo.', 'もう一度挑戦しよう。', 'Versuch es noch einmal.', 'Réessaie.', 'Coba lagi.', '다시 도전해 보세요.');
    const score = tr('First try', '一次答对', '一次答對', 'Al primer intento', 'De primeira', '一発正解', 'Beim ersten Versuch', 'Du premier coup', 'Benar pada percobaan pertama', '첫 시도 정답');
    let good = 0;
    function start(i) {
      if (!ctx.active()) return;
      root.replaceChildren();
      let clean = true, locked = false;
      const holder = el('div', 'tws-stage');
      const bar = el('div', 'tws-status');
      const suffix = ctx.lang === 'zh-CN' ? ' 轮' : ctx.lang === 'zh-TW' ? ' 輪' : '';
      bar.append(el('strong', '', title + ' ' + (i + 1) + (suffix ? suffix + ' / 共 ' : ' / ') + count + suffix));
      const dots = el('div', 'tws-progress');
      dots.setAttribute('aria-hidden', 'true');
      for (let n = 0; n < count; n++) dots.append(el('i', n <= i ? 'tws-on' : ''));
      bar.append(dots);
      const play = el('div', 'tws-play');
      const message = el('div', 'tws-feedback');
      const status = el('span');
      status.setAttribute('role', 'status');
      message.append(status);
      holder.append(bar, play, message);
      root.append(holder);
      function choose(ok, explanation, reveal) {
        if (!ctx.active() || locked) return;
        if (!ok) clean = false;
        if (!ok && i + 1 < count) {
          status.textContent = retry;
          return;
        }
        locked = true;
        if (clean) good++;
        play.querySelectorAll('button').forEach(b => { b.disabled = true; });
        reveal();
        status.textContent = '';
        if (i + 1 === count) {
          ctx.finish(good === count, score + ' ' + good + '/' + count + ' · ' + explanation);
        } else {
          status.textContent = explanation;
          const advance = button(next + ' →', () => {
            if (holder.parentNode === root) start(i + 1);
          }, 'tw-button tw-go');
          message.append(advance);
          advance.focus({ preventScroll: true });
        }
      }
      render(i, play, choose);
      if (i > 0) {
        bar.tabIndex = -1;
        bar.focus({ preventScroll: true });
        if (bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: 'start' });
      }
    }
    start(0);
  }

  games.spot = function (ctx) {
    const { tr, rand, el, button, pro } = ctx;
    const prompt = tr('Tap the one changed tile in either picture.', '两幅图中只有一格不同，点任意一幅中的那一格。', '兩幅圖中只有一格不同，點選任一幅中的那一格。', 'Toca la única casilla diferente en cualquiera de las dos imágenes.', 'Toque na única casa diferente em qualquer uma das imagens.', '絵が違うマスは1つだけ。どちらの絵でタップしてもOK。', 'Tippe in einem der beiden Bilder auf das einzige veränderte Feld.', 'Touche la seule case différente sur l’une des deux images.', 'Ketuk satu-satunya kotak yang berbeda di salah satu gambar.', '두 그림에서 딱 한 칸만 달라요. 어느 쪽이든 그 칸을 눌러 보세요.');
    const row = tr('Row', '行', '列', 'Fila', 'Linha', '行', 'Zeile', 'Ligne', 'Baris', '행');
    const col = tr('column', '列', '欄', 'columna', 'coluna', '列', 'Spalte', 'colonne', 'kolom', '열');
    const names = [
      tr('Flask','药瓶','藥瓶','Frasco','Frasco','小びん','Fläschchen','Fiole','Botol','물약병'),
      tr('Gift','礼物','禮物','Regalo','Presente','ギフト','Geschenk','Cadeau','Hadiah','선물'),
      tr('Tent','帐篷','帳篷','Tienda de campaña','Barraca','テント','Zelt','Tente','Tenda','텐트'),
      tr('Book','书','書','Libro','Livro','本','Buch','Livre','Buku','책'),
      tr('Gem','宝石','寶石','Gema','Joia','宝石','Edelstein','Gemme','Permata','보석'),
      tr('Lantern','灯笼','燈籠','Farol','Lanterna','ランタン','Laterne','Lanterne','Lentera','등불')
    ];
    const marks = [
      tr('Star','星形','星形','Estrella','Estrela','星','Stern','Étoile','Bintang','별'),
      tr('Diamond','菱形','菱形','Rombo','Losango','ひし形','Raute','Losange','Belah ketupat','마름모'),
      tr('Circle','圆形','圓形','Círculo','Círculo','丸','Kreis','Cercle','Lingkaran','원'),
      tr('Square','方形','方形','Cuadrado','Quadrado','四角','Quadrat','Carré','Persegi','정사각형')
    ];
    rounds(ctx, 4, (i, play, choose) => {
      const [width, height] = (pro ? [[4,3],[5,3],[5,4],[6,4]] : [[3,2],[4,2],[4,3],[5,3]])[i];
      const size = width * height, diff = rand(size);
      const position = n => {
        const y = Math.floor(n / width) + 1, x = n % width + 1;
        if (ctx.lang.startsWith('zh')) return '第' + y + row + '第' + x + col;
        return /^(ja|ko)/.test(ctx.lang) ? y + row + ' ' + x + col : row + ' ' + y + ', ' + col + ' ' + x;
      };
      const base = Array.from({length: size}, () => [rand(6), rand(6), rand(4), pro && i > 0 ? rand(4) * 90 : 0]);
      const alt = base[diff].slice();
      const feature = i === 0 ? 0 : i === 1 ? 3 : 2;
      if (feature === 0) alt[0] = (alt[0] + 1 + rand(5)) % 6;
      if (feature === 3) alt[3] = (alt[3] + (pro ? 90 : 180)) % 360;
      if (feature === 2) alt[2] = i === 2 ? [2,3,0,1][alt[2]] : [1,0,3,2][alt[2]];
      const describe = a => names[a[0]] + ' · ' + marks[a[2]] + ' · ' + a[3] + '°';
      const short = a => feature === 0 ? names[a[0]] : feature === 3 ? a[3] + '°' : marks[a[2]];
      const explanation = position(diff) + ' · ' + short(base[diff]) + ' → ' + short(alt);
      play.append(el('p','tw-prompt',prompt));
      const pictures = el('div', 'tws-pair');
      const tiles = [[], []];
      for (let side = 0; side < 2; side++) {
        const board = el('div','tws-grid');
        board.style.setProperty('--tws-cols', width);
        for (let n = 0; n < size; n++) {
          const value = side && n === diff ? alt : base[n];
          const tile = button('', () => {
            if (!ctx.active() || tile.disabled) return;
            for (const set of tiles) {
              set[n].classList.add(n === diff ? 'tws-hit' : 'tws-miss');
              set[n].disabled = true;
            }
            choose(n === diff, explanation, () => {
              for (const set of tiles) set[diff].classList.add('tws-hit');
            });
          }, 'tws-tile');
          tile.setAttribute('aria-label', (side ? 'B' : 'A') + ' · ' + position(n) + ' · ' + describe(value));
          tile.append(badge(...value));
          board.append(tile);
          tiles[side].push(tile);
        }
        pictures.append(board);
      }
      play.append(pictures);
    });
  };

  games.dots = function (ctx) {
    const { tr, rand, el, button, pro } = ctx;
    const question = tr('How many dots match their immediate neighbor to the right?', '一共有几对左右相邻的相同圆点？', '一共有幾對左右相鄰的相同圓點？', '¿Cuántos pares de puntos iguales y contiguos hay en horizontal?', 'Quantos pares de pontos iguais e vizinhos na horizontal há ao todo?', '横に隣り合う同じ丸のペアは全部でいくつ？', 'Wie viele Paare aus zwei gleichen, waagerecht benachbarten Punkten gibt es?', 'Combien de paires de points identiques et voisins sur une même ligne vois-tu ?', 'Ada berapa pasang titik sama yang bersebelahan secara mendatar?', '가로로 나란히 붙은 같은 무늬의 원은 모두 몇 쌍일까요?');
    const help = tr('Count each row separately. ●●● counts as 2. Tap the dashes to keep track.', '每行单独数，●●● 算两对。可点下方短线做标记。', '每排分開數，●●● 算兩對。可以點下方短線做記號。', 'Cuenta cada fila por separado. ●●● son 2 pares. Toca las rayas para marcar.', 'Conte cada linha separadamente. ●●● vale 2 pares. Toque nos traços para marcar.', '行ごとに数えよう。●●● なら2組。下の線をタップすると印を付けられます。', 'Zähle jede Zeile einzeln. ●●● ergibt 2 Paare. Tippe zum Markieren auf die Striche.', 'Compte ligne par ligne. ●●● vaut 2 paires. Touche les traits pour marquer tes repères.', 'Hitung per baris. ●●● berarti 2 pasang. Ketuk garis untuk menandai.', '줄마다 따로 세세요. ●●●는 두 쌍이에요. 아래 선을 눌러 표시할 수 있어요.');
    const lines = tr('Pairs per row', '每行配对数', '每排配對數', 'Pares por fila', 'Pares por linha', '各行のペア数', 'Paare pro Zeile', 'Paires par ligne', 'Pasangan tiap baris', '줄별 쌍의 수');
    const kinds = [
      tr('Solid','实心','實心','Lleno','Cheio','塗りつぶし','Gefüllt','Plein','Penuh','채운 원'),
      tr('Ring','空心','空心','Aro','Anel','輪','Ring','Anneau','Cincin','빈 원'),
      tr('Striped','条纹','條紋','Rayado','Listrado','しま模様','Gestreift','Rayé','Bergaris','줄무늬')
    ];
    rounds(ctx, pro ? 4 : 3, (i, play, choose) => {
      const [width, height, kindsCount] = (pro ? [[7,2,2],[7,3,3],[8,4,3],[8,5,3]] : [[6,1,2],[7,2,2],[8,3,2]])[i];
      const field = el('div','tws-strings');
      const counts = [], markers = [];
      const forced = rand(height), begin = rand(width - 2);
      let total = 0;
      for (let y = 0; y < height; y++) {
        const line = el('div','tws-thread');
        const beads = el('div','tws-beads');
        const guides = el('div','tws-guides');
        const pattern = [rand(kindsCount)];
        for (let x=1; x<width; x++) {
          const same = (y === forced && x > begin && x <= begin + 2) || rand(100) < 42;
          pattern.push(same ? pattern[x-1] : (pattern[x-1] + 1 + rand(kindsCount-1)) % kindsCount);
        }
        let count = 0;
        pattern.forEach((v,x) => {
          const dot = el('i', 'tws-dot tws-dot-' + v);
          dot.setAttribute('role','img');
          dot.setAttribute('aria-label',kinds[v]);
          beads.append(dot);
          if (!x) return;
          const matches = pattern[x-1] === v;
          if (matches) count++;
          const guide = button('', () => {
            if (!ctx.active() || guide.disabled) return;
            guide.setAttribute('aria-pressed',String(guide.getAttribute('aria-pressed') !== 'true'));
          }, 'tws-guide');
          guide.setAttribute('aria-pressed','false');
          guide.setAttribute('aria-label', String.fromCharCode(65+y) + ' ' + x + '–' + (x+1) + ' · ' + kinds[pattern[x-1]] + ' / ' + kinds[v]);
          markers.push({ guide, matches });
          guides.append(guide);
        });
        counts.push(count);
        total += count;
        line.append(beads, guides);
        field.append(line);
      }
      field.style.setProperty('--tws-n',width);
      play.append(el('p', 'tw-prompt', question), el('p', 'tw-note', help), field);
      const answers = el('div','tw-options tws-answers');
      const start = Math.max(0, Math.min((width-1)*height-3,total-rand(4)));
      const values = [start,start+1,start+2,start+3];
      for (let j = 3; j>0; j--) {
        const k = rand(j+1);
        [values[j], values[k]] = [values[k], values[j]];
      }
      const explanation = lines + ' · ' + counts.join(' + ') + (height > 1 ? ' = ' + total : '');
      for (const value of values) {
        const b = button(String(value), () => {
          if (!ctx.active() || b.disabled) return;
          b.disabled = true;
          b.classList.add(total === value ? 'tws-hit' : 'tws-miss');
          choose(total === value, explanation, () => {
            answers.children[values.indexOf(total)].classList.add('tws-hit');
            markers.forEach(({guide,matches}) => {
              guide.setAttribute('aria-pressed',String(matches));
              if (matches) guide.classList.add('tws-match');
            });
          });
        },'tw-button');
        answers.append(b);
      }
      play.append(answers);
    });
  };
})();

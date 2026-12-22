import './styles.css';
import legacy from './questions';
import { vocabulary, legacyReadings, type ExamSource } from './exam-data';

type Q = { id:number; cat:string; q:string; a:string; wrong:string[]; exp:string; level:string; term:string; reading:string; sources:ExamSource[]; kind:'legacy'|'reading'|'meaning' };
const keyOf = (cat:string,term:string) => cat+'|'+term;
const byTerm = new Map(vocabulary.map(v=>[keyOf(v.cat,v.term),v]));
const readings:Record<string,string> = {...legacyReadings};
for(const v of vocabulary) if(v.cat==='四字熟語') readings[v.term]=v.reading;
const base:Q[] = legacy.map(q=>{
  const term=q.cat==='漢字'&&q.q.endsWith('の読み')?q.q.slice(1,q.q.indexOf('】')):q.a;
  const v=byTerm.get(keyOf(q.cat,term));
  const fixed=q.id===49?{...q,wrong:['異口同音','一意専心','換骨奪胎']}:q.id===45?{...q,q:'事実に即して真理を追究すること'}:q;
  return {...fixed,term,reading:v?.reading||readings[term]||'',sources:v?.sources||[],kind:'legacy'};
});
// Reading questions test only the marked kanji, not the visible okurigana.
const kanaOnly=(s:string)=>/^[ぁ-ゖ]+$/.test(s);
const readingTarget=(term:string,reading:string)=>{
  if(term==='殊の外')return {prompt:'【殊】の外',answer:'こと'};
  const m=term.match(/^([一-龯々]+)([ぁ-ゖ]+)$/);
  if(m&&reading.endsWith(m[2])&&reading.length>m[2].length){
    return {prompt:'【'+m[1]+'】'+m[2],answer:reading.slice(0,-m[2].length)};
  }
  return {prompt:'【'+term+'】',answer:reading};
};
const existing=new Set(base.map(q=>keyOf(q.cat,q.term)));
const extra:Q[]=vocabulary.flatMap((v,i)=>{
  if(existing.has(keyOf(v.cat,v.term)))return [];
  const read=v.cat==='漢字';
  const target=readingTarget(v.term,v.reading);
  const q:Q={id:1000+i,cat:v.cat,q:read?target.prompt+' の読み':v.meaning,a:read?target.answer:v.term,wrong:[],exp:v.meaning+'。',level:read&&v.reading.length<=4?'標準':'発展',term:v.term,reading:v.reading,sources:v.sources,kind:read?'reading':'meaning'};
  return [q];
});
const bank=[...base,...extra];
const sourced=bank.filter(q=>q.sources.length).length;
const schools=['入試記録優先','出題記録のみ','全語彙','明治','青山学院','立教','中央','法政'];
let scope='入試記録優先';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const ruby=(term:string,reading:string)=>reading?'<ruby>'+esc(term)+'<rp>（</rp><rt>'+esc(reading)+'</rt><rp>）</rp></ruby>':esc(term);
const word=(term:string,cat:string)=>cat==='四字熟語'?ruby(term,readings[term]||''):esc(term);
const provenance=(q:Q)=>q.sources.length?'<div class="exam-meta"><b>過去問解説掲載 '+q.sources.length+'件</b><div>'+q.sources.map(s=>'<a href="'+esc(s[3])+'" target="_blank" rel="noopener noreferrer">'+esc(s[0]+' '+s[1]+' '+s[2])+'</a>').join(' ・ ')+'</div></div>':'<div class="exam-meta"><b>入試対策補充語彙</b><div>個別の出題年度は未確認</div></div>';
type RecordItem = {
  tries: number;
  correct: number;
  streak: number;
  missed: boolean;
};
const root = document.querySelector<HTMLDivElement>('#app')!;
let records: Record<string, RecordItem> = {};
try {
  records = JSON.parse(localStorage.getItem('march-kokugo-v1') || '{}');
} catch {}
let category = 'すべて',
  level = 'すべて',
  count = 10,
  mode = '演習',
  list: Q[] = [],
  pos = 0,
  score = 0,
  answered = false;
let options: string[] = [],
  selected = '',
  missed: Q[] = [];
const cats = ['すべて', '漢字', '四字熟語', '慣用句'];
const levels = ['すべて', '標準', '発展'];
const shuffle = <T>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const save = () => {
  try {
    localStorage.setItem('march-kokugo-v1', JSON.stringify(records));
  } catch {}
};
const bind = (id: string, fn: () => void) =>
  document.getElementById(id)?.addEventListener('click', fn);
const header = () =>
  '<header><div class="brand"><span class="mark">国</span><div><b>MARCH 国語</b><small>入試語彙トレーニング</small></div></div><button class="quiet" id="home">ホーム</button></header>';
const shell = (body: string) => {
  root.innerHTML = header() + '<main>' + body + '</main>';
  bind('home', home);
};
const stats = () => {
  const all = Object.values(records);
  const attempts = all.reduce((s, r) => s + r.tries, 0);
  const good = all.reduce((s, r) => s + r.correct, 0);
  return {
    attempts,
    rate: attempts ? Math.round((good / attempts) * 100) : 0,
    review: all.filter(r => r.missed).length,
    known: all.filter(r => r.streak >= 2).length,
  };
};
function home() {
  const s = stats();
  shell(
    '<section class="hero"><span class="eyebrow">大学入試・現代文</span><h1>語彙で、差をつける。</h1><p>漢字・四字熟語・慣用句を毎日少しずつ。<br>過去問解説の出題語彙を優先。評論語彙・故事成語まで。</p><div class="tag">大学入試対策 ' +
      bank.length +
      ' 問 / 出題記録あり '+sourced+' 問</div></section><div class="stats">' +
      [
        ['解答数', s.attempts],
        ['正答率', s.rate + '%'],
        ['要復習', s.review],
        ['2連続正解', s.known],
      ]
        .map(
          ([a, b]) =>
            '<div><small>' + a + '</small><strong>' + b + '</strong></div>'
        )
        .join('') +
      '</div><section class="panel"><h2>演習を始める</h2><label>出題範囲</label><div class="chips">'+schools.map(x=>'<button class="'+(scope===x?'active':'')+'" data-scope="'+x+'">'+x+'</button>').join('')+'</div><p class="muted">初期設定は出題記録優先。不足分は補充語彙。大学別は公開解説掲載語のみ。</p><label>出題ジャンル</label><div class="chips" id="categories">' +
      cats
        .map(
          x =>
            '<button class="' +
            (x === category ? 'active' : '') +
            '" data-cat="' +
            x +
            '">' +
            x +
            '</button>'
        )
        .join('') +
      '</div><label>難易度</label><div class="chips">' +
      levels
        .map(
          x =>
            '<button class="' +
            (x === level ? 'active' : '') +
            '" data-level="' +
            x +
            '">' +
            x +
            '</button>'
        )
        .join('') +
      '</div><label>問題数</label><div class="chips">' +
      [5, 10, 20, 50, 1000]
        .map(
          x =>
            '<button class="' +
            (x === count ? 'active' : '') +
            '" data-count="' +
            x +
            '">' +
            (x === 1000 ? '全問' : x + '問') +
            '</button>'
        )
        .join('') +
      '</div><button class="primary" id="start">演習スタート →</button><button class="secondary" id="review">間違えた問題を復習 (' +
      s.review +
      ')</button></section><section class="panel"><h2>ジャンル別進捗</h2>' +
      cats
        .slice(1)
        .map(c => {
          const qs = bank.filter(q => q.cat === c);
          const n = qs.filter(q => records[q.id]?.streak >= 2).length;
          return (
            '<div class="progresslabel"><span>' +
            c +
            '</span><span>' +
            n +
            ' / ' +
            qs.length +
            '</span></div><div class="track"><i style="width:' +
            (100 * n) / qs.length +
            '%"></i></div>'
          );
        })
        .join('') +
      '<button class="quiet" id="browse">全問題・解説一覧 →</button></section><footer>非公式教材・独自問題。出題記録は公開解説に基づき、設問と選択肢の語を含みます。確認件数は全入試の実測頻度ではありません。学習履歴はこのブラウザに保存されます。</footer>'
  );
  root.querySelectorAll<HTMLButtonElement>('[data-scope]').forEach(b=>b.onclick=()=>{scope=b.dataset.scope!;home();});
  root.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach(
    b =>
      (b.onclick = () => {
        category = b.dataset.cat!;
        home();
      })
  );
  root.querySelectorAll<HTMLButtonElement>('[data-level]').forEach(
    b =>
      (b.onclick = () => {
        level = b.dataset.level!;
        home();
      })
  );
  root.querySelectorAll<HTMLButtonElement>('[data-count]').forEach(
    b =>
      (b.onclick = () => {
        count = Number(b.dataset.count);
        home();
      })
  );
  bind('start', () => start(false));
  bind('review', () => start(true));
  bind('browse', browse);
}
function start(review: boolean) {
  const pool = bank.filter(q =>
    review
      ? records[q.id]?.missed
      : (category === 'すべて' || q.cat === category) &&
        (level === 'すべて' || q.level === level) && (scope==='出題記録のみ'?q.sources.length>0:schools.slice(3).includes(scope)?q.sources.some(s=>s[0]===scope):true)
  );
  if (!pool.length) {
    shell(
      '<section class="panel"><h2>対象の問題はありません</h2><p>演習で間違えた問題がここに追加されます。条件を変えて再挑戦しましょう。</p><button class="primary" id="back">ホームに戻る</button></section>'
    );
    bind('back', home);
    return;
  }
  mode = review ? '復習' : '演習';
  const ordered=shuffle(pool);
  if(!review&&scope==='入試記録優先')ordered.sort((a,b)=>Number(b.sources.length>0)-Number(a.sources.length>0));
  list=ordered.slice(0,review?pool.length:count);
  pos = 0;
  score = 0;
  missed = [];
  prepare();
}
function prepare() {
  answered = false;
  selected = '';
  const q = list[pos];
  if(q.kind==='legacy') options=shuffle([q.a,...q.wrong]);
  else if(q.kind==='reading'){
    const all=vocabulary.filter(v=>v.cat==='漢字').map(v=>readingTarget(v.term,v.reading).answer).filter(r=>kanaOnly(r)&&r!==q.a);
    const near=all.filter(r=>Math.abs(r.length-q.a.length)<=1);
    const fallback=all;
    options=shuffle([q.a,...[...new Set([...shuffle(near),...shuffle(fallback)])].slice(0,3)]);
  }else{
    const candidates=bank.filter(v=>v.cat===q.cat&&v.term!==q.term&&v.exp!==q.exp).map(v=>v.term);
    options=shuffle([q.a,...[...new Set(shuffle(candidates))].slice(0,3)]);
  }
  quiz();
}
function quiz() {
  const q = list[pos];
  shell(
    '<div class="progresslabel"><span>' +
      mode +
      ' ・ ' +
      q.cat +
      ' / ' +
      q.level +
      '</span><b>' +
      (pos + 1) +
      ' / ' +
      list.length +
      '</b></div><div class="track"><i style="width:' +
      ((pos + Number(answered)) / list.length) * 100 +
      '%"></i></div><section class="panel question"><span class="eyebrow">QUESTION ' +
      String(pos + 1).padStart(2, '0') +
      '</span><p class="instruction">' +
      (q.cat === '漢字'
        ? (q.kind==='reading'||(q.kind==='legacy'&&kanaOnly(q.a))?'【　】内の漢字の読みを、ひらがなで選んでください。':'正しい漢字を選んでください。')
        : '文脈・意味に合う語句を選んでください。') +
      '</p><h2>' +
      q.q +
      '</h2><div class="answers">' +
      options
        .map(
          (o, i) =>
            '<button data-answer="' +
            i +
            '" ' +
            (answered ? 'disabled' : '') +
            ' class="answer ' +
            (answered
              ? o === q.a
                ? 'correct'
                : o === selected
                  ? 'incorrect'
                  : ''
              : '') +
            '"><span>' +
            String.fromCharCode(65 + i) +
            '</span>' +
            word(o,q.cat) +
            '</button>'
        )
        .join('') +
      '</div>' +
      (answered
        ? '<div class="feedback ' +
          (selected === q.a ? 'good' : 'bad') +
          '"><b>' +
          (selected === q.a ? '正解！' : '不正解') +
          '</b><p>正答：' +
          word(q.a,q.cat) +
          (q.kind==='reading'?'（'+ruby(q.term,q.reading)+'）':'') +
          '</p><p>' +
          esc(q.exp) +
          '</p>'+provenance(q)+'</div><button id="next" class="primary">' +
          (pos + 1 === list.length ? '結果を見る' : '次の問題 →') +
          '</button>'
        : '') +
      '</section><p class="muted">現在の正解数 ' +
      score +
      ' / ' +
      (pos + Number(answered)) +
      '</p>'
  );
  root
    .querySelectorAll<HTMLButtonElement>('[data-answer]')
    .forEach(
      b => (b.onclick = () => answer(options[Number(b.dataset.answer)]))
    );
  bind('next', () => {
    if (++pos === list.length) result();
    else prepare();
  });
}
function answer(value: string) {
  if (answered) return;
  answered = true;
  selected = value;
  const q = list[pos],
    ok = value === q.a;
  const r = records[q.id] || { tries: 0, correct: 0, streak: 0, missed: false };
  r.tries++;
  if (ok) {
    score++;
    r.correct++;
    r.streak++;
    r.missed = false;
  } else {
    r.streak = 0;
    r.missed = true;
    missed.push(q);
  }
  records[q.id] = r;
  save();
  quiz();
}
function result() {
  shell(
    '<section class="panel result"><span class="eyebrow">SESSION COMPLETE</span><h1>演習終了！</h1><div class="big">' +
      Math.round((100 * score) / list.length) +
      '<small>%</small></div><p>' +
      score +
      ' / ' +
      list.length +
      ' 問正解</p><button id="retry" class="primary">間違えた問題を解き直す</button><button id="back" class="secondary">ホームに戻る</button></section>' +
      (missed.length
        ? '<section class="panel"><h2>今回の要復習</h2>' +
          missed
            .map(
              q =>
                '<article><b>' +
                q.q +
                '</b><p>' +
                ruby(q.term,q.reading) +
                ' — ' +
                esc(q.exp) +
                '</p>'+provenance(q)+'</article>'
            )
            .join('') +
          '</section>'
        : '')
  );
  bind('retry', () => {
    if (!missed.length) {
      home();
      return;
    }
    list = shuffle(missed);
    mode = '復習';
    pos = 0;
    score = 0;
    missed = [];
    prepare();
  });
  bind('back', home);
}
function browse() {
  shell(
    '<section class="panel"><h2>全問題・解説一覧</h2><input id="search" placeholder="語句・読み・意味・大学名で検索" aria-label="検索"><div id="items"></div></section>'
  );
  const show = (s: string) => {
    document.getElementById('items')!.innerHTML =
      bank
        .filter(q => [q.q,q.term,q.reading,q.a,q.exp,q.cat,...q.sources.map(x=>x.slice(0,3).join(' '))].join(' ').includes(s)).sort((a,b)=>b.sources.length-a.sources.length)
        .map(
          q =>
            '<article><small>' +
            q.cat +
            ' / ' +
            q.level +
            '</small><h3>' +
            ruby(q.term,q.reading) +
            '</h3><p>' +
            esc(q.q) +
            '</p><p>' +
            esc(q.exp) +
            '</p>'+provenance(q)+'</article>'
        )
        .join('') || '<p>該当する問題がありません。</p>';
  };
  document
    .getElementById('search')!
    .addEventListener('input', e => show((e.target as HTMLInputElement).value));
  show('');
}
home();

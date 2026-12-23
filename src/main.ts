import './styles.css';
import legacy from './questions';
import { vocabulary, legacyReadings, textbookPages, type ExamSource } from './exam-data';
import { readingDistractors, meaningGroups, meaningDistractors } from './distractors';

type Q = { id:number; cat:string; q:string; a:string; wrong:string[]; exp:string; level:string; term:string; reading:string; sources:ExamSource[]; kind:'legacy'|'reading'|'meaning' };
const keyOf = (cat:string,term:string) => cat+'|'+term;
const byTerm = new Map(vocabulary.map(v=>[keyOf(v.cat,v.term),v]));
const readings:Record<string,string> = {...legacyReadings};
for(const v of vocabulary) if(v.cat==='四字熟語') readings[v.term]=v.reading;
const base:Q[] = legacy.map(q=>{
  const term=q.cat==='漢字'&&q.q.endsWith('の読み')?q.q.slice(1,q.q.indexOf('】')):q.a;
  const v=byTerm.get(keyOf(q.cat,term));
  const fixed=q.id===49?{...q,wrong:['異口同音','一意専心','換骨奪胎']}:q.id===45?{...q,q:'事実に即して真理を追究すること'}:q.id===1?{...q,wrong:['付く','就く','尽く']}:q.id===34?{...q,wrong:['縦横無尽','理路整然','自由奔放']}:q.id===39?{...q,wrong:['温故知新','不易流行','日進月歩']}:q.id===88?{...q,q:'それまでの態度や評価を急に正反対に変える'}:q;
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
  const gloss=v.term==='危機一髪'?'ほんのわずかな差で重大な危険に陥りそうな瀬戸際':v.term==='意気揚々'?'成功などを誇らしげに感じ、得意になっている様子':v.meaning;
  const prompt=v.term==='建立'?'寺院を【建立】する':target.prompt+' の読み';
  const q:Q={id:1000+i,cat:v.cat,q:read?prompt:gloss,a:read?target.answer:v.term,wrong:[],exp:gloss+'。',level:read&&v.reading.length<=4?'標準':'発展',term:v.term,reading:v.reading,sources:v.sources,kind:read?'reading':'meaning'};
  return [q];
});
const bank=[...base,...extra];
const sourced=bank.filter(q=>q.sources.length).length;
const schools=['入試記録優先','出題記録のみ','全語彙','明治','青山学院','立教','中央','法政','追加教材'];
const fromTextbook=(q:Q)=>(q.cat==='四字熟語'||q.cat==='慣用句')&&!!textbookPages[q.term]?.length;
let scope='入試記録優先';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const ruby=(term:string,reading:string)=>reading?'<ruby>'+esc(term)+'<rp>（</rp><rt>'+esc(reading)+'</rt><rp>）</rp></ruby>':esc(term);
const word=(term:string,cat:string)=>cat==='四字熟語'?ruby(term,readings[term]||''):esc(term);
const examProvenance=(q:Q)=>q.sources.length?'<div class="exam-meta"><b>過去問解説掲載 '+q.sources.length+'件（語句の記録・選択肢は独自作成）</b><div>'+q.sources.map(s=>'<a href="'+esc(s[3])+'" target="_blank" rel="noopener noreferrer">'+esc(s[0]+' '+s[1]+' '+s[2])+'</a>').join(' ・ ')+'</div></div>':'<div class="exam-meta"><b>入試対策補充語彙</b><div>個別の出題年度は未確認</div></div>';
const provenance=(q:Q)=>examProvenance(q)+(fromTextbook(q)?'<div class="exam-meta"><b>追加教材・第3章 '+(q.cat==='四字熟語'?'四字熟語':'慣用表現')+'</b><div>掲載ページ：'+textbookPages[q.term].join('・')+'</div></div>':'');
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
      '</div><section class="panel"><h2>演習を始める</h2><label>出題範囲</label><div class="chips">'+schools.map(x=>'<button class="'+(scope===x?'active':'')+'" data-scope="'+x+'">'+x+'</button>').join('')+'</div><p class="muted">初期設定は過去問記録、次に追加教材を優先。追加教材では第3章の掲載語を演習できます。大学別は公開解説掲載語のみ。</p><label>出題ジャンル</label><div class="chips" id="categories">' +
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
        (level === 'すべて' || q.level === level) && (scope==='出題記録のみ'?q.sources.length>0:scope==='追加教材'?fromTextbook(q):schools.slice(3).includes(scope)?q.sources.some(s=>s[0]===scope):true)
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
  if(!review&&scope==='入試記録優先')ordered.sort((a,b)=>(Number(b.sources.length>0)*2+Number(fromTextbook(b)))-(Number(a.sources.length>0)*2+Number(fromTextbook(a))));
  list=ordered.slice(0,review?pool.length:count);
  pos = 0;
  score = 0;
  missed = [];
  prepare();
}
// Keep answer choices original and plausible; a source record describes the
// vocabulary's appearance, not the historical exam's exact distractors.
const unique=(xs:string[])=>[...new Set(xs)];
const prohibitedReadings:Record<string,string[]>={
 '垂涎':['すいえん'],'憧憬':['しょうけい','どうけい'],'覆す':['ひるがえ','かえ'],
 '風聞':['ふうもん'],'遡及':['さっきゅう'],'墨守':['もくしゅ'],'建立':['けんりつ'],
 '災厄':['さいあく'],'凡例':['ぼんれい'],'訃音':['ふおん'],'歯牙':['しげ']
};
const readingOverride:Record<string,string[]>={
 '垂涎':['すいせん','すいけん','すいねん'],
 '憧憬':['どうきょう','しょうきょう','どうぎょう'],
 '覆す':['くつかえ','くつがや','くつがえら'],
 '風聞':['ふぶん','ふうぼん','ふうびん'],
 '建立':['こんりつ','けんりゅう','けんりょう'],
 '災厄':['さいえき','さいがく','さいかく'],
 '凡例':['はんり','はんりょう','はんらい'],
 '訃音':['ほいん','ふね','ふおう'],
 '歯牙':['しき','しか','しけ'],
 '概ね':['おおよ','おおか','おも'],
 '培う':['やしな','はぐく','つくろ'],
 '斡旋':['かんせん','あっぜん','あっさい']
};
const soundPairs=[
 'かが','きぎ','くぐ','けげ','こご','さざ','しじ','すず','せぜ','そぞ','ただ','ちぢ','つづ','てで','とど','はばぱ','ひびぴ','ふぶぷ','へべぺ','ほぼぽ','あお','いう','うお','えい','おう','やゃ','ゆゅ','よょ','つっ','んつ','んく','きし','くつ','えお','らり','りる','せし','けき','けこ','てち','とつ','めね','れね','まな','みび','ろる'
];
const editDistance=(a:string,b:string)=>{
 const dp=Array.from({length:a.length+1},(_,i)=>i);
 for(let j=1;j<=b.length;j++){let prev=dp[0];dp[0]=j;for(let i=1;i<=a.length;i++){const old=dp[i];dp[i]=Math.min(dp[i]+1,dp[i-1]+1,prev+Number(a[i-1]!==b[j-1]));prev=old;}}
 return dp[a.length];
};
const variants=(a:string)=>{
 const r:string[]=[];
 for(let i=0;i<a.length;i++){
   for(const g of soundPairs)if(g.includes(a[i]))for(const c of g)if(c!==a[i])r.push(a.slice(0,i)+c+a.slice(i+1));
   if(a[i]==='う'&&i>0)r.push(a.slice(0,i)+a.slice(i+1));
 }
 return unique(r).filter(x=>kanaOnly(x)&&!(/^[ゃゅょっん]|[ゃゅょっ]{2}|っ$/.test(x)));
};
function readingChoices(q:Q){
 const banned=new Set([q.a,...(prohibitedReadings[q.term]||[])]);
 const valid=(x:string)=>kanaOnly(x)&&!banned.has(x)&&Math.abs(x.length-q.a.length)<=2;
 const manual=readingOverride[q.term]||(readingDistractors[q.term]?.a===q.a?readingDistractors[q.term].wrong:[]);
 // Rank real pronunciations by edit distance; artificial candidates differ by one sound.
 const all=unique(vocabulary.filter(v=>v.cat==='漢字').map(v=>readingTarget(v.term,v.reading).answer)).filter(valid);
 const close=all.filter(x=>editDistance(q.a,x)===1);
 const near=variants(q.a).filter(valid);
 const rest=all.sort((a,b)=>editDistance(q.a,a)-editDistance(q.a,b));
 const pool=unique([...manual.filter(valid),...shuffle(close),...shuffle(near),...rest]);
 return shuffle([q.a,...pool.slice(0,3)]);
}
const synonymSets=[
 ['糠に釘','のれんに腕押し','豆腐にかすがい'],
 ['河童の川流れ','弘法にも筆の誤り','猿も木から落ちる'],
 ['青天の霹靂','寝耳に水'],
 ['泣き面に蜂','弱り目にたたり目'],
 ['出藍の誉れ','青は藍より出でて藍より青し'],
 ['水魚の交わり','刎頸の交わり','肝胆相照らす'],
 ['人の振り見て我が振り直せ','他山の石'],
 ['固唾をのむ','息をのむ'],
 ['馬脚を現す','尻尾を出す'],
 ['焦眉の急','累卵の危うき'],
 ['手をこまねく','高みの見物'],
 ['瓜の蔓に茄子はならぬ','蛙の子は蛙'],
 ['舌を巻く','舌を巻いた'],
 ['口先三寸','舌先三寸'],
 ['濡れ手で粟','棚から牡丹餅'],
 ['流れに棹さす','拍車をかける'],
 ['一心不乱','一意専心','無我夢中'],
 ['徹頭徹尾','首尾一貫'],
 ['暗中模索','五里霧中'],
 ['厚顔無恥','傍若無人'],
 ['同工異曲','大同小異'],
 ['針小棒大','大言壮語'],
 ['一進一退','紆余曲折'],
 ['七転八倒','周章狼狽'],
 ['沈思黙考','深謀遠慮'],
 ['当意即妙','臨機応変'],
 ['広大無辺','広大無限'],
 ['博覧強記','飛耳長目'],
 ['会者定離','諸行無常'],
 ['馬が合う','気の置けない','気が置けない'],
 ['気の置けない','気が置けない'],['猫に小判','豚に真珠','馬の耳に念仏'],
 ['河童の川流れ','弘法にも筆の誤り'],['肝に銘じる','胸に刻む'],
 ['骨を折る','身を粉にする'],['藪から棒','青天の霹靂','瓢箪から駒'],
 ['渡りに船','棚から牡丹餅','けがの功名'],['悠々自適','晴耕雨読'],
 ['天衣無縫','天真爛漫'],['剛毅木訥','質実剛健'],['諸行無常','有為転変'],
 ['十人十色','千差万別'],['空前絶後','前代未聞'],['拱手傍観','冷眼傍観'],
 ['孤立無援','四面楚歌'],['紺屋の白袴','医者の不養生'],
 ['阿諛追従','巧言令色'],['付和雷同','唯々諾々'],['一意専心','無我夢中'],
 ['意気揚々','意気軒昂','喜色満面'],['八面六臂','獅子奮迅'],
 ['一刀両断','快刀乱麻'],['自給自足','独立独歩'],['青菜に塩','肩を落とす','色を失う'],
 ['溜飲を下げる','肩の荷が下りる','胸をなで下ろす'],
 ['尾ひれを付ける','話を盛る'],['手をこまねく','拱手傍観'],
 ['自暴自棄','意気消沈'],['一蓮托生','水魚之交'],['腹を据える','腹をくくる']
];
const extraMeaningGroups=[
 ['眉をひそめる','眉に唾をつける','目を細める','目を凝らす','顔から火が出る'],
 ['魚心あれば水心','情けは人のためならず','敵に塩を送る','漁夫の利','三顧の礼'],
 ['袖振り合うも多生の縁','渡りに船','魚心あれば水心','果報は寝て待て','肝胆相照らす'],
 ['爪に火を灯す','大枚をはたく','濡れ手で粟','足が出る','身を粉にする'],
 ['木に縁りて魚を求む','木に竹を接ぐ','焼け石に水','二階から目薬','仏作って魂入れず'],
 ['船頭多くして船山に上る','三人寄れば文殊の知恵','五十歩百歩','虻蜂取らず','横車を押す'],
 ['とりつく島もない','木で鼻をくくる','抜き差しならない','歯牙にもかけない','身も蓋もない'],
 ['三人寄れば文殊の知恵','門前の小僧習わぬ経を読む','船頭多くして船山に上る','百聞は一見にしかず','蛇の道は蛇'],
 ['的を射る','一線を画す','一石を投じる','俎上に載せる','重箱の隅をつつく'],
 ['鶏口となるも牛後となるなかれ','虎の威を借る狐','鵜のまねをする烏','窮鼠猫をかむ','蛇の道は蛇'],
 ['喉元過ぎれば熱さを忘れる','身から出た錆','良薬は口に苦し','情けは人のためならず','覆水盆に返らず'],
 ['二階から目薬','木に縁りて魚を求む','豆腐にかすがい','焼け石に水','月夜に提灯'],
 ['果報は寝て待て','石の上にも三年','急がば回れ','棚から牡丹餅','雨降って地固まる'],
 ['焦眉の急','累卵の危うき','抜き差しならない','背水の陣','二の足を踏む'],
 ['梨のつぶて','のれんに腕押し','糠に釘','馬の耳に念仏','豆腐にかすがい'],
 ['間髪を容れず','寸暇を惜しむ','機先を制する','二の足を踏む','口火を切る'],
 ['水魚の交わり','肝胆相照らす','刎頸の交わり','袂を分かつ','馬が合う'],
 ['同じ穴のむじな','蛇の道は蛇','五十歩百歩','鵜のまねをする烏','虎の威を借る狐'],
 ['猫の額','目と鼻の先','雲泥の差','立錐の余地もない','月夜に提灯'],
 ['張り子の虎','虎の威を借る狐','窮鼠猫をかむ','猫に小判','鵜のまねをする烏'],
 ['門前の小僧習わぬ経を読む','釈迦に説法','他山の石','蛙の子は蛙','鵜のまねをする烏'],
 ['鰯の頭も信心から','猫に小判','他山の石','情けは人のためならず','藪から棒'],
 ['顔から火が出る','顔に泥を塗る','色をなす','顔を立てる','鼻が高い'],
 ['腹に一物','腹を探る','腹を割る','腹に据えかねる','腹を抱える'],
 ['手塩にかける','手を焼く','手を回す','手を打つ','手をこまねく'],
 ['口角泡を飛ばす','口が減らない','舌先三寸','舌を巻く','口火を切る'],
 ['清濁併せ呑む','水に流す','肝胆相照らす','横車を押す','身も蓋もない'],
 ['生き馬の目を抜く','馬脚を現す','馬が合う','馬の耳に念仏','機先を制する'],
 ['石の上にも三年','果報は寝て待て','急がば回れ','雨降って地固まる','棚から牡丹餅'],
 ['濡れ手で粟','海老で鯛を釣る','漁夫の利','けがの功名','虻蜂取らず'],
 ['君子危うきに近寄らず','虎穴に入らずんば虎子を得ず','火中の栗を拾う','背水の陣','急がば回れ'],
 ['一寸の虫にも五分の魂','窮鼠猫をかむ','溺れる者は藁をもつかむ','猫に小判','虎の威を借る狐'],
 ['良薬は口に苦し','情けは人のためならず','釈迦に説法','馬の耳に念仏','糠に釘'],
 ['江戸の敵を長崎で討つ','敵に塩を送る','火中の栗を拾う','寝返りを打つ','一矢を報いる'],
 ['舌先三寸','舌が肥える','舌足らず','舌を巻く','二枚舌を使う'],
 ['胸が騒ぐ','胸に迫る','胸を張る','胸をなで下ろす','胸を借りる'],
 ['一線を画す','一石を投じる','一目置く','一枚かむ','軌を一にする'],
 ['重箱の隅をつつく','横車を押す','詭弁を弄する','お茶を濁す','木に竹を接ぐ'],
 ['流れに棹さす','水を差す','水に流す','拍車をかける','堰を切る'],
 ['枚挙に暇がない','立錐の余地もない','抜き差しならない','とりつく島もない','箸にも棒にも掛からぬ'],
 ['ほぞをかむ','溜飲を下げる','愁眉を開く','固唾をのむ','息をのむ'],
 ['雨降って地固まる','泣き面に蜂','覆水盆に返らず','果報は寝て待て','喉元過ぎれば熱さを忘れる'],
 ['襟を正す','肝に銘じる','胸を張る','腹をくくる','まなじりを決する'],
 ['立て板に水','舌足らず','口角泡を飛ばす','口が減らない','口先三寸'],
 ['一挙手一投足','一枚かむ','一線を画す','一石を投じる','一目置く'],
 ['鵜の目鷹の目','目を凝らす','目をかける','目を細める','目の敵にする'],
 ['狐につままれる','狐につままれる','虎の威を借る狐','張り子の虎','猫の額','青菜に塩'],
 ['寸暇を惜しむ','間髪を容れず','首を長くする','指を折る','果報は寝て待て'],
 ['青は藍より出でて藍より青し','蛍雪の功','三顧の礼','他山の石','釈迦に説法'],
 ['息をのむ','固唾をのむ','舌を巻く','口を割る','息をのむ'],
 ['馬脚を現す','頭角を現す','鼻を明かす','尻尾を出す','馬の耳に念仏'],
 ['抜き差しならない','身も蓋もない','枚挙に暇がない','とりつく島もない','役不足'],
 ['目に余る','目を疑う','目を凝らす','目を細める','目をかける','目を見張る'],
 ['袂を分かつ','肝胆相照らす','腹を割る','軌を一にする','敵に塩を送る'],
 ['軌を一にする','一線を画す','一目置く','袂を分かつ','一枚かむ'],
 ['俎上に載せる','一石を投じる','重箱の隅をつつく','棚から牡丹餅','口火を切る'],
 ['仏作って魂入れず','木に竹を接ぐ','木に縁りて魚を求む','机上の空論','砂上の楼閣'],
 ['溺れる者は藁をもつかむ','窮鼠猫をかむ','君子危うきに近寄らず','虎穴に入らずんば虎子を得ず','渡りに船'],
 ['瓜の蔓に茄子はならぬ','鳶が鷹を生む','鵜のまねをする烏','猫に小判','蛇の道は蛇','蛙の子は蛙'],
 ['鵜のまねをする烏','虎の威を借る狐','張り子の虎','窮鼠猫をかむ','生き馬の目を抜く'],
 ['噂をすれば影がさす','青天の霹靂','藪から棒','瓢箪から駒','馬の耳に念仏'],
 ['雲泥の差','五十歩百歩','猫の額','目と鼻の先','立錐の余地もない'],
 ['泣き面に蜂','けがの功名','雨降って地固まる','青天の霹靂','渡りに船'],
 ['弱り目にたたり目','けがの功名','雨降って地固まる','青天の霹靂','渡りに船'],
 ['清水の舞台から飛び降りる','火中の栗を拾う','背水の陣','石橋を叩いて渡る','二の足を踏む'],
 ['口が減らない','口が堅い','口角泡を飛ばす','口が滑る','口をつぐむ'],
 ['人口に膾炙する','物議を呼ぶ','檄を飛ばす','口火を切る','口角泡を飛ばす'],
 ['寝耳に水','焼け石に水','立て板に水','青菜に塩','水を差す'],
 ['後足で砂をかける','足を洗う','足が出る','足を運ぶ','足を引っ張る'],
 ['出る杭は打たれる','虎の威を借る狐','窮鼠猫をかむ','身から出た錆','鵜のまねをする烏'],
 ['うつつを抜かす','手をこまねく','目を凝らす','脇目も振らない','後塵を拝する'],
 ['役不足','身に余る','歯が立たない','頭角を現す','腕が鳴る'],
 ['一枚かむ','一目置く','一線を画す','一石を投じる','一肌脱ぐ'],
 ['人の振り見て我が振り直せ','他山の石','喉元過ぎれば熱さを忘れる','馬の耳に念仏','釈迦に説法'],
 ['身から出た錆','身を粉にする','身に余る','身も蓋もない','けがの功名'],
 ['高みの見物','手をこまねく','指をくわえる','頭を抱える','目を凝らす'],
 ['机上の空論','砂上の楼閣','木に竹を接ぐ','石に漱ぎ流れに枕す','詭弁を弄する'],
 ['愁眉を開く','眉をひそめる','眉に唾をつける','目を細める','地団駄を踏む'],
 ['まなじりを決する','目を細める','目を凝らす','目を疑う','目をかける'],
 ['当意即妙','臨機応変','単刀直入','電光石火','理路整然'],
 ['同工異曲','大同小異','千差万別','異口同音','同床異夢'],
 ['暗中模索','五里霧中','試行錯誤','右往左往','沈思黙考'],
 ['自縄自縛','自業自得','自暴自棄','自家撞着','因果応報'],
 ['博覧強記','飛耳長目','温故知新','博学多才','一知半解'],
 ['百家争鳴','甲論乙駁','異口同音','群雄割拠','満場一致'],
 ['大義名分','金科玉条','公明正大','理非曲直','我田引水'],
 ['一心不乱','一意専心','無我夢中','堅忍不抜','粉骨砕身'],
 ['茫然自失','意気消沈','周章狼狽','疑心暗鬼','戦々恐々'],
 ['厚顔無恥','夜郎自大','傍若無人','自画自賛','大言壮語'],
 ['広大無辺','森羅万象','津々浦々','縦横無尽','一衣帯水'],
 ['無為自然','和光同塵','悠々自適','晴耕雨読','不易流行'],
 ['秋霜烈日','信賞必罰','勧善懲悪','公明正大','情状酌量'],
 ['堅忍不抜','隠忍自重','臥薪嘗胆','七転八起','粉骨砕身'],
 ['徹頭徹尾','首尾一貫','言行一致','一意専心','理路整然'],
 ['絶体絶命','危機一髪','一触即発','四面楚歌','前途多難'],
 ['一日千秋','千載一遇','一朝一夕','一期一会','一陽来復'],
 ['一粒万倍','一攫千金','一石二鳥','九牛一毛','二束三文'],
 ['意味深長','理路整然','美辞麗句','支離滅裂','片言隻句'],
 ['唯一無二','空前絶後','一騎当千','一意専心','前代未聞'],
 ['九牛一毛','一粒万倍','二束三文','一攫千金','一石二鳥'],
 ['千変万化','有為転変','千差万別','十人十色','離合集散'],
 ['三拝九拝','平身低頭','阿諛追従','唯々諾々','温文爾雅'],
 ['荒唐無稽','牽強付会','支離滅裂','大言壮語','自家撞着'],
 ['言語道断','荒唐無稽','大言壮語','巧言令色','厚顔無恥'],
 ['金科玉条','旧習墨守','大義名分','杓子定規','信賞必罰'],
 ['閑話休題','単刀直入','片言隻句','意味深長','理路整然'],
 ['一目瞭然','意味深長','理路整然','暗中模索','虚心坦懐'],
 ['不即不離','同床異夢','一蓮托生','呉越同舟','和衷協同'],
 ['一騎当千','八面六臂','獅子奮迅','大器晩成','群雄割拠'],
 ['会者定離','一期一会','因果応報','盛者必衰','輪廻転生'],
 ['信賞必罰','勧善懲悪','情状酌量','因果応報','秋霜烈日'],
 ['多情多感','喜怒哀楽','天真爛漫','一喜一憂','虚心坦懐'],
 ['右顧左眄','右往左往','優柔不断','独断専行','周章狼狽'],
 ['七転八倒','七転八起','右往左往','周章狼狽','自暴自棄'],
 ['周章狼狽','茫然自失','右顧左眄','戦々恐々','意気消沈'],
 ['紆余曲折','一進一退','試行錯誤','前途多難','朝令暮改'],
 ['喧々囂々','甲論乙駁','百家争鳴','異口同音','大言壮語'],
 ['枝葉末節','本末転倒','九牛一毛','片言隻句','意味深長'],
 ['片言隻句','美辞麗句','意味深長','針小棒大','言語道断'],
 ['針小棒大','大言壮語','美辞麗句','荒唐無稽','我田引水'],
 ['有象無象','森羅万象','玉石混交','老若男女','百花繚乱'],
 ['面従腹背','唯々諾々','付和雷同','異口同音','言行一致'],
 ['二者択一','取捨選択','二律背反','一得一失','一石二鳥'],
 ['軽薄短小','無味乾燥','片言隻句','美辞麗句','意味深長'],
 ['隠忍自重','堅忍不抜','泰然自若','軽挙妄動','臥薪嘗胆'],
 ['一得一失','一石二鳥','一進一退','二律背反','二者択一'],
 ['沈思黙考','深謀遠慮','熟慮断行','暗中模索','虚心坦懐'],
 ['理非曲直','理路整然','大義名分','公明正大','本末転倒'],
 ['一進一退','一得一失','紆余曲折','日進月歩','朝令暮改'],
 ['一期一会','一日千秋','千載一遇','会者定離','一朝一夕'],
 ['取捨選択','二者択一','適材適所','試行錯誤','熟慮断行'],
 ['応急措置','臨機応変','朝令暮改','試行錯誤','危機一髪'],
 ['離れ業を演じる','群を抜く','鼻を明かす','頭角を現す','腕を買う'],
 ['同工異曲','大同小異','一視同仁','十人十色','千差万別']
];
function meaningChoices(q:Q){
 const banned=new Set([q.a,...synonymSets.filter(g=>g.includes(q.a)).flat()]);
 const known=new Set(bank.filter(v=>v.cat===q.cat&&v.exp!==q.exp).map(v=>v.term));
 const valid=(x:string)=>known.has(x)&&!banned.has(x);
 const explicit=(meaningDistractors[q.term]||[]).filter(valid);
 const groups=[...meaningGroups,...extraMeaningGroups].filter(g=>g.includes(q.term));
 // Prefer a curated group, then shared kanji; never choose a synonym on purpose.
 const grouped=unique(groups.flat()).filter(valid);
 const common=(a:string,b:string)=>[...new Set(a.match(/[一-龯々]/g)||[])].filter(c=>b.includes(c)).length;
 const score=(x:string)=>common(x,q.term)*3-Math.abs(x.length-q.term.length);
 const rank=(a:string,b:string)=>score(b)-score(a);
 const related=shuffle(grouped).sort(rank);
 const fallback=shuffle([...known].filter(valid)).sort(rank);
 return shuffle([q.a,...unique([...explicit,...related,...fallback]).slice(0,3)]);
}
function prepare() {
  answered = false;
  selected = '';
  const q = list[pos];
  if(q.kind==='legacy') {
    // Existing authored choices remain unless a specific ambiguity was fixed.
    options=shuffle([q.a,...q.wrong]);
  } else if(q.kind==='reading') options=readingChoices(q);
  else options=meaningChoices(q);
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

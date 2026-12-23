'use strict';
const {esc}=require('./core');
const author=[
  "남들 기준에 맞춰 살기 싫다고 외쳐대더니 『그렇게 남들 기준에 맞추며 살지 않아도 돼』라는 첫 책을 냈고, 온 세상 빌런들을 향해 삿대질을 해대더니 『빌런도감』이라는 두 번째 책까지 내버렸다.",
  "그러고도 성에 안 찼는지 두 번째 책 출간과 동시에 그토록 꿈꿔왔던 작고 소중한 책방을 제주 이호테우 앞에 떡하니 차려냈다.",
  "사람들과의 소소한 대화를 좋아하고, 주접 떠는 걸 좋아하고, 낭만이라면 사족을 못 쓴다.\n와인을 사랑하고 맥주는 매일 마신다.",
  "좋아하는 일을 하며 살겠다는 일념으로 책방을 찾는 손님들에게 느닷없이 와인을 건네기도 하고,\n처음 보는 사람과도 인생 이야기를 나누며 이호테우 앞에서 사랑방 같은 책방을 꾸려가는 중이다.",
  "책, 술, 고양이, 만담, 낭만, 고기, SNS, OTT…",
  "좋아하는 게 너무 많아 하루 24시간이 늘 부족하고, 덕분에 하루 종일 눈이 벌게져 있다.",
  "물론 대부분의 날은 낭만과 와인에 취해 벌게져 있는 편이다.",
  "인생은 짧고 하고 싶은 건 더럽게 많다.",
  "그러니 오늘도 읽고, 쓰고, 마시고, 떠들고, 사랑하며 살아가는 중."
];
const portrait='/assets/yoo-mi-kyung.webp';
const books=[
  {title:'빌런도감',id:'197172702',date:'2026.10.06',pages:308,summary:`세상에는 두 종류의 사람이 있다.
빌런과 자신이 빌런인 줄 모르는 사람.
작가는 일단 후자였다.

온 세상 빌런들을 욕하다 보니
내 안에도 빌런들이 옹기종기 살고 있더라.

빌런 천국 같은 이 세상에서
덜 상처받고, 덜 열받고,
적당히 유쾌하게 살아남기 위한 생존기.

빌런에게 시달리는 분들,
특히 자신은 절대 빌런이 아니라고
확신하시는 분들께 적극 권합니다.`},
  {title:'그렇게 남들 기준에 맞추며 살지 않아도 돼',id:'130024313',date:'2024.08.22',pages:280,summary:`남들처럼 잘 살아보겠다고
눈치껏, 분수껏, 주제껏 살아온 반평생.
그런데 아무도 내 인생을 책임져주지 않더라.

결국 남들 기준 따위는 육지에 두고
냅다 제주로 내려와 버린 여자.

그렇게 내 맘대로 살아보니
생각보다 별일 없고, 생각보다 꽤 행복하다.

남들 보란 듯이 잘 사느라 지치신 분들께
이 불량스러운 인생 지침서를 권합니다.`}
];
const cover=(book,alt)=>'<img src="https://image.yes24.com/goods/'+book.id+'/XL" alt="'+esc(alt)+'" referrerpolicy="no-referrer">';

function render(gallery){
  return `
<section class="author-editorial-profile" aria-labelledby="author-name">
  <div class="author-editorial-composition">
    <figure class="author-editorial-portrait"><img src="${portrait}" alt="책을 읽고 있는 유미경 작가" width="1000" height="1333"></figure>
    <div class="author-editorial-intro"><h2 id="author-name">작가 유미경</h2><p class="author-editorial-lead">제주로 이주하자마자 글빨의 기운을<br>온몸으로 받아들여 에세이 두 권을 출간한 여자.</p><p>${esc(author[0])}</p></div>
  </div>
  <div class="author-editorial-story"><p class="author-editorial-turn">${esc(author[1]).replace(/(꿈꿔왔던 .+)$/, '<wbr><span class="author-editorial-turn-line">$1</span>')}</p><div class="author-editorial-prose">${author.slice(2).map(line=>'<p>'+esc(line).replace(/\n/g,'<br>')+'</p>').join('')}</div></div>
</section>
<section class="author-editorial-publications" aria-labelledby="author-publications"><h2 id="author-publications">유미경 작가의 책</h2>
  <div class="author-editorial-book-grid">${books.map(book=>`<article class="author-editorial-book"><figure>${cover(book,book.title+' 표지')}</figure><div><h3>${esc(book.title).replace(' 살지 않아도 돼',' <span>살지 않아도 돼</span>')}</h3><p class="author-editorial-meta">꿈공장플러스 · ${book.date} · ${book.pages}쪽</p></div>
    <div class="book-intro">${book.summary.split('\n\n').map(part=>'<p>'+esc(part).replace(/\n/g,'<br>')+'</p>').join('')}</div>
    <a class="author-editorial-store" href="https://www.yes24.com/product/goods/${book.id}" target="_blank" rel="noopener">예스24에서 책 정보 보기 <span aria-hidden="true">↗</span></a></article>`).join('')}</div>
</section>
<section class="author-gallery" aria-labelledby="author-gallery"><h2 id="author-gallery">공간 사진 갤러리</h2>${gallery}</section>
<section class="author-section author-programs" aria-labelledby="author-programs"><h2 id="author-programs">운영 프로그램</h2><div><p>책방, 독서모임, 글쓰기 클래스, 공간 대관과 행사 기획을 만나보세요.</p><a class="author-link" href="/programs">운영 프로그램 바로가기 <span aria-hidden="true">↗</span></a></div></section>`;
}

function schema(base,title,description){
  const authorId=base+'/space#author';
  return {'@type':'AboutPage',name:title,description,url:base+'/space',inLanguage:'ko-KR',
    mainEntity:{'@type':'Person','@id':authorId,name:'유미경',jobTitle:'작가',image:base+portrait,
      url:base+'/space',worksFor:{'@id':base+'/#bookstore'}},
    // These books are authored by this person, not works whose subject is this person.
    mentions:books.map(book=>({'@type':'Book','@id':base+'/space#book-'+book.id,
      name:book.title,author:{'@id':authorId},
      datePublished:book.date.replace(/\./g,'-'),numberOfPages:book.pages,
      sameAs:'https://www.yes24.com/product/goods/'+book.id}))};
}

module.exports={render,schema,portrait};

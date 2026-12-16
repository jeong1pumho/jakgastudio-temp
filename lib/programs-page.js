const {displayBrand}=require('./seo');
'use strict';
const {esc}=require('./core');
const programs=[
 {slug:"bookstore",heading:"제주 이호테우 독립서점",description:"유미경 작가가 직접 읽고 고른 책을 만날 수 있는 제주 이호테우의 독립서점입니다. 추천 도서와 방문 정보를 확인하세요.",links:[["작가 추천 도서","/books"],["방문 안내","/visit"]],title:'책방',note:'작가가 추천하는 베스트셀러\n(10% 할인)',photo:'bookshop',alt:'서가에서 책을 소개하는 작가',paragraphs:['제주 이호테우에 자리한 작은 동네서점, 작가작업실 제주입니다.','작가 유미경이 직접 읽고 오래 마음에 남은 책들과 많은 독자에게 사랑받은 베스트셀러를 마련해 두었습니다.','천천히 책을 둘러보며 지금 나에게 필요한 한 권을 만나보세요.']},
 {slug:"book-club",heading:"제주 독서모임",description:"제주 이호테우에서 작가와 책을 읽고 마음에 남은 문장과 이야기를 나누는 독서모임입니다. 모집 공지에서 신청 방법을 확인하세요.",links:[["모임·행사 안내","/news"],["월간 캘린더","/calendar"]],title:'독서모임',note:'작가와 책을 읽고,\n삶을 이야기하는 독서모임.',photo:'reading',alt:'조명과 펼친 책이 놓인 독서 테이블',paragraphs:['제주 이호테우의 작가작업실 제주에서는 작가와 함께 책을 읽고 이야기를 나누는 독서모임을 합니다.','깊은 해석이나 멋진 독후감은 없어도 괜찮습니다. 마음에 남은 한 문장만 있으면 충분해요.','작가작업실 제주에서 책 속 이야기와 우리의 이야기를 함께 나누세요.']},
 {slug:"writing-class",heading:"제주 글쓰기 클래스",description:"제주 이호테우에서 글쓰기를 시작하는 분을 위한 1일·4주 클래스입니다. 모집 공지에서 일정과 신청 방법을 확인하세요.",links:[["클래스 모집 안내","/news"],["월간 캘린더","/calendar"]],title:'글쓰기 클래스',note:'(4주, 1일)',photo:'writing',alt:'펼친 노트에 연필로 글을 쓰는 손',paragraphs:['글쓰기를 시작해 보고 싶지만 어디서부터 시작해야 할지 막막한 적 없으세요?','출간한 저 또한 처음 시작할 때는 어렵게만 느껴졌었습니다.','제주 이호테우에서 진행하는 글쓰기 클래스는 응원받으며 글쓰기를 시작할 수 있는 공간입니다.','작가작업실 제주는 언제나 기다릴게요.']},
 {slug:"space-rental",heading:"제주 이호테우 공간 대관",description:"제주 이호테우에 자리한 작가작업실 JEJU의 공간 대관 안내입니다. 독서모임, 글쓰기 모임, 북토크 및 작품·제품 전시를 위한 공간과 이용 조건, 신청 방법을 확인하세요.",links:[["공간 사진 보기","/space#author-gallery"],["방문 안내","/visit"]],title:'공간 대관',note:'(독서모임, 글쓰기 모임,\n북토크 등)',photo:'rental',alt:'창가와 모임 테이블이 있는 대관 공간',contact:'공간 대관',paragraphs:['제주 이호테우에서 독서모임이나 글쓰기 모임, 소규모 북토크를 열 공간을 찾고 계신가요?','작가작업실 제주에서 책과 이야기에만 집중할 수 있는 독립적인 공간을 대관합니다.','방해받지 않고 우리만의 편안한 시간을 만들어보세요.']},
 {slug:"event-planning",heading:"제주 북토크 행사 기획 및 운영",description:"제주에서 북토크와 작가와 독자의 만남을 준비하는 분을 위해 행사 기획과 현장 운영을 함께합니다.",links:[["모임·행사 기록","/news"],["공간 사진 보기","/space#author-gallery"]],title:'행사 기획 및 운영',note:'(북토크 등)',photo:'events',alt:'작가와 독자가 함께하는 북토크 현장',contact:'작가매니저',paragraphs:['제주에서 북토크나 작가와 독자의 만남을 준비하고 계시나요?','작가작업실 제주의 작가매니저가 행사 기획부터 현장 운영까지 함께합니다.','책과 독자와의 뜻깊은 만남을 만드세요.']}
];
const detailData={
  "bookstore": {
    "headline": "작가가 만든 제주의 작은 책방",
    "subtitle": "",
    "paragraphs": [
      "제주 이호테우에 자리한 작가작업실 JEJU의 책방은\n유미경 작가가 직접 읽고, 오래 마음에 남았던 책들로 채워놓은 공간입니다.",
      "국내외 베스트셀러, 에세이와 소설, 고전, 그림책부터\n유미경 작가의 소장책까지\n500여권의 책들을 전시하고 있습니다.",
      "단순히 책만을 판매하려 하지 않습니다.\n작가가 어떤 이유로 책을 선택했는지 이야기를 나누고, 책을 추천받을 수 있는 공간으로 만들었습니다.",
      "유미경 작가만의 시선이 담긴 책 큐레이션도 만나볼 수 있죠.",
      "마음에 남을 책을 찾고 싶을 때,\n작가가 만든 책방 작가작업실 JEJU로 오세요."
    ],
    "photos": [
      "/assets/bookstore-photo-1.webp",
      "/assets/bookstore-photo-2.webp",
      "/assets/bookstore-photo-3.webp"
    ],
    "buttons": [
      [
        "작가 추천 도서 보기",
        "/books"
      ],
      [
        "방문 안내",
        "/visit"
      ]
    ]
  },
  "book-club": {
    "headline": "작가와 함께 책을 읽고, 서로의 생각을 나누는 시간",
    "subtitle": "",
    "paragraphs": [
      "제주 이호테우에서\n출간 작가 유미경이 직접 주관하는\n작가작업실 JEJU의 독서모임입니다.",
      "내가 바라보는 문장,\n작가가 바라보는 문장,\n그리고 책 속에 담긴 의미를 함께 나누며\n한 권의 책을 조금 더 깊이 읽어 볼 수 있습니다.",
      "깊은 해석이나 멋진 독후감은 없어도 괜찮습니다.\n마음에 남은 한 문장만 있으면 충분해요.",
      "책을 통해 떠오르는 각자의 생각과 삶의 이야기를\n작가작업실 JEJU에서 자유롭게 나누세요."
    ],
    "photos": [
      "/assets/book-club-photo-1.webp",
      "/assets/book-club-photo-2.webp",
      "/assets/book-club-photo-3.webp"
    ],
    "buttons": [
      [
        "모임·행사 보기",
        "/news"
      ],
      [
        "월간 캘린더",
        "/calendar"
      ]
    ]
  },
  "writing-class": {
    "headline": "마음속에 담아두었던 이야기를 처음으로 글로 꺼내는 시간",
    "subtitle": "",
    "paragraphs": [
      "글쓰기를 시작해 보고 싶지만 어디서부터 시작해야 할지 막막한 적 있으실 겁니다.\n지금은 작가인 저 역시 글쓰기를 처음 시작할 때는 어렵게만 느껴졌어요.",
      "글을 잘 쓰거나 책을 출간할 필요는 없습니다.",
      "그동안 마음속에 담아두었지만\n쉽게 꺼내지 못했던 자신의 이야기를\n한 번 꺼내 글로 담아보는 시간을 가져보시면 됩니다.",
      "이제 나의 이야기를 글로 시작할 수 있습니다.\n출간 작가 유미경과 제주 작가작업실 JEJU에서 함께해요."
    ],
    "photos": [
      "/assets/writing-class-photo-1.webp",
      "/assets/writing-class-photo-2.webp",
      "/assets/writing-class-photo-3.webp"
    ],
    "buttons": [
      [
        "모임·행사 보기",
        "/news"
      ],
      [
        "월간 캘린더",
        "/calendar"
      ]
    ]
  },
  "space-rental": {
    "headline": "제주 이호테우의 감성과 예술적 분위기를 담은 독립된 모임 공간",
    "subtitle": "",
    "paragraphs": [
      "제주 이호테우에 자리한 작가작업실 JEJU는\n독서모임, 글쓰기 모임, 북토크 등\n다양한 소규모 모임을 위한 공간 대관을 제공합니다.",
      "갤러리와 같은 건물에 자리하여 예술적인 분위기를 느낄 수 있고,\n이호테우만의 조용하고 여유로운 감성을 간직한 공간입니다.",
      "대관 시간에는 일반 방문객을 받지 않아,\n예약한 모임만 공간을 단독으로 사용할 수 있습니다.",
      "우리 모임만의 공간을 원하신다면,\n작가작업실 JEJU로 예약하세요."
    ],
    "contactLabel": "공간 대관 연락처",
    "phone": "010-5065-7776",
    "photos": [
      "/assets/space-rental-photo-1.webp",
      "/assets/space-rental-photo-2.webp",
      "/assets/space-rental-photo-3.webp"
    ],
    "buttons": [
      [
        "방문 안내",
        "/visit"
      ],
      [
        "공간 대관 문의",
        "tel:01050657776"
      ]
    ]
  },
  "event-planning": {
    "headline": "첫 북토크를 준비하는 작가를 위한 행사 기획과 운영",
    "subtitle": "",
    "paragraphs": [
      "작가작업실 JEJU는 북토크를 처음 준비하는 작가를 위해 행사 기획부터 현장 운영까지 함께하는 제주 북토크 기획·운영 서비스를 제공합니다.",
      "다양한 기업 행사와 프로모션을 기획하고 운영해 온 작가매니저의 경험을 바탕으로, 작가와 책의 특성에 맞는 북토크를 기획합니다.",
      "행사 프로그램 구성과 진행 준비는 물론, 홍보 비주얼과 초청장 이미지 제작까지 지원하여 북토크 경험이 없는 작가도 자신의 책과 독자와의 만남에 집중할 수 있도록 돕습니다."
    ],
    "contactLabel": "작가매니저 연락처",
    "phone": "010-5065-7776",
    "photos": [
      "/assets/event-planning-photo-1.webp",
      "/assets/event-planning-photo-2.webp",
      "/assets/event-planning-photo-3.webp"
    ],
    "buttons": [
      [
        "행사 문의",
        "tel:01050657776"
      ],
      [
        "방문 안내",
        "/visit"
      ]
    ]
  }
};
programs.forEach(p=>Object.assign(p,detailData[p.slug]));
const types={reading:'독서',writing:'글쓰기',exhibition:'전시',themed:'주제모임',special:'특별행사'};
function date(value){if(!value)return '';return value.replaceAll('-','.')+' ('+['일','월','화','수','목','금','토'][new Date(value+'T00:00:00Z').getUTCDay()]+')';}
function rentalGuide(){
 return `<div class="rental-guide">
  <section><div><em aria-hidden="true">01</em><h2>독서모임·글쓰기 모임 <br>대관 안내</h2></div><div>
      <div class="rg-row"><h3>공간 안내</h3><div><ul><li>· 최대 16명까지 이용 가능합니다.</li><li>· 전원 노트북 사용 시 12명 가능합니다.</li><li>· 40인치 모니터 제공</li></ul></div></div>
      <div class="rg-row"><h3>참가자 편의 제공</h3><div><ul><li>· 무료 커피 또는 차</li><li>· 무료 간식</li><li>· 무료 주차</li></ul></div></div>
      <div class="rg-row"><h3>비용 안내</h3><div><ul><li>· <b>1인 10,000원</b>  (2시간 기준)</li><li>· 모임 준비 시간 30분 별도 제공</li><li>· 예약금 10,000원</li></ul><p>*참석 인원 변동에 대한 부담을 줄여드리기 위해, 모임 종료 후 실제 참석 인원을 기준으로 정산합니다.</p></div></div>
      <div class="rg-row"><h3>신청 안내</h3><div><div class="rg-steps">대관 신청 → 대관 가능 일정 안내 → 예약금 입금 → 대관 확정</div><p>문자 또는 이메일로 아래 내용을 보내주시면, 대관 가능 일정을 확인하여 안내해 드립니다.</p><ul><li>· 모임 희망 일정 및 시간</li><li>· 모임명</li><li>· 예상 참석 인원</li><li>· 신청자 성함 및 연락처</li></ul></div></div>
      <div class="rg-contact"><a href="sms:01050657776">010-5065-7776 (작가매니저)</a><a href="mailto:jakgastudio@gmail.com">jakgastudio@gmail.com</a></div></div>
  </section>
  <section><div><em aria-hidden="true">02</em><h2>북토크 등 행사 <br>대관 안내</h2></div><div>
      <div class="rg-row"><h3>공간 안내</h3><div><ul><li>· 최대 16명까지 이용 가능합니다.</li><li>· 행사용 40인치 모니터 제공</li></ul></div></div>
      <div class="rg-row"><h3>홍보 제공</h3><div><ul><li>· 행사 포스터 제작 및 공간 내 게시 (자체 지정 포맷)</li><li>· 인스타그램 및 홈페이지 전시 안내 게시</li></ul></div></div>
      <div class="rg-row"><h3>대관 시간 안내</h3><div><ul><li>· 행사 진행 시간 2시간</li><li>· 행사 준비 및 리허설 시간 60분 별도 제공</li></ul></div></div>
      <div class="rg-row"><h3>참가자 편의 제공</h3><div><ul><li>· 무료 커피 또는 차</li><li>· 무료 간식</li><li>· 무료 주차</li></ul></div></div>
      <div class="rg-row"><h3>비용 안내</h3><div><ul><li>· <b>1회 150,000원</b></li><li>· 예약금 50,000원</li></ul></div></div>
      <div class="rg-row"><h3>신청 안내</h3><div><div class="rg-steps">대관 신청 → 대관 가능 일정 안내 → 예약금 입금 → 대관 확정</div><p>문자 또는 이메일로 아래 내용을 보내주시면, 대관 가능 일정을 확인하여 안내해 드립니다.</p><ul><li>· 행사 희망 일정 및 시간</li><li>· 행사명</li><li>· 예상 참석 인원</li><li>· 신청자 성함 및 연락처</li></ul></div></div>
      <div class="rg-contact"><a href="sms:01050657776">010-5065-7776 (작가매니저)</a><a href="mailto:jakgastudio@gmail.com">jakgastudio@gmail.com</a></div></div>
  </section>
  <section><div><em aria-hidden="true">03</em><h2>전시 안내</h2></div><div><div class="rg-lead">작가작업실 JEJU는 책, 글 그리고 모임의 공간입니다.<br>작가작업실 JEJU와 어우러질 수 있는 작품이나 제품의 전시를 언제든 환영합니다.</div>
      <div class="rg-row"><h3>제공 사항</h3><div><ul><li>· 전용 전시대 2개 제공 (총 8개 선반)</li><li>· 전시 콘텐츠용 40인치 모니터 제공</li></ul></div></div>
      <div class="rg-row"><h3>홍보 제공</h3><div><ul><li>· 전시 포스터 제작 및 공간 내 게시 (자체 지정 포맷)</li><li>· 인스타그램 및 홈페이지 전시 안내 게시</li></ul></div></div>
      <div class="rg-rack"><img src="/assets/rental-exhibition.webp" width="900" height="1200" loading="lazy" alt="작가작업실 JEJU 창가에 책과 작품을 진열한 전용 전시대 두 개"><div><table><caption>전시대 안내</caption><tbody><tr><th scope="row">전시대 수량</th><td>2개</td></tr><tr><th scope="row">전시대 개별 크기</th><td>가로 85 × 깊이 50 × 높이 205cm</td></tr><tr><th scope="row">개별 선반 크기</th><td>가로 80 × 깊이 40cm</td></tr><tr><th scope="row">선반 간격</th><td>38cm</td></tr><tr><th scope="row">전체 선반 수</th><td>8개</td></tr><tr><th scope="row">전체 선반 면적</th><td>2.56㎡</td></tr></tbody></table><p>*전시는 제공된 전시대 내에서 진행됩니다.</p></div></div>
      <div class="rg-row"><h3>전시 관람객 편의 제공</h3><div><ul><li>· 무료 커피 또는 차</li><li>· 무료 간식</li><li>· 무료 주차</li></ul></div></div>
      <div class="rg-row"><h3>전시 비용</h3><div><ul><li>· 전시 기간 : 일주일 단위</li><li>· 전시 비용 : <b>100,000원</b> (판매를 진행하지 않는 전시 기준)</li></ul><p>*작품 및 제품의 판매를 희망하시는 경우 별도로 문의해 주세요.</p><p class="rg-sale">*판매는 작가작업실 JEJU의 POS를 통해 진행되며, 판매 및 정산 조건은 사전 협의를 통해 결정합니다.</p></div></div>
      <div class="rg-row"><h3>모임 우선 운영</h3><div><p>작가작업실 JEJU는 책과 글을 통한 모임의 공간으로, 모임을 우선하여 운영하고 있습니다.</p><p>전시 관람은 작가작업실 JEJU의 운영 일정에 따르며, 전시 기간 중 독서모임, 글쓰기 모임 등 예정된 행사가 진행될 경우 <b>일반 방문 및 전시 관람이 제한될 수 있습니다.</b></p><p>예정된 모임 일정은 전시 관계자에게 사전에 공유해 드립니다.</p></div></div>
      <div class="rg-row"><h3>전시 운영 안내</h3><div><p>전시 설치 및 철수는 전시 관계자가 직접 진행하며, 일정은 사전 협의를 통해 결정합니다.</p><p>전시 관계자의 상주는 <b>전체 전시 기간 중 1일</b>로 제한하며, 상주 일정은 사전 협의를 통해 결정합니다.</p></div></div>
      <div class="rg-row"><h3>전시 신청</h3><div><p>작가작업실 JEJU는 '책, 글 그리고 모임'이라는 공간의 정체성과 어우러질 수 있는 작품 및 제품의 전시를 진행합니다.</p><p>한정된 전시 공간으로 인해 작품의 내용, 공간과의 조화, 운영 일정 등을 종합적으로 검토하여 전시를 결정하고 있습니다.</p><p>전시를 희망하시는 분은 아래 내용을 이메일로 보내주시기 바랍니다. 검토 후 개별적으로 연락드리겠습니다.</p><ul><li>· 전시 희망 일정</li><li>· 전시 작품 또는 제품 소개 및 이미지</li><li>· 전시 계획</li><li>· 판매 여부</li><li>· 신청자 성함 및 연락처</li></ul></div></div>
      <div class="rg-contact"><a href="mailto:jakgastudio@gmail.com">전시 신청 : jakgastudio@gmail.com</a></div></div>
  </section>
</div>`;
}

function rentalCases(items){return `<section class="program-cases" aria-labelledby="rental-cases-title"><div class="program-case-list">${items.slice(0,3).map(e=>`<article class="program-case"><a href="/news/${encodeURIComponent(e.slug)}">${e.images?.length?`<img src="${esc(require('./cms-image').newsCover(e))}"${require('./media-variant').cardAttributes(require('./cms-image').newsCover(e),'(max-width:800px) 33vw, 220px')} alt="${esc(displayBrand(e.title))}" width="180" height="180" loading="lazy" decoding="async">`:'<div class="program-case-empty">모임·행사</div>'}<p class="program-case-tags"><span>대관 행사</span>${types[e.event_type]?`<span>${esc(types[e.event_type])}</span>`:''}</p><h3>${esc(displayBrand(e.title))}</h3><p class="program-case-date">${esc(date(e.event_date_start))}</p></a></article>`).join('')||'<p class="program-cases-empty">등록된 대관 사례가 없습니다.</p>'}</div><div class="program-cases-intro"><h2 id="rental-cases-title">이 공간에서 열린 모임·행사</h2><p>작가작업실 JEJU를 대관해 진행한 모임과 행사의 기록을 소개합니다.</p><a class="program-button" href="/news?operator=rental">대관 사례 전체 보기 <span aria-hidden="true">↗</span></a></div></section>`;}
function coverPhoto(program){
 return ['bookstore','book-club','writing-class','event-planning','space-rental'].includes(program.slug)?program.photos[0]:'/assets/program-'+program.photo+'.jpg';
}
function render(items){return '<div class="approved-program-list">'+programs.map((p,i)=>`<section class="approved-program-row" aria-labelledby="program-${p.photo}"><div class="program-summary"><p class="program-number">${String(i+1).padStart(2,'0')}</p><h2 id="program-${p.photo}">${p.title}</h2><p class="program-note">${p.note}</p><a class="program-button program-detail-link" href="/programs/${p.slug}">${p.title} 자세히 보기 <span aria-hidden="true">↗</span></a>${p.contact?'<a class="program-button" href="tel:01050657776">전화 문의 <span aria-hidden="true">↗</span></a>':''}</div><div class="approved-program-copy">${p.paragraphs.map(t=>`<p>${esc(t)}</p>`).join('')}${['reading','writing'].includes(p.photo)?'<p>일정·참가비·신청 방법은 <a href="/news">모집 중인 모임·행사 안내</a>에서 확인해 주세요.</p>':p.photo==='rental'?'<p>희망 날짜와 시간, 모임 내용, 인원을 알려주시면 이용 가능 여부와 비용을 안내합니다. <a href="/calendar">월간 캘린더</a> · <a href="/visit">위치·주차 안내</a></p>':''}${p.contact?`<p class="program-contact">${p.contact} 연락처 | <a href="tel:01050657776">010-5065-7776</a></p>`:''}</div><img class="program-photo program-photo-${p.photo}" src="${coverPhoto(p)}" alt="${p.slug==='bookstore'?'책방 서가에 진열된 도서':p.alt}" width="600" height="800" loading="${i?'lazy':'eager'}" decoding="async"></section>`+(i===3?rentalCases(items):'')).join('')+'</div>';}

function renderSharedHeading(){
 return '<header class="subpage-heading program-editorial-header">'
  +'<p class="subpage-eyebrow">OUR PROGRAMS</p>'
  +'<h2>운영 프로그램</h2>'
  +'<p class="subpage-intro">책방과 독서모임, 글쓰기 클래스부터 소규모 공간 대관과 북토크 행사까지.<br>작가작업실 JEJU에서 함께할 수 있는 프로그램을 소개합니다.</p>'
  +'</header>';
}
function renderDetail(program,items,heading){
 const nav=programs.map((p,i)=>'<a class="program-editorial-nav-link'+(p.slug===program.slug?' is-active':'')+'" href="/programs/'+p.slug+'"'+(p.slug===program.slug?' aria-current="page"':'')+'><span class="program-editorial-index">'+String(i+1).padStart(2,'0')+'</span><span>'+esc(p.title)+'</span></a>').join('');
 const body=program.paragraphs.map(paragraph=>'<p>'+esc(paragraph).replace(/\n/g,'<br>')+'</p>').join('');
 const subtitle=program.subtitle?'<p class="program-editorial-subtitle">'+esc(program.subtitle)+'</p>':'';
 const contact=program.phone?'<p class="program-editorial-contact">'+esc(program.contactLabel)+' | <a href="tel:'+program.phone.replace(/\D/g,'')+'">'+esc(program.phone)+'</a></p>':'';
 const actions=program.buttons.map(([label,href])=>'<a class="program-editorial-button" href="'+esc(href)+'">'+esc(label)+' <span aria-hidden="true">›</span></a>').join('');
 const photos=program.photos.map((src,i)=>'<img src="'+esc(src)+'" alt="'+esc(program.title)+' 공간 사진 '+(i+1)+'" width="320" height="235" loading="'+(i?'lazy':'eager')+'" decoding="async">').join('');
 return heading+'<div class="program-editorial-grid">'
  +'<nav class="program-editorial-sidebar" aria-label="운영 프로그램 선택">'+nav+'</nav>'
  +'<article class="program-editorial-article"><h1>'+esc(program.headline)+'</h1>'+subtitle
  +'<div class="program-editorial-body">'+body+'</div>'+contact
  +'<div class="program-editorial-actions">'+actions+'</div></article>'
  +'<aside class="program-editorial-photos" aria-label="'+esc(program.title)+' 사진">'+photos+'</aside>'
  +`<script>(function(){
    var nav=document.querySelector('.program-editorial-sidebar');
    var active=nav&&nav.querySelector('[aria-current="page"]');
    if(!active)return;
    var mobile=window.matchMedia('(max-width:650px)');
    var interacted=false;
    function centerActive(){
      if(!mobile.matches||interacted)return;
      active.style.scrollSnapAlign='center';
      var viewport=nav.getBoundingClientRect(), item=active.getBoundingClientRect();
      var left=nav.scrollLeft+item.left-viewport.left+(item.width-nav.clientWidth)/2;
      nav.scrollLeft=Math.max(0,Math.min(nav.scrollWidth-nav.clientWidth,left));
    }
    ['pointerdown','touchstart','wheel','keydown'].forEach(function(event){
      nav.addEventListener(event,function(){interacted=true;},{passive:true,once:true});
    });
    centerActive();
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(centerActive);
  })();</script>`
  +'</div>'
  +(program.slug==='space-rental'?rentalGuide()+rentalCases(items):'');
}

// Keep units and eligibility aligned with the three sections of rentalGuide().
function rentalCatalog(base,url){
  const amenities='40인치 모니터를 제공하며 커피 또는 차, 간식, 주차는 무료입니다.';
  const options=[
    {
      key:'meeting',name:'독서모임·글쓰기 모임 대관',price:10000,unit:'인',
      terms:'2시간 기준 1인당 요금입니다. 예약금은 10,000원이며 모임 종료 후 실제 참석 인원으로 정산합니다.',
      details:'최대 16명, 전원 노트북 사용 시 최대 12명입니다. 모임 준비 시간 30분을 별도로 제공합니다.'
    },
    {
      key:'event',name:'북토크 등 행사 대관',price:150000,unit:'회',
      terms:'행사 1회 2시간 기준이며 예약금은 50,000원입니다.',
      details:'최대 16명이며 행사 준비와 리허설 시간 60분을 별도로 제공합니다. 자체 지정 포맷으로 행사 포스터를 제작해 공간 내에 게시합니다.'
    },
    {
      key:'exhibition',name:'작품·제품 전시 대관 (비판매 전시)',price:100000,unit:'주',
      terms:'판매를 진행하지 않는 전시의 1주 요금입니다. 판매는 별도 문의 후 작가작업실 JEJU의 POS로 진행하며 판매 및 정산 조건은 사전에 협의합니다.',
      details:'전용 전시대 2개 안에서 전시합니다. 선반은 총 8개로 전체 면적은 2.56㎡입니다. 전시 포스터 제작과 공간 내 게시, 인스타그램 및 홈페이지 안내를 제공합니다. 모임이 우선이며 관람이 제한될 수 있습니다. 전시 관계자가 직접 설치·철수하며 상주는 전체 기간 중 1일로 제한합니다.',
      image:base+'/assets/rental-exhibition.webp'
    }
  ];
  return {
    '@type':'OfferCatalog','@id':url+'#rental-catalog',name:'공간 대관 서비스',
    itemListElement:options.map(({key,name,price,unit,terms,details,image})=>({
      '@type':'Offer','@id':url+'#offer-'+key,name,url,description:terms,
      priceSpecification:{
        '@type':'UnitPriceSpecification',price,priceCurrency:'KRW',
        referenceQuantity:{'@type':'QuantitativeValue',value:1,unitText:unit}
      },
      itemOffered:{
        '@type':'Service','@id':url+'#service-'+key,name,serviceType:name,url,
        provider:{'@id':base+'/#bookstore'},description:details+' '+amenities,
        ...(image?{image}:{})
      }
    }))
  };
}

function schema(base,program,title){
  const url=base+'/programs/'+program.slug;
  const mainEntity=program.slug==='bookstore'
    ?{'@id':base+'/#bookstore'}
    :{'@type':'Service','@id':url+'#service',name:program.title,
      description:program.description,serviceType:program.title,url,
      provider:{'@id':base+'/#bookstore'},
      areaServed:{'@type':'AdministrativeArea',name:'제주특별자치도'}};
  if(program.slug==='space-rental') mainEntity.hasOfferCatalog=rentalCatalog(base,url);
  return {'@type':'WebPage',name:title,description:program.description,url,inLanguage:'ko-KR',mainEntity,
    breadcrumb:{'@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:'홈',item:base+'/'},
      {'@type':'ListItem',position:2,name:program.title,item:url}
    ]}};
}

module.exports={programs,coverPhoto,render,renderDetail,renderSharedHeading,rentalCases,schema};

// 차량 안내 데이터 — 차량 추가·수정은 여기서 (추후 관리자 페이지로 이전)
// type: premium(우등·리무진 — 같은 차량) | standard | mid(중형) | lift
// photos: { src, alt } — 첫 번째 사진이 대표 사진
// TODO: 좌석 수·대수·편의사항은 실제 차량 기준으로 확인 필요
window.FLEET = [
  {
    id: 'premium',
    type: 'premium',
    tag: '우등·리무진',
    name: '우등·리무진 버스',
    summary: '장거리 일정과 귀한 손님을 모시는 자리에 효과적입니다. 좌석 간격이 넓어 이동하는 동안 편안하게 쉴 수 있습니다.',
    specs: [['좌석', '28석'], ['차종', '기아 그랜버드'], ['추천 용도', '기업 의전 · VIP 이동 · 워크숍 · 장거리']],
    points: ['해외 손님과 거래처를 모시는 의전', '임원 워크숍과 연수', '부모님을 모시는 효도 여행'],
    photos: [
      { src: 'assets/img/premium-studio-left-v3.webp', alt: '우등·리무진 버스 옆모습 (2024년식 그랜버드)' },
      { src: 'assets/img/premium-studio-front-v3.webp', alt: '우등·리무진 버스 앞모습' },
      { src: 'assets/img/premium-studio-rear-v3.webp', alt: '우등·리무진 버스 뒷모습' },
      { src: 'assets/img/bus-5010-interior.webp', alt: '우등·리무진 버스 실내 (28석)' },
      { src: 'assets/img/interior-premium.webp', alt: '우등·리무진 버스 실내 좌석' }
    ]
  },
  {
    id: 'standard',
    type: 'standard',
    tag: '대형',
    name: '대형 전세버스',
    summary: '단체가 함께 움직이는 일정에 효과적입니다. 모두 한 버스로 이동해 출발부터 도착까지 함께합니다.',
    specs: [['좌석', '44석'], ['차종', '기아 그랜버드 · 현대 유니버스'], ['추천 용도', '단체 관광 · 행사 수송 · 통근 셔틀']],
    points: ['회사 전체가 함께하는 워크숍과 야유회', '동창회와 산악회의 단체 여행', '축제와 행사장을 오가는 셔틀'],
    photos: [
      { src: 'assets/img/large-sunset-v3.webp', alt: '해 질 녘 산길을 달리는 홍익관광복지재단 대형 버스' },
      { src: 'assets/img/large-studio-v3.webp', alt: '대형 전세버스 앞면과 측면' },
      { src: 'assets/img/large-lineup-depot.webp', alt: '해 뜰 무렵 차고지에 나란히 선 대형 전세버스' },
      { src: 'assets/img/large-lineup-lake.webp', alt: '노을 진 호숫가에 나란히 선 대형 전세버스 8대' },
      { src: 'assets/img/large-interior-v2.webp', alt: '대형 전세버스 실내 좌석' }
    ]
  },
  {
    id: 'mid',
    type: 'mid',
    tag: '중형',
    name: '중형 버스',
    summary: '소규모 단체와 단거리 이동에 효과적입니다. 일행끼리 편하게 이동하기 좋은 크기입니다.',
    specs: [['좌석', '24석'], ['차종', '현대 카운티 · 레스타'], ['추천 용도', '소규모 모임 · 임직원 이동 · 학교 통학']],
    points: ['역과 공항에서 행사장까지 이동', '부서 워크숍과 가족 모임', '직원 통근과 학생 통학'],
    photos: [
      { src: 'assets/img/mid-studio-v2.webp', alt: '홍익관광복지재단 중형 버스 앞면과 측면' }
    ]
  },
  {
    id: 'lift-premium',
    type: 'lift',
    tag: '휠체어 리프트',
    name: '우등 리프트 버스',
    summary: '휠체어 이용객과 함께하는 장거리 여행에 효과적입니다. 휠체어에 앉은 채 탑승하고, 일행은 넓은 우등 좌석에 앉아 갑니다.',
    specs: [['전동 휠체어석', '6석'], ['일반 좌석', '16석'], ['차종', '대우 BX212'], ['리프트', '측면 리프트'], ['추천 용도', '복지관 · 기관 행사 · 장거리']],
    points: ['이동 중 휠체어 고정 장치 장착', '청각·시각장애인과 보조견 동반 탑승', '휠체어를 이용하는 부모님과 떠나는 가족 여행', '복지관과 장애인 단체의 숙박 여행', '휠체어 이용객이 참석하는 기업·기관 행사'],
    photos: [
      { src: 'assets/img/lift-gen-premium-front-v4.webp', alt: '우등 리프트 버스 외관' },
      { src: 'assets/img/lift-gen-boarding-v4.webp', alt: '휠체어 이용객이 리프트에 올라타고 기사가 돕는 모습' },
      { src: 'assets/img/lift-premium-interior-16-v2.webp', alt: '우등 리프트 버스 실내 (전동 휠체어 6석 + 좌석 16석)' },
      { src: 'assets/img/lift-premium-vip-v2.webp', alt: '우등 리프트 버스 좌석' },
      { src: 'assets/img/lift-premium-wheelchair-v2.webp', alt: '우등 리프트 버스 휠체어 고정 공간' }
    ]
  },
  {
    id: 'lift-standard',
    type: 'lift',
    tag: '휠체어 리프트',
    name: '대형 리프트 버스',
    summary: '휠체어 이용객이 여러 명인 단체 일정에 효과적입니다. 보호자와 인솔자도 같은 버스로 함께 이동합니다.',
    specs: [['전동 휠체어석', '6석'], ['일반 좌석', '25~29석 (차량별)'], ['차종', '기아 그랜버드 · 현대 유니버스'], ['리프트', '측면 리프트'], ['추천 용도', '기관 단체 이동 · 학교 · 복지관']],
    points: ['이동 중 휠체어 고정 장치 장착', '청각·시각장애인과 보조견 동반 탑승', '복지관의 단체 나들이', '특수학교의 소풍과 견학', '장애인 체육대회와 문화 행사'],
    photos: [
      { src: 'assets/img/lift-gen-boarding-v4.webp', alt: '휠체어 이용객이 리프트에 올라타고 기사가 돕는 모습' },
      { src: 'assets/img/lift-gen-large-rising-v5.webp', alt: '리프트가 휠체어 이용객을 태우고 올라가는 모습' },
      { src: 'assets/img/lift-large-interior-28.webp', alt: '대형 리프트 버스 실내 (전동 휠체어 6석 + 좌석 28석)' },
      { src: 'assets/img/lift-large-wheelchair.webp', alt: '대형 리프트 버스 휠체어 고정 공간' },
      { src: 'assets/img/lift-large-seats.webp', alt: '대형 리프트 버스 실내 좌석' },
      { src: 'assets/img/lift-interior-34.webp', alt: '대형 리프트 버스 실내 (전동 휠체어 6석 + 좌석 28석)' },
      { src: 'assets/img/lift-in-use.webp', alt: '휠체어 이용객이 탑승한 실내' },
      { src: 'assets/img/lift-dog-guide.webp', alt: '버스에 함께 탑승한 시각장애인 안내견' }
    ]
  },
  {
    id: 'lift-mid',
    type: 'lift',
    tag: '휠체어 리프트',
    name: '중형 리프트 버스',
    summary: '소규모 인원의 가까운 이동에 효과적입니다. 버스 뒤쪽 리프트로 휠체어에 앉은 채 탑승합니다.',
    specs: [['전동 휠체어석', '2석'], ['일반 좌석', '12석'], ['리프트', '후면 리프트'], ['추천 용도', '복지관 이용 · 소규모 기관 이동']],
    points: ['이동 중 휠체어 고정 장치 장착', '청각·시각장애인과 보조견 동반 탑승', '복지관 이용과 프로그램 참여', '결혼식과 가족 모임', '요양원과 주간보호센터의 나들이'],
    photos: [
      { src: 'assets/img/lift-mid-studio-side.webp', alt: '후면 리프트를 내린 중형 리프트 버스' },
      { src: 'assets/img/lift-mid-studio-rear.webp', alt: '뒷문을 열고 휠체어 리프트를 내린 모습' },
      { src: 'assets/img/lift-mid-video.webp', video: 'assets/video/lift-mid-video.mp4', alt: '후면 리프트가 올라가 접히는 모습 (영상)' },
      { src: 'assets/img/lift-mid-studio-front.webp', alt: '중형 리프트 버스 앞모습' },
      { src: 'assets/img/lift-mid-interior-a-v2.webp', alt: '중형 리프트 버스 좌석 (전동 휠체어 2석 + 좌석 12석)' },
      { src: 'assets/img/lift-mid-interior-b-v2.webp', alt: '중형 리프트 버스 휠체어 공간과 후면 리프트' },
      { src: 'assets/img/lift-mid-interior-v2.webp', alt: '중형 리프트 버스 실내' },
      { src: 'assets/img/lift-dog-hearing.webp', alt: '버스 좌석에 함께 탑승한 장애인 보조견' }
    ]
  }
];

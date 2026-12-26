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
    summary: '넓은 좌석 간격과 선팅 유리를 갖춘 우등(리무진) 버스입니다. 기업 의전, 임원 이동, 워크숍과 장거리 일정에 운행합니다.',
    specs: [['좌석', '28석'], ['차종', '기아 그랜버드'], ['추천 용도', '기업 의전 · VIP 이동 · 워크숍 · 장거리']],
    points: ['좌석 간격이 넓은 우등(리무진) 좌석', '선팅 유리', '기업 의전과 장거리 이동에 맞는 28석 구성'],
    photos: [
      { src: 'assets/img/premium-studio-left-v2.webp', alt: '우등·리무진 버스 옆모습 (2024년식 그랜버드)' },
      { src: 'assets/img/premium-studio-front-v2.webp', alt: '우등·리무진 버스 앞모습' },
      { src: 'assets/img/premium-studio-rear-v2.webp', alt: '우등·리무진 버스 뒷모습' },
      { src: 'assets/img/bus-5010-interior.webp', alt: '우등·리무진 버스 실내 (28석)' },
      { src: 'assets/img/interior-premium.webp', alt: '우등·리무진 버스 실내 좌석' }
    ]
  },
  {
    id: 'standard',
    type: 'standard',
    tag: '대형',
    name: '대형 전세버스',
    summary: '단체 관광, 행사 수송, 통근 셔틀에 운행하는 44인승 대형 버스입니다.',
    specs: [['좌석', '44석'], ['차종', '기아 그랜버드'], ['추천 용도', '단체 관광 · 행사 수송 · 통근 셔틀']],
    points: ['대규모 행사 시 여러 대 동시 배차', '통근·통학 정기 운행', '넉넉한 짐칸'],
    photos: [
      { src: 'assets/img/large-sunset-v2.webp', alt: '해 질 녘 산길을 달리는 홍익관광 대형 버스' },
      { src: 'assets/img/large-studio-v2.webp', alt: '대형 전세버스 앞면과 측면' },
      { src: 'assets/img/large-garage-v2.webp', alt: '차고지에 나란히 선 홍익관광 버스' }
    ]
  },
  {
    id: 'mid',
    type: 'mid',
    tag: '중형',
    name: '중형 버스',
    summary: '소규모 단체와 짧은 거리 이동에 운행하는 24인승 버스입니다.',
    specs: [['좌석', '24석'], ['차종', '현대 카운티 · 레스타'], ['추천 용도', '소규모 모임 · 임직원 이동 · 학교 통학']],
    points: ['24명 이하 단체에 맞는 크기', '대형버스가 들어가기 어려운 길에 적합', '통근·통학 셔틀 운행'],
    photos: [
      { src: 'assets/img/lift-gen-mid-rear.webp', alt: '홍익관광 중형 버스 옆모습과 뒷모습' }
    ]
  },
  {
    id: 'lift-premium',
    type: 'lift',
    tag: '휠체어 리프트',
    name: '우등 리프트 버스',
    summary: '우등 좌석과 휠체어 고정 공간을 함께 갖춘 차량입니다. BRAUN UVL 리프트로 휠체어에 앉은 채 탑승합니다.',
    specs: [['휠체어석', '6석'], ['일반 좌석', '16석 / 28석 (차량별)'], ['리프트', 'BRAUN UVL'], ['추천 용도', '복지관 · 기관 행사 · 장거리']],
    points: ['전동 휠체어 탑승 가능', '휠체어 고정 장치 장착', '승·하차 지원은 상담 시 확인'],
    photos: [
      { src: 'assets/img/lift-gen-premium-front.webp', alt: '우등 리프트 버스 외관' },
      { src: 'assets/img/lift-gen-premium-boarding-v2.webp', alt: '가운데 문 리프트로 휠체어 이용객이 탑승하는 모습' },
      { src: 'assets/img/lift-premium-interior-28.webp', alt: '우등 리프트 버스 실내 (휠체어 6석 + 좌석 28석)' },
      { src: 'assets/img/lift-premium-interior-16.webp', alt: '우등 리프트 버스 실내 (휠체어 6석 + 좌석 16석)' },
      { src: 'assets/img/interior-vip.webp', alt: '우등 리프트 버스 좌석' }
    ]
  },
  {
    id: 'lift-standard',
    type: 'lift',
    tag: '휠체어 리프트',
    name: '대형 리프트 버스',
    summary: '휠체어 6석과 일반 좌석 28석, 총 34석으로 구성된 대형 리프트 버스입니다.',
    specs: [['휠체어석', '6석'], ['일반 좌석', '28석 (총 34석)'], ['리프트', 'BRAUN UVL'], ['추천 용도', '기관 단체 이동 · 학교 · 복지관']],
    points: ['넓은 휠체어 전용 공간', '보호자·인솔자 동반 탑승', '단체 이동에 맞는 대형 차체'],
    photos: [
      { src: 'assets/img/lift-gen-large-deployed.webp', alt: '리프트를 바닥까지 내린 대형 리프트 버스' },
      { src: 'assets/img/lift-gen-large-rising-v4.webp', alt: '리프트가 휠체어 이용객을 태우고 올라가는 모습' },
      { src: 'assets/img/lift-interior-34.webp', alt: '대형 리프트 버스 실내 (휠체어 6석 + 좌석 28석)' },
      { src: 'assets/img/lift-wheelchair-space.webp', alt: '휠체어 고정 공간' },
      { src: 'assets/img/lift-in-use.webp', alt: '휠체어 이용객이 탑승한 실내' }
    ]
  },
  {
    id: 'lift-mid',
    type: 'lift',
    tag: '휠체어 리프트',
    name: '중형 리프트 버스',
    summary: '소규모 기관 일정에 맞는 중형 리프트 차량입니다. 후면 리프트로 탑승합니다.',
    specs: [['휠체어석', '2석'], ['일반 좌석', '12석'], ['리프트', '후면 리프트'], ['추천 용도', '소규모 기관 이동 · 병원 이동']],
    points: ['좁은 길 진입이 쉬운 중형 차체', '후면 리프트 탑승', '소규모 인원 맞춤 운행'],
    photos: [
      { src: 'assets/img/lift-gen-mid-rear.webp', alt: '후면 리프트를 내린 중형 리프트 버스' },
      { src: 'assets/img/lift-gen-mid-boarding.webp', alt: '후면 리프트로 휠체어 이용객이 탑승하는 모습' },
      { src: 'assets/img/lift-mid-interior.webp', alt: '중형 리프트 버스 실내' },
      { src: 'assets/img/lift-mid-interior-a.webp', alt: '중형 리프트 버스 좌석 (휠체어 2석 + 좌석 12석)' },
      { src: 'assets/img/lift-mid-interior-b.webp', alt: '중형 리프트 버스 휠체어 공간' }
    ]
  }
];

// 영어 지원: 화면에 나오는 한국어 글자를 사전으로 바꿔 줌 (한국어가 기본)
(function (g) {
  'use strict';
  let lang = 'ko';
  try { lang = localStorage.getItem('jul.lang') || ((navigator.language || '').toLowerCase().startsWith('ko') ? 'ko' : 'en'); } catch (e) {}

  // 통째로 바꾸는 말
  const E = {
    // 메뉴
    '← 게임 모음': '← All games',
    '줄줄이 방탈출': 'Rope Escape', '줄에 묶인 채로 함께 탈출하는 점프맵 · 100개의 방': 'A platformer where you escape together, tied by a rope',
    '🧍 혼자 하기': '🧍 Solo', '👥 둘이서 (한 기기)': '👥 Two players (one device)', '🌐 온라인 2인': '🌐 Online (2 players)',
    '🌍 공개 방 찾기 · 빠른 매칭': '🌍 Public rooms · Quick match', '🔒 비공개 방 만들기 (코드)': '🔒 Private room (code)', '참가': 'Join',
    '방 코드 5자리': '5-letter room code', '🎨 그래픽': '🎨 Graphics', '⚙ 설정': '⚙ Settings', '🏆 업적': '🏆 Achievements', '✏ 맵 에디터': '✏ Map editor',
    '🔊 소리 켜짐': '🔊 Sound on', '🔇 소리 꺼짐': '🔇 Sound off', '조작법': 'Controls', '이동': 'Move', '점프': 'Jump', '버티기': 'Hold', '끌어당기기': 'Pull',
    '픽셀': 'Pixel', '플랫': 'Flat', '던전': 'Dungeon',
    '혼자·온라인: 둘 다 사용 가능 (스페이스도 점프) · 게임패드 지원 · 키는 ⚙ 설정에서 바꿀 수 있어요': 'Solo/online: both key sets work (Space also jumps) · Gamepad supported · Change keys in ⚙ Settings',
    'Esc 일시정지 · H 힌트 · M 소리 · Q 핑(온라인, 화면 클릭도 가능)': 'Esc pause · H hint · M sound · Q ping (online, or click the screen)',
    '끌어당기기(협동 전용): 누르고 있으면 줄을 손으로 잡아당겨 친구를 끌어와요. 당기는 동안 나는 끌려가지 않아요.': 'Pull (co-op only): hold it to haul your friend in hand over hand. You stay put while pulling.',
    '점프를 짧게 누르면 낮게 뛰어요.': 'Tap jump for a short hop.',
    // 설정
    '⚙ 설정 ': '⚙ Settings', '닫기': 'Close', '효과음': 'Sound effects', '배경음악': 'Music', '캐릭터 색': 'Character color', '키 설정': 'Keys',
    '키 기본값으로': 'Reset keys', '1P (나)': '1P (me)', '왼쪽': 'Left', '오른쪽': 'Right', '키를 누르세요': 'Press a key', '테마 기본': 'Theme default',
    '스페이스': 'Space', '왼Shift': 'L-Shift', '오른Shift': 'R-Shift', '왼Ctrl': 'L-Ctrl', '오른Ctrl': 'R-Ctrl', '🌐 English': '🌐 한국어',
    // 방 고르기
    '혼자 하기': 'Solo', '둘이서 (한 기기)': 'Two players (one device)', '온라인 — 방 고르기': 'Online — pick a room',
    '★ 탈출 · ★ 목표 시간 안에 (죽으면 시간 처음부터) · ★ 숨겨진 별 줍기': '★ Escape · ★ Beat the target time (dying resets the timer) · ★ Find the hidden star',
    '📥 맵 코드로 하기 (직접 만든 맵)': '📥 Play a map code (custom map)', '⚔ 경쟁 모드 (3판 2선승) — 줄 없이 먼저 탈출하면 승리': '⚔ Race mode (best of 3) — no rope, first to escape wins',
    '🎉 파티 모드 — 미니게임 5판 (동전 · 버티기 · 줄다리기 · 폭탄 · 왕관 · 탑 오르기)': '🎉 Party mode — 5 minigames (coins · survive · tug · bomb · crown · climb)',
    '입문': 'Intro', '기믹': 'Gimmicks', '쉬움': 'Easy', '보통': 'Normal', '어려움': 'Hard', '극악': 'Extreme', '내 맵': 'My map',
    // 게임
    '일시정지': 'Paused', '▶ 계속 (Esc)': '▶ Resume (Esc)', '💡 힌트 보기 (H)': '💡 Hint (H)', '🎮 버튼 위치 조정': '🎮 Move buttons', '☰ 방 목록': '☰ Room list', '나가기': 'Leave',
    '온라인에서는 게임이 멈추지 않아요': 'Online games do not pause',
    '방 탈출!': 'Escaped!', '맵 탈출!': 'Escaped!', '탈출': 'Escape', '숨겨진 별 줍기': 'Find the hidden star', '최고 기록!': 'New best!',
    '↺ 다시': '↺ Again', '목록': 'List', '다음 방 →': 'Next room →', '🎉 모두 클리어!': '🎉 All cleared!', '✏ 에디터로': '✏ Back to editor',
    '방장이 다음 방으로 진행해요': 'The host picks the next room', '방장이 다음을 고르는 중': 'The host is choosing', '🏆 랭킹 불러오는 중...': '🏆 Loading leaderboard...',
    '🏆 이 방 랭킹': '🏆 Leaderboard', '아직 기록이 없어요': 'No records yet', '랭킹 서버에 연결하지 못했어요': 'Could not reach the leaderboard',
    '버튼을 끌어서 옮기세요': 'Drag the buttons', '기본값': 'Reset', '완료': 'Done', '📱 가로로 돌리면 화면이 커져요': '📱 Rotate for a bigger screen',
    '연속 도전 완주!': 'Speedrun complete!', '다시 도전': 'Try again', '곧 다음 판...': 'Next round soon...', '곧 다음 미니게임...': 'Next minigame soon...',
    '⚔ 다시 대결': '⚔ Rematch', '🎉 다시 파티': '🎉 Party again', '무승부!': 'Draw!', '🤝 공동 우승!': '🤝 Tie!', '나': 'Me', '친구': 'Friend',
    // 온라인
    '🌍 공개 방': '🌍 Public rooms', '내 닉네임': 'Nickname', '바꾸기': 'Change', '온라인에서 친구에게 보이는 이름이에요': 'The name friends see online', '정보를 불러오지 못했지만 들어갈 수 있어요': 'Could not load details, but you can join', '⚡ 빠른 매칭': '⚡ Quick match', '＋ 공개 방 만들기': '＋ Open a public room',
    '공개 방을 찾는 중...': 'Looking for public rooms...', '빈자리가 있는 방을 찾는 중...': 'Looking for an open room...', '대기 중': 'Waiting', '꽉 참': 'Full',
    '열린 공개 방이 없어요.⚡ 빠른 매칭을 누르면 방을 만들고 다른 사람을 기다려요.': 'No public rooms yet. ⚡ Quick match opens one and waits for someone.',
    '친구에게 방 코드를 알려주세요': 'Share the room code with a friend', '코드 복사': 'Copy code', '복사됨!': 'Copied!', '방 만드는 중...': 'Creating room...',
    '접속 중...': 'Connecting...', '방장이 방을 고르는 중...': 'The host is choosing a room...', '방장이 방을 닫았어요': 'The host closed the room',
    '방을 찾을 수 없어요. 코드를 확인하세요': 'Room not found. Check the code', '방 코드 5자리를 입력하세요': 'Enter the 5-letter room code', '방이 이미 꽉 찼어요': 'The room is full',
    '방장과 다시 연결하지 못했어요': 'Could not reconnect to the host', '게임 버전이 달라요. 둘 다 새로고침해 주세요': 'Game versions differ. Both players should refresh',
    '온라인 모듈을 불러오지 못했어요. 새로고침해 보세요': 'Online module failed to load. Try refreshing', '온라인 서버에 연결할 수 없어요. 인터넷 연결을 확인하세요': 'Cannot reach the online server. Check your internet',
    '온라인 서버에 연결할 수 없어요. 인터넷을 확인하세요': 'Cannot reach the online server. Check your internet', '온라인 서버가 응답하지 않아요. 잠시 후 다시 시도하세요': 'The online server is not responding. Try again later',
    '온라인 서버와 연결이 불안정해요 · 다시 연결 중...': 'Unstable connection · reconnecting...', '이 브라우저는 온라인 플레이를 지원하지 않아요': 'This browser does not support online play',
    '연결하지 못했어요. 다른 와이파이나 모바일 데이터로 시도해 보세요': 'Could not connect. Try another Wi-Fi or mobile data', '공개 방 자리가 모두 찼어요. 잠시 후 다시 시도하세요': 'All public room slots are taken. Try again later',
    '게임 버전이 달라요': 'Different game version', '이름 없음': 'No name',
    // 업적
    '첫 탈출': 'First escape', '방 하나를 탈출하기': 'Escape one room', '탈출 전문가': 'Escape expert', '방 10개 탈출하기': 'Escape 10 rooms', '탈출 달인': 'Escape master', '방 50개 탈출하기': 'Escape 50 rooms',
    '탈출 왕': 'Escape king', '방 100개 탈출하기': 'Escape 100 rooms', '별 모으기': 'Star collector', '별 30개 모으기': 'Collect 30 stars', '별 부자': 'Star tycoon', '별 150개 모으기': 'Collect 150 stars',
    '숨은 별 발견': 'Hidden star found', '숨겨진 별 처음 줍기': 'Find your first hidden star', '보물 사냥꾼': 'Treasure hunter', '숨겨진 별 20개 줍기': 'Find 20 hidden stars',
    '기믹 박사': 'Gimmick master', '혼자 또는 협동의 기믹 방 모두 탈출': 'Clear all gimmick rooms (solo or co-op)', '극악 입문': 'Into the extreme', '극악 방 하나 탈출': 'Clear an extreme room',
    '무결점 극악': 'Flawless extreme', '극악 방을 한 번도 안 죽고 탈출': 'Clear an extreme room without dying', '포기를 모르는': 'Never give up', '누적 100번 죽기': 'Die 100 times in total',
    '함께라서': 'Better together', '온라인으로 방 탈출': 'Escape a room online', '처음 보는 친구': 'New friend', '공개 방에 참가하기': 'Join a public room',
    '스피드러너': 'Speedrunner', '연속 도전 하나 완주': 'Finish a speedrun', '여기 봐!': 'Look here!', '핑 10번 보내기': 'Send 10 pings',
    '중간 저장': 'Checkpoint', '깃발(체크포인트) 지나가기': 'Pass a checkpoint flag', '승부사': 'Champion', '경쟁 모드에서 이기기': 'Win a race or party',
    // 에디터
    '맵 이름': 'Map name', ' 협동(2명)': ' Co-op (2)', '협동(2명)': 'Co-op (2)', '▶ 해보기': '▶ Play', '✔ 검증': '✔ Verify', '🔗 코드 만들기': '🔗 Make code', '📥 코드 불러오기': '📥 Load code',
    '💾 저장': '💾 Save', '🗑 비우기': '🗑 Clear', '💾 저장한 맵': '💾 Saved maps', '저장한 맵이 없어요': 'No saved maps', '열기': 'Open', '협동': 'Co-op', '혼자': 'Solo',
    '지형': 'Terrain', '위험': 'Hazards', '물건': 'Items', '장치': 'Devices', '구역': 'Zones', '지우기': 'Erase', '지우개': 'Eraser',
    '벽': 'Wall', '얼음': 'Ice', '진흙': 'Mud', '얇은 발판': 'Thin platform', '사다리': 'Ladder', '컨베이어 ←': 'Conveyor ←', '컨베이어 →': 'Conveyor →', '무너지는 발판': 'Crumbling block',
    '깜빡이 A': 'Blink A', '깜빡이 B': 'Blink B', '빨강 블록': 'Red block', '파랑 블록': 'Blue block', '가시': 'Spikes', '레이저': 'Laser', '화살 ←': 'Arrow ←', '화살 →': 'Arrow →', '고드름': 'Icicle',
    '1P 시작': '1P start', '2P 시작': '2P start', '문': 'Door', '열쇠': 'Key', '열쇠 조각': 'Key piece', '숨겨진 별': 'Hidden star', '상자': 'Crate', '2단 점프 구슬': 'Double-jump orb',
    '줄 늘리기': 'Rope extender', '스프링': 'Spring', '발사대 ↗': 'Launcher ↗', '발사대 ↖': 'Launcher ↖', '포털 주황': 'Portal (orange)', '포털 파랑': 'Portal (blue)',
    '발판 a': 'Plate a', '철문 A': 'Gate A', '발판 b': 'Plate b', '철문 B': 'Gate B', '레버': 'Lever', '레버 철문': 'Lever gate', '5초 버튼': '5-sec button', '5초 철문': '5-sec gate', '색 스위치': 'Color switch',
    '물': 'Water', '바람 →': 'Wind →', '바람 ←': 'Wind ←', '바람 ↑': 'Wind ↑', '거꾸로': 'Reverse', '💾 저장했어요': '💾 Saved',
    '1P 시작점이 없어요': 'Missing 1P start', '협동 맵에는 2P 시작점이 필요해요': 'Co-op maps need a 2P start', '문이 없어요': 'Missing door', '포털은 주황·파랑 한 쌍이 필요해요': 'Portals need an orange and a blue pair',
    '아래 코드를 복사해서 친구에게 보내 주세요': 'Copy the code below and send it to a friend', '코드를 복사했어요. 친구에게 보내 주세요!': 'Code copied. Send it to a friend!',
    '🔍 컴퓨터가 깰 수 있는지 시험하는 중... (최대 30초)': '🔍 The computer is testing whether it can be cleared... (up to 30 s)',
    '❓ 컴퓨터가 30초 안에 길을 못 찾았어요. 너무 어렵거나 깰 수 없는 맵일 수 있어요': '❓ The computer found no path in 30 s. The map may be too hard or impossible',
    '맵 코드를 붙여 넣으세요 (JUL1-로 시작)': 'Paste a map code (starts with JUL1-)', '받은 맵 코드를 붙여 넣으세요 (JUL1-로 시작)': 'Paste a map code (starts with JUL1-)',
    '맵을 비울까요?': 'Clear the map?', '이 맵을 지울까요?': 'Delete this map?', '⚠ 코드를 읽지 못했어요': '⚠ Could not read the code', '직접 만든 맵': 'Custom map', '방장이 만든 맵': "Host's map", '받은 맵': 'Shared map',
    // 미니게임
    '동전 모으기': 'Coin rush', '30초 동안 동전을 더 많이 모으면 승리!': 'Grab more coins in 30 seconds!', '끝까지 버티기': 'Last one standing', '발판이 무너져요! 마지막까지 살아남으면 승리': 'The floor crumbles! Be the last survivor',
    '줄다리기': 'Tug of war', '점프를 마구 연타! 상대를 내 쪽 깃발까지 끌고 와요': 'Mash jump! Pull your opponent to your flag', '폭탄 돌리기': 'Hot bomb',
    '폭탄을 든 사람은 상대에게 닿아서 넘기세요! 터질 때 들고 있으면 패배': 'Touch your opponent to pass the bomb! Holding it when it blows loses', '왕관 지키기': 'King of the crown',
    '점프를 마구 연타! 가운데 매듭을 내 색 동그라미까지 끌어와요': 'Mash jump! Drag the knot into your colored circle', '금빛 구역에 혼자 오래 있으면 점수! 10초를 먼저 모으면 승리': 'Stay alone in the golden zone! First to 10 seconds wins', '탑 오르기': 'Tower climb', '먼저 꼭대기 문에 들어가면 승리!': 'First to the top door wins!',
    // 방 이름 (직접 만든 방)
    '튜토리얼': 'Tutorial', '첫 번째 방': 'The first room', '높은 벽': 'High wall', '번갈아 문 열기': 'Take turns', '스프링 점프': 'Spring jump', '무너지는 다리': 'Crumbling bridge',
    '움직이는 발판': 'Moving platform', '레이저 탈출': 'Laser escape', '혼자 걷기': 'First steps', '레이저 복도': 'Laser hallway', '미끄러운 얼음': 'Slippery ice', '바람 골짜기': 'Windy valley',
    '포털 방': 'Portal room', '상자 밀기': 'Crate push', '5초 안에': 'Within 5 seconds', '컨베이어 벨트': 'Conveyor belts', '진흙탕': 'Mud pit', '사다리 탑': 'Ladder tower', '물속 탐험': 'Underwater',
    '구름 발판': 'Cloud steps', '깜빡이 다리': 'Blinking bridge', '빨강 파랑': 'Red and blue', '톱날 복도': 'Saw hallway', '화살 발사기': 'Arrow traps', '고드름 동굴': 'Icicle cave',
    '대포 점프': 'Cannon jump', '거꾸로 방': 'Reverse room', '흩어진 조각': 'Scattered pieces', '하늘 구슬': 'Sky orbs', '긴 줄': 'Long rope',
    // 자동 생성 방 이름 조각
    '붉은 광선': 'Red beams', '레이저 감옥': 'Laser prison', '빛의 창살': 'Bars of light', '부서지는 길': 'Breaking path', '모래 발판': 'Sand steps', '삐걱 다리': 'Creaky bridge',
    '떠다니는 발판': 'Floating platform', '움직이는 섬': 'Drifting island', '흔들 다리': 'Swaying bridge', '공중 셔틀': 'Sky shuttle', '스프링 탑': 'Spring tower', '높이뛰기': 'High jump',
    '튀어 오르는 방': 'Bouncy room', '하늘 계단': 'Sky stairs', '둘이 여는 문': 'Door for two', '철문 너머': 'Beyond the gate', '발판 스위치': 'Pressure plates', '교대 근무': 'Shift work',
    '레버 감옥': 'Lever prison', '비밀 레버': 'Secret lever', '잠긴 철문': 'Locked gate', '당겨라': 'Pull it', '가시밭길': 'Thorny road', '가시 골짜기': 'Spike valley', '뾰족 계단': 'Pointy stairs',
    '바늘 언덕': 'Needle hill', '높은 계단': 'Tall stairs', '절벽 오르기': 'Cliff climb', '벽 타기': 'Wall climb', '들쭉날쭉': 'Zigzag', '구덩이 건너기': 'Pit crossing', '빈 틈': 'The gap',
    '낭떠러지': 'The cliff', '징검다리': 'Stepping stones', '빙판길': 'Icy road', '얼음 미끄럼틀': 'Ice slide', '꽁꽁 언 길': 'Frozen path', '미끄덩': 'Slip-slide', '반짝 발판': 'Flash steps',
    '사라지는 길': 'Vanishing road', '박자 맞추기': 'On the beat', '공중 도약': 'Air leap', '구슬 징검다리': 'Orb stepping stones', '두 번 점프': 'Double jump', '회전 톱날': 'Spinning saws',
    '위험한 톱니': 'Dangerous teeth', '쓱싹 구간': 'Slice zone', '컨베이어 공장': 'Conveyor factory', '움직이는 바닥': 'Moving floor', '벨트 위에서': 'On the belt', '자동 길': 'Auto road',
    '돌풍 구간': 'Gust zone', '바람 타기': 'Ride the wind', '휘잉': 'Whoosh',
    // 힌트
    '줄이 팽팽해지면 서로 끌려가요. 열쇠를 줍고 둘 다 문으로!': 'When the rope goes tight you pull each other. Grab the key and both reach the door!',
    '친구 머리를 밟고 점프! 위에서 [끌어당기기]를 누르고 있으면 친구를 끌어와요': 'Jump off your friend\'s head! From the top, hold [Pull] to haul your friend up',
    '한 명이 발판을 밟는 동안 다른 한 명이 지나가요': 'One stands on the plate while the other goes through', '스프링을 밟으면 높이 튀어 올라요. 둘이 같이 뛰면 쉬워요': 'Springs launch you high. Easier if you both jump',
    '갈색 발판은 밟으면 곧 무너져요. 멈추지 말고 같이 건너요!': 'Brown blocks crumble soon after you step on them. Keep moving together!',
    '열쇠가 너무 높아요. 움직이는 발판 위에서 친구 머리를 밟아요': 'The key is too high. Stand on your friend on the moving platform', '레이저가 꺼졌을 때 둘 다 지나가야 해요': 'Both must pass while the laser is off',
    '열쇠를 줍고 문으로 가세요': 'Grab the key and go to the door', '레버를 당기면 철문이 열려요': 'Pull the lever to open the gate', '스프링을 밟으면 높이 튀어 올라요': 'Springs launch you high',
    '갈색 발판은 밟으면 곧 무너져요': 'Brown blocks crumble soon after you step on them', '발판에 올라타서 건너가요': 'Ride the platform across', '레이저가 꺼지는 순간을 노려요': 'Wait for the laser to switch off',
    '얼음 위에서는 잘 멈추지 않아요': 'You slide on ice', '바람을 타고 건너고, 위로 부는 바람으로 올라가요': 'Ride the wind across and the updraft up',
    '포털에 들어가면 반대쪽 포털로 나와요. 줄로 묶인 친구도 같이 가요': 'Enter a portal to come out of the other. Your roped friend comes too',
    '상자를 벽까지 밀고 밟고 올라가요': 'Push the crate to the wall and climb it', '버튼을 누르면 철문이 5초 동안 열려요': 'The button opens the gate for 5 seconds', '컨베이어는 위에 선 것을 옮겨요': 'Conveyors carry whatever stands on them',
    '진흙에서는 느리고 점프도 낮아요': 'Mud slows you and lowers your jump', '사다리에서 점프를 누르고 있으면 올라가요': 'Hold jump to climb ladders',
    '물속에서 점프를 누를 때마다 위로 헤엄쳐요': 'Each jump press swims upward', '얇은 발판은 아래에서 뚫고 올라갈 수 있어요': 'You can jump up through thin platforms',
    '두 색 블록이 번갈아 나타나요. 타이밍을 맞춰요': 'The two colors of blocks take turns. Time it right', '색 스위치를 밟을 때마다 빨강·파랑 블록이 바뀌어요': 'The color switch swaps red and blue blocks',
    '톱날이 올라갔을 때 지나가요': 'Pass when the saw is up', '날아오는 화살을 뛰어넘어요': 'Jump over the arrows', '고드름 아래에서 멈추면 떨어져요': 'Icicles fall if you stop under them',
    '대각선 발사대는 비스듬히 날려 보내요': 'Launchers fling you diagonally', '보라색 구역에서는 왼쪽·오른쪽이 바뀌어요': 'Left and right are swapped in purple zones',
    '열쇠 조각 3개를 모두 모아야 문이 열려요': 'Collect all 3 key pieces to open the door', '공중에서 구슬에 닿으면 한 번 더 점프할 수 있어요': 'Touch an orb in the air to jump again',
    '+를 주우면 줄이 길어져요. 한 명은 발판, 한 명은 문 안으로': 'Grab + for a longer rope. One on the plate, one through the gate',
    '← → (A·D)로 움직여요': 'Move with ← → (A·D)', '↑ (W)로 점프! 길게 누를수록 높이 뛰어요': 'Jump with ↑ (W)! Hold longer to jump higher', '빨간 가시에 닿으면 처음부터 다시 해요': 'Touching red spikes sends you back to the start',
    '열쇠를 주우면 문이 열려요': 'Grabbing the key opens the door', '문으로 들어가면 탈출! 숨겨진 별(⭐)도 찾아보세요': 'Enter the door to escape! Look for the hidden star (⭐) too',
    '두 사람은 줄로 묶여 있어요. 너무 멀어지면 서로 끌려가요': 'You two are tied by a rope. Get too far and you pull each other', '두 사람은 줄로 묶여 있어요': 'You two are tied by a rope',
    '가시를 같이 뛰어넘어요': 'Jump over the spikes together', '높은 벽! 친구 머리를 밟고 점프해요': 'High wall! Jump off your friend\'s head',
    '위에서 끌어당기기(S·↓)를 누르고 있으면 친구를 끌어와요': 'From the top, hold Pull (S·↓) to haul your friend up', '열쇠를 줍고 둘 다 문으로 들어가요': 'Grab the key and both enter the door',
    '레이저가 꺼질 때를 노려요': 'Wait for the laser to switch off', '갈색 발판은 금방 무너져요': 'Brown blocks crumble quickly', '움직이는 발판을 타요': 'Ride the moving platform',
    '스프링으로 높이 뛰어요': 'Springs launch you high', '발판을 밟는 동안 철문이 열려요': 'The gate opens while a plate is pressed', '레버를 당겨 철문을 열어요': 'Pull the lever to open the gate',
    '두 색 블록이 번갈아 나타나요': 'The two colors of blocks take turns', '공중에서 구슬에 닿으면 한 번 더 점프해요': 'Touch an orb in the air to jump again', '바람을 타면 멀리 날아가요': 'The wind carries you far',
    '바닥의 가시를 뛰어넘어요': 'Jump over the floor spikes', '높은 곳은 친구 머리를 밟거나 끌어당기기로 끌어와요': 'Reach high places from your friend\'s head, or haul them up with Pull', '구덩이는 점프로 건너요': 'Jump across the pits',
    '조각': 'Pieces', '인원': 'Players', '빼고 계속': 'Continue without', '다음 방부터 같이 해요 · 지금은 구경 중': 'You join from the next room · watching now', '숫자패드 4 · 6': 'Numpad 4 · 6', '영차!': 'Heave!',
    '👤 계정 (기록 동기화)': '👤 Account (sync)', '👤 계정': '👤 Account', '다른 기기에서 같은 아이디로 로그인하면 기록을 이어서 할 수 있어요': 'Log in with the same ID on another device to continue your progress',
    '아이디 (영어·숫자 3~16자)': 'ID (3-16 letters/numbers)', '비밀번호 (4자 이상)': 'Password (4+ characters)', '로그인': 'Log in', '가입하기': 'Sign up', '로그아웃': 'Log out', '☁ 지금 저장': '☁ Save now',
    '아이디는 영어 소문자·숫자·_ 3~16자예요': 'IDs are 3-16 lowercase letters, numbers or _', '비밀번호는 4자 이상이에요': 'Passwords need 4+ characters', '가입하는 중...': 'Signing up...', '로그인하는 중...': 'Logging in...',
    '이미 있는 아이디예요': 'That ID is taken', '아이디나 비밀번호가 틀렸어요': 'Wrong ID or password', '너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요': 'Too many tries. Try again in 10 minutes',
    '아이디 모양이 맞지 않아요': 'Invalid ID', '비밀번호 길이가 맞지 않아요': 'Invalid password length', '잠시 후 다시 해 주세요': 'Please try again later', '서버에 연결하지 못했어요': 'Could not reach the server',
    '저장하는 중...': 'Saving...', '로그아웃했어요 · 이 기기의 기록은 그대로 남아요': 'Logged out · progress on this device stays', '동기화 실패 · 인터넷을 확인하세요': 'Sync failed · check your internet',
    '로그인이 풀렸어요. 다시 로그인해 주세요': 'You were logged out. Please log in again',
  };
  // 숫자가 섞인 말
  const F = [
    [/(\d+(?:\.\d+)?)초/g, '$1s'], [/실패 (\d+)회/g, '$1 deaths'], [/방 (\d+)개/g, '$1 rooms'], [/(\d+)번 방 진행 중/g, 'Playing room $1'],
    [/공개 (\d+)번/g, 'Public #$1'], [/공개 방\((.+)\)을 열었어요 · 누구나 들어올 수 있어요/g, 'Public room ($1) is open · anyone can join'],
    [/공개 방 (\d+)개 · 들어갈 수 있는 방 (\d+)개/g, '$1 public rooms · $2 open'], [/연결이 끊겼어요 · 다시 연결 중 \((\d+)\/10\)/g, 'Disconnected · reconnecting ($1/10)'],
    [/친구 연결이 끊겼어요 · 코드 (.+)로 다시 들어오면 이어서 해요/g, 'Your friend disconnected · rejoining with code $1 continues the game'],
    [/(✔|✖) (\d+)초 안에 \(죽으면 시간 처음부터\)/g, '$1 Within $2s (dying resets the timer)'],
    [/(.+)초 안에 \(죽으면 시간 처음부터\)/g, 'Within $1 (dying resets the timer)'], [/(.+) 안에 \(죽으면 시간 처음부터\)/g, 'Within $1 (dying resets the timer)'],
    [/⏱ 연속 도전/g, '⏱ Speedrun'], [/⏱ 연속 /g, '⏱ Run '], [/최고 /g, 'best '], [/(\d+) \/ (\d+) 통과!/g, '$1 / $2 cleared!'], [/⏱ 연속 도전 시작: (.+) (\d+)개 방/g, '⏱ Speedrun: $1, $2 rooms'],
    [/업적 달성: /g, 'Achievement: '], [/이번 판 승리!/g, 'wins this round!'], [/ 최종 승리!/g, ' wins the match!'], [/ 파티 우승!/g, ' wins the party!'], [/ 승리!/g, ' wins!'],
    [/(\d+)판/g, 'Round $1'], [/"(.+)" 맵을 불러왔어요/g, 'Loaded "$1"'], [/✅ 깰 수 있어요! \(컴퓨터 기록 (.+)\)/g, '✅ Clearable! (computer time $1)'],
    [/⚠ 코드를 읽지 못했어요: /g, '⚠ Could not read the code: '], [/연결 오류가 났어요 \((.+)\)/g, 'Connection error ($1)'], [/ 팀$/g, ' team'],
    [/숨겨진 별 못 찾음/g, 'hidden star missed'], [/숨겨진 별/g, 'hidden star'], [/다음 방부터 같이 해요/g, 'join from the next room'],
  ];
  const HANGUL = /[가-힣]/;
  function t(src) {
    if (lang !== 'en' || !src || !HANGUL.test(src)) return src;
    const lead = src.match(/^\s*/)[0], tail = src.match(/\s*$/)[0], core = src.trim();
    if (E[core] !== undefined) return lead + E[core] + tail;
    // "A · B" 처럼 이어진 말은 조각마다
    if (core.includes(' · ')) { const parts = core.split(' · ').map(p => t(p)); return lead + parts.join(' · ') + tail; }
    let out = core;
    // 앞뒤 기호(이모지 등)를 떼고 다시 찾아봄
    const m = out.match(/^([^가-힣\w]*)(.*?)([^가-힣\w]*)$/);
    if (m && m[2] && E[m[2]] !== undefined) return lead + m[1] + E[m[2]] + m[3] + tail;
    for (const [re, rep] of F) out = out.replace(re, rep);
    out = out.replace(/[가-힣][가-힣\s]*/g, w => (E[w.trim()] !== undefined ? E[w.trim()] + (w.endsWith(' ') ? ' ' : '') : w));
    return lead + out + tail;
  }
  // 화면 글자를 자동으로 바꿈
  function fix(node) {
    if (lang !== 'en') return;
    if (node.nodeType === 3) { const v = t(node.nodeValue); if (v !== node.nodeValue) node.nodeValue = v; return; }
    if (node.nodeType !== 1 || node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
    for (const a of ['placeholder', 'title', 'aria-label']) if (node.hasAttribute && node.hasAttribute(a)) { const v = t(node.getAttribute(a)); if (v !== node.getAttribute(a)) node.setAttribute(a, v); }
    for (const c of node.childNodes) fix(c);
  }
  function start() {
    document.documentElement.lang = lang;
    if (lang !== 'en') return;
    document.title = 'Rope Escape';
    fix(document.body);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); if (m.type === 'attributes') fix(m.target); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
    const P = g.prompt, C = g.confirm;
    g.prompt = (m, d) => P.call(g, t(m), d); g.confirm = m => C.call(g, t(m));
  }
  function setLang(l) { try { localStorage.setItem('jul.lang', l); } catch (e) {} location.reload(); }
  g.I18N = { get lang() { return lang; }, t, start, setLang };
})(window);

// 太陽系階段任務引導系統與科學點數升級樹

export const MISSIONS = [
  {
    id: 'm1_earth_moon',
    chapter: '任務 01',
    title: '初航地月系：飛向月球軌道掃描',
    targetId: 'moon',
    reward: 120,
    desc: '你目前停泊在地球近地軌道（可順便投放地球登陸校準車）！請按住滑鼠左鍵進入「慢動作規劃」拉出噴射方向，飛進旁邊【月球】的黃色掃描圈內完成 100% 軌道掃描！',
    tip: '航太小知識：太空中沒有空氣阻力，點火加速後放開油門，太空船會靠慣性一直滑行；飛近月球時按住【空白鍵 / R 逆向減速】才不會飛過頭！',
    check: (state) => state.scannedBodies.has('moon'),
  },
  {
    id: 'm2_inner_probe',
    chapter: '任務 02',
    title: '內太陽系探勘：登陸火星或探測金星',
    targetId: 'mars',
    reward: 180,
    desc: '前往紅色的【火星】或高溫【金星】完成軌道掃描，並根據星球構造投放正確的「探測器」（岩石地表用登陸車，極端濃密大氣用耐壓探測艙）！',
    tip: '變軌秘訣：順著地球公轉方向加速（順向噴射），軌道就會往外擴大飛向火星；反方向減速，軌道就會往內縮小飛向金星與水星！',
    check: (state) =>
      (state.scannedBodies.has('mars') && state.probedBodies.has('mars')) ||
      (state.scannedBodies.has('venus') && state.probedBodies.has('venus')),
  },
  {
    id: 'm3_jupiter_slingshot',
    chapter: '任務 03',
    title: '穿越小行星帶：木星與重力彈弓',
    targetId: 'jupiter',
    reward: 250,
    desc: '小心穿過火星外側的【主小行星帶】，飛抵太陽系最大的氣態巨行星【木星】！體驗一次「重力彈弓」借力加速，或完成木星掃描與大氣探測。',
    tip: '重力彈弓原理：打開【G 引力井網格】看看木星深邃的重力場！從木星公轉的「後方」擦身掠過，木星的引力會把你往前甩出去免費獲得超高速度！',
    check: (state) => state.slingshotCount >= 1 || state.scannedBodies.has('jupiter'),
  },
  {
    id: 'm4_saturn_rings',
    chapter: '任務 04',
    title: '光環之王：土星環入軌探測',
    targetId: 'saturn',
    reward: 260,
    desc: '借著木星的彈弓推力或升級燃料艙後，遠征擁有壯麗冰晶光環的【土星】，完成掃描並投放耐壓大氣探測艙！',
    tip: '土星和木星都是沒有固體地板的「氣態巨行星」，記得在【🔧 升級艙】用科學點數強化燃料艙與推進器，遠征外太陽系會輕鬆很多！',
    check: (state) => state.scannedBodies.has('saturn') && state.probedBodies.has('saturn'),
  },
  {
    id: 'm5_outer_pluto',
    chapter: '任務 05',
    title: '冰封邊疆：冰巨星與冥王星之謎',
    targetId: 'pluto',
    reward: 320,
    desc: '航向太陽系最寒冷的外圍，掃描橫躺自轉的【天王星】、超音速狂風【海王星】，或軌道偏斜的矮行星【冥王星】（任選一顆完成掃描與探測）！',
    tip: '打開右上角時間快轉（3x 或 5x）可大幅縮短漫長的深空巡航時間；掃描冥王星後別忘了打開圖鑑看看它為什麼變成矮行星！',
    check: (state) =>
      (state.scannedBodies.has('uranus') && state.probedBodies.has('uranus')) ||
      (state.scannedBodies.has('neptune') && state.probedBodies.has('neptune')) ||
      (state.scannedBodies.has('pluto') && state.probedBodies.has('pluto')),
  },
  {
    id: 'm6_interstellar_comet',
    chapter: '任務 06',
    title: '星際攔截：捕捉外星系彗星冰塵',
    targetId: 'comet_3i',
    reward: 450,
    desc: '一顆來自外星系的訪客【3I/斥候星】正高速闖入太陽系！觀察它受陽光加熱長出的藍白離子尾，算準路徑接近它完成掃描，並發射「高速飛掠粒子採樣器」！',
    tip: '可使用鏡頭選單切換觀察彗星位置，算準它靠近內太陽系近日點時攔截！注意它的藍白色離子尾永遠指向「背離太陽」的方向！',
    check: (state) => state.scannedBodies.has('comet_3i') && state.probedBodies.has('comet_3i'),
  },
  {
    id: 'm7_galactic_neighbors',
    chapter: '銀河任務 07',
    title: '衝破太陽風層頂：探索銀河鄰近恆星與星雲',
    targetId: 'alpha_centauri',
    reward: 500,
    desc: '飛越冥王星外側的【太陽風層頂 Heliopause】（或點擊上方「🌌 銀河星區」曲速躍遷）進入銀河系！前往【南門二三合星】登陸系外行星比鄰星 b，或穿過【獵戶座創生星雲】收集氫氣！',
    tip: '在銀河局部星區中，南門二有 A、B 雙星與紅矮星比鄰星互相繞行；穿過粉紅色的獵戶座星雲還能免費快速補滿推進劑燃料！',
    check: (state) =>
      state.scannedBodies.has('alpha_centauri') ||
      state.scannedBodies.has('sirius') ||
      state.scannedBodies.has('orion_nebula'),
  },
  {
    id: 'm8_black_hole_horizon',
    chapter: '終極任務 08',
    title: '黑洞邊緣：蓋亞 BH1 極限重力彈弓與採樣',
    targetId: 'black_hole',
    reward: 800,
    desc: '在銀河星區航向【蓋亞 BH1 黑洞】！小心避開中心有去無回的「事件視界」，從發光吸積盤外圍掠過完成掃描、投放飛掠採樣器，並體驗震撼的黑洞重力彈弓！',
    tip: '打開【G 引力井網格】觀察黑洞把時空拉出多深的無底漏斗！千萬別撞進黑色的事件視界球心，從吸積盤側後方擦過即可獲得超狂免費加速！',
    check: (state) => state.scannedBodies.has('black_hole') && state.probedBodies.has('black_hole'),
  },
];

export const UPGRADE_DEFS = [
  {
    id: 'thruster',
    name: '氙離子向量推進器',
    en: 'Xenon Ion Thruster',
    icon: '🚀',
    maxLevel: 4,
    baseCost: 110,
    costStep: 90,
    desc: '提升噴射推力與比衝效率，同樣的變軌動作能節省更多燃料！',
    effectText: (lvl) => `推力 +${lvl * 22}% ／ 省油效率 +${lvl * 14}%`,
  },
  {
    id: 'fuelTank',
    name: '高容量低溫燃料艙＋太陽能輔助',
    en: 'Cryo Tank & Solar Trickle',
    icon: '🔋',
    maxLevel: 4,
    baseCost: 100,
    costStep: 85,
    desc: '增加最大推進劑儲量，並透過高效太陽能板在滑行時緩慢回充微量電漿燃料。',
    effectText: (lvl) => `燃料上限 ${100 + lvl * 35}% ／ 滑行微回充 Lv.${lvl}`,
  },
  {
    id: 'shield',
    name: '碳複合防熱盾與磁場護盾',
    en: 'Thermal & Magneto Shield',
    icon: '🛡️',
    maxLevel: 4,
    baseCost: 110,
    costStep: 90,
    desc: '大幅降低靠近太陽日冕的高溫損傷、抵抗太陽風暴輻射與小行星帶碎石擦撞！',
    effectText: (lvl) => `護盾強度 ${100 + lvl * 35}% ／ 耐熱抗暴 +${lvl * 20}%`,
  },
  {
    id: 'scanner',
    name: '深空高解析雷達陣列',
    en: 'Deep-Space Phased Radar',
    icon: '📡',
    maxLevel: 4,
    baseCost: 100,
    costStep: 85,
    desc: '擴大入軌掃描有效距離並加快科學數據解鎖速度，攔截高速彗星更容易！',
    effectText: (lvl) => `掃描圈範圍 +${lvl * 15}% ／ 掃描速度 +${lvl * 28}%`,
  },
];

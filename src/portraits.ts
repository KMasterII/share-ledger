// 以 80 × 80 为画布。轮廓和五官都按小尺寸头像绘制，外层容器负责圆形裁剪。
const ink = '#252134'
const path = (color: string, d: string) => `<path fill="${color}" d="${d}"/>`
const circle = (color: string, x: number, y: number, r: number) =>
  `<circle fill="${color}" cx="${x}" cy="${y}" r="${r}"/>`
const line = (color: string, width: number, d: string) =>
  `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`

const apricot = ['#ffcc9e', '#f69c71', '#ff9676'] as const
const cream = ['#ffdbb7', '#ffab87', '#ffa18c'] as const
const honey = ['#eaa071', '#bf6947', '#ed765c'] as const
const tan = ['#f5b281', '#da8058', '#fc8667'] as const

type Person = {
  background: string
  skin: readonly [string, string, string]
  back: string
  fringe: string
  shirt: string
  detail?: string
  eyes?: 'happy' | 'wink'
  smile?: 'laugh' | 'grin'
  inset?: number
}

function draw(p: Person): string {
  const [skin, shade, blush] = p.skin
  const shoulder = path(p.shirt, 'M5 81Q10 63 33 62Q40 73 47 62Q70 63 75 81Z')
  const neck = path(skin, 'M33 52H47V62Q40 73 33 62Z') + path(shade, 'M33 54H47V60L33 64Z')
  const head = path(skin, 'M18 35C18 8 62 8 62 35V41C62 53 51 60 40 60S18 53 18 41Z')
  const ears =
    circle(skin, 18, 41, 5.8) +
    circle(skin, 62, 41, 5.8) +
    circle(shade, 18, 41, 2.6) +
    circle(shade, 62, 41, 2.6)
  const eyes =
    (p.eyes ? line(ink, 2.7, 'M26 41Q29.5 35.5 33 41') : circle(ink, 29.5, 40, 2.4)) +
    (p.eyes === 'happy' ? line(ink, 2.7, 'M47 41Q50.5 35.5 54 41') : circle(ink, 50.5, 40, 2.4))
  const face =
    line(ink, 2, 'M26 33Q29 31 32 32M48 32Q51 31 54 33') +
    eyes +
    path(blush, 'M20 46a5 2.7 0 1 0 10 0a5 2.7 0 1 0-10 0M50 46a5 2.7 0 1 0 10 0a5 2.7 0 1 0-10 0') +
    line(shade, 1.8, 'M40 41L38.5 45H41')
  const mouth =
    p.smile === 'laugh'
      ? path('#792f37', 'M34 48Q40 50 46 48C45 57 35 57 34 48') +
        path('#fa716a', 'M36 53Q40 50 44 53Q40 57 36 53')
      : p.smile === 'grin'
        ? path('#fffef6', 'M32.5 48Q40 49.5 47.5 48C46 56 34 56 32.5 48')
        : line('#71362b', 2.3, 'M35 49Q40 54 45 49')
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" viewBox="0 0 80 80">
    ${circle(p.background, 40, 40, 40)}
    <g transform="translate(0 ${p.inset ?? 0})">${p.back}${shoulder}${neck}${ears}${head}${face}${mouth}${p.fringe}${p.detail ?? ''}</g>
  </svg>`
}

const glasses = (color: string) =>
  line(
    color,
    2.5,
    'M15 38L21 39M59 39L65 38M38 39Q40 37.5 42 39M21 40a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M42 40a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0',
  )
const hoodie = (color: string) =>
  path(color, 'M26 61C13 57 13 71 32 74L40 69ZM54 61C67 57 67 71 48 74L40 69Z') +
  line('#fff9ee', 2.3, 'M33 71V79M47 71V79')

const designs: Person[] = [
  // 短发，柠檬色发夹
  {
    background: '#b9dcff',
    skin: cream,
    shirt: '#3977e9',
    back: path(ink, 'M13 33C12 16 23 5 40 6C59 6 67 19 67 33Q66 52 73 56Q62 65 40 64Q15 64 7 56Q14 51 13 33'),
    fringe:
      path(ink, 'M13 39Q11 10 39 9T67 39Q58 34 51 21Q43 31 21 32Q17 45 23 58Q12 55 13 39') +
      path('#443d56', 'M21 24Q24 13 39 12Q27 16 28 21Z'),
    detail:
      line('#ffd960', 3.1, 'M55 19L61 23M53 23L59 27') +
      path('#fffef4', 'M32 61L40 68Q29 77 24 63ZM48 61L40 68Q51 77 56 63Z'),
  },
  // 圆框眼镜，珊瑚红连帽衫
  {
    background: '#ffd0b3',
    skin: apricot,
    shirt: '#e74f40',
    smile: 'laugh',
    back: path('#432d2d', 'M14 38Q8 4 43 8Q68 7 66 38Z'),
    fringe:
      path(
        '#432d2d',
        'M16 40Q10 29 14 20L8 15Q16 17 22 11Q39 -1 53 10Q69 11 64 39L61 37Q59 24 52 22C43 32 25 29 22 28Q19 32 19 40Z',
      ) + path('#674138', 'M20 20Q26 10 41 11L32 15L35 16Q27 16 20 20'),
    detail: glasses('#24283a') + hoodie('#ff7b53'),
  },
  // 高丸子头，金耳钉
  {
    background: '#acead0',
    skin: apricot,
    shirt: '#13866c',
    eyes: 'happy',
    smile: 'laugh',
    inset: 3,
    back:
      circle('#392735', 43, 8, 11) +
      path('#392735', 'M15 39Q8 7 39 8Q71 7 65 39Z') +
      line('#ffc935', 4.5, 'M32 11Q42 6 51 11'),
    fringe: path(
      '#392735',
      'M16 40C8 17 22 9 38 9S70 18 64 38Q65 48 60 51Q62 40 58 30Q44 28 35 19Q32 29 21 31Q19 38 21 50Q15 46 16 40',
    ),
    detail:
      circle('#ffca36', 15, 47, 3) +
      circle('#ffca36', 65, 47, 3) +
      line('#fffbe4', 3.7, 'M30 63Q40 77 50 63M14 73H25M55 73H66'),
  },
  // 侧分，头戴式耳机
  {
    background: '#d7cbff',
    skin: cream,
    shirt: '#6b51c9',
    back: path('#20263e', 'M14 39Q6 8 39 7T66 39Z'),
    fringe:
      path(
        '#20263e',
        'M16 38Q10 11 32 10Q66 -2 64 38L60 41L57 28Q51 26 48 20Q39 31 24 30L30 25Q27 27 22 28L20 39Z',
      ) + path('#3f4868', 'M19 23Q26 10 43 13Q31 14 19 23'),
    detail:
      line('#785ed7', 4.5, 'M11 39C9 -5 71 -5 69 39') +
      line('#fffafb', 10, 'M12 36V45M68 36V45') +
      line('#987aff', 4, 'M10 37V44M70 37V44') +
      hoodie('#9a82f8'),
  },
  // 小卷发，牛仔外套
  {
    background: '#ffe39c',
    skin: honey,
    shirt: '#ffd044',
    smile: 'grin',
    back: path('#382628', 'M14 39Q8 8 40 8Q72 8 66 39Z'),
    fringe:
      circle('#382628', 17, 28, 7) +
      circle('#382628', 21, 19, 9) +
      circle('#382628', 31, 16, 11) +
      circle('#382628', 42, 14, 10) +
      circle('#382628', 50, 19, 10) +
      circle('#382628', 60, 22, 9) +
      circle('#382628', 63, 30, 6) +
      circle('#382628', 37, 22, 8) +
      path('#654033', 'M16 20Q18 13 24 15Q25 9 34 10Q27 11 26 18Q20 16 16 20'),
    detail:
      path('#205480', 'M5 81Q8 65 30 62L34 81ZM75 81Q72 65 50 62L46 81Z') +
      path('#3976a3', 'M29 60L18 69L26 70L24 74L34 80ZM51 60L62 69L54 70L56 74L46 80Z'),
  },
  // 鬈长发，星星发饰
  {
    background: '#ffcade',
    skin: cream,
    shirt: '#db4378',
    smile: 'laugh',
    back: path(
      '#472738',
      'M11 40C15 24 12 7 39 7C63 4 65 24 69 38C78 48 68 55 77 61Q66 76 49 66H30Q9 74 4 62C12 57 1 53 11 40',
    ),
    fringe:
      path(
        '#472738',
        'M11 41Q12 7 39 7T68 42Q57 32 54 24C50 29 39 30 33 26Q41 25 43 21Q29 29 22 28C24 39 12 48 25 59Q7 57 11 41',
      ) + path('#714059', 'M20 25Q24 13 39 12Q30 14 20 25'),
    detail:
      path('#ffe485', 'M55 14L58 19L64 20L60 24L60 30L55 27L50 30L51 24L46 20L52 19Z') +
      circle('#fffdf3', 63, 47, 2.8) +
      path('#ff86aa', 'M28 62L40 68L52 62L40 76Z'),
  },
  // 细方框眼镜，绿色翻领衫
  {
    background: '#a6e7ed',
    skin: tan,
    shirt: '#006963',
    back: path('#172a33', 'M14 38Q7 9 39 10Q69 8 66 38Z'),
    fringe:
      path(
        '#172a33',
        'M15 38Q11 20 17 17Q18 12 10 8Q20 11 30 7Q45 1 53 11Q71 11 64 38L60 39Q59 24 52 20Q48 28 38 28L43 22Q34 28 23 25L19 39Z',
      ) + path('#335364', 'M21 16Q32 7 44 11Q34 10 21 16'),
    detail:
      line(
        '#213341',
        2.7,
        'M17 37H22V42Q22 47 29.5 47T37 42V36H22M63 37H58V42Q58 47 50.5 47T43 42V36H58M37 39H43',
      ) +
      path('#16a095', 'M31 60L40 68L31 74L24 63ZM49 60L40 68L49 74L56 63Z') +
      circle('#faf7de', 40, 75, 1.6),
  },
  // 渔夫帽，低双马尾
  {
    background: '#ffe1ad',
    skin: apricot,
    shirt: '#7660cf',
    eyes: 'wink',
    smile: 'laugh',
    inset: 1,
    back:
      path('#4e302c', 'M15 38Q10 11 40 11Q70 11 65 38Z') +
      path('#4e302c', 'M21 42Q4 54 12 70Q26 67 29 53ZM59 42Q76 54 68 70Q54 67 51 53Z'),
    fringe:
      path('#4e302c', 'M15 39L14 22H64L64 38Q59 35 55 26L36 30L38 25L26 31L26 26Q21 33 15 39') +
      path('#ed7636', 'M16 20L20 11Q40 1 60 11L64 20Z') +
      path('#ff9650', 'M9 28L16 19Q40 13 64 19L71 28Q40 23 9 28') +
      circle('#fff5dd', 49, 15, 4.8) +
      circle('#ffbb35', 49, 15, 2.4),
    detail: line('#fff6de', 3, 'M32 68V78M48 68V78'),
  },
  // 针织帽
  {
    background: '#c6e2ff',
    skin: honey,
    shirt: '#225c66',
    eyes: 'happy',
    smile: 'grin',
    inset: 2,
    back: path(ink, 'M13 38Q9 9 40 9Q71 9 67 38Z'),
    fringe:
      path(ink, 'M16 42Q12 23 15 20H65L64 40L57 29L44 26L42 30L37 26L26 28L21 30L20 41Z') +
      path('#ea5037', 'M14 25C14 -5 66 -5 66 25Z') +
      line('#c83d2b', 2, 'M36 5Q29 10 29 18M44 5Q51 10 51 18') +
      path('#ff7048', 'M11 26V19Q16 14 40 14T69 19V26Q40 22 11 26') +
      path('#fff0d3', 'M48 14H58V25H48Z'),
    detail: line('#60ac9d', 5, 'M27 63Q40 78 53 63'),
  },
  // 双丸子头，紫色高领
  {
    background: '#baf2ec',
    skin: cream,
    shirt: '#8b58cb',
    smile: 'grin',
    inset: 2,
    back:
      circle('#803e31', 19, 15, 11) +
      circle('#803e31', 61, 15, 11) +
      path('#803e31', 'M15 40Q6 6 40 6Q74 6 65 40Z') +
      line('#ffe898', 4, 'M13 25Q24 23 27 11M67 25Q56 23 53 11'),
    fringe:
      path('#803e31', 'M16 42Q13 12 40 9Q68 12 64 42L59 31L48 29L43 19L44 29L33 28L33 23L29 30L22 31Z') +
      line('#b96649', 3, 'M14 16Q14 11 19 10M58 10Q63 10 65 14'),
    detail: path('#b88af4', 'M27 60Q40 65 53 60V67Q40 74 27 67Z'),
  },
  // 棒球帽
  {
    background: '#b2d6fc',
    skin: tan,
    shirt: '#f2991e',
    smile: 'laugh',
    inset: 1,
    back: path('#26243a', 'M13 38Q7 7 40 7Q73 7 67 38Z'),
    fringe:
      path('#26243a', 'M15 42Q12 23 15 20H65L64 40L60 38L56 27L44 30L46 26L24 27L19 41Z') +
      path('#2e68d5', 'M13 26Q17 4 40 4Q63 4 66 26Z') +
      path('#144498', 'M6 28Q17 16 45 19Q61 19 66 26Q46 22 21 29Q11 32 6 28') +
      line('#fff', 3.2, 'M31 14L35 10L39 14'),
    detail: hoodie('#ffc548'),
  },
  // 齐刘海，背带裙
  {
    background: '#ffd3cb',
    skin: tan,
    shirt: '#fff7e8',
    back: path(ink, 'M11 64L13 32Q14 5 40 5Q66 5 67 32L69 64Z'),
    fringe:
      path(
        ink,
        'M15 37Q10 9 40 8Q69 9 65 37Q59 46 64 60Q57 56 56 31L49 30L46 23V30H26L23 40Q19 53 24 61Q16 58 15 37',
      ) + path('#47405b', 'M23 20Q26 11 41 10Q32 11 23 20'),
    detail:
      glasses('#763834') +
      line('#ef775b', 3, 'M16 68H24M64 68H56M10 74H24M70 74H56') +
      path('#2b8484', 'M21 82V65L29 63V72H51V63L59 65V82Z') +
      circle('#ffc650', 25, 74, 2) +
      circle('#ffc650', 55, 74, 2),
  },
]

const portraits = designs.map(draw)

/** 存储头像编号即可，所有图形均来自本地固定模板。 */
export function portrait(index: number): string {
  return portraits[Math.abs(Math.trunc(index)) % portraits.length] ?? portraits[0]
}

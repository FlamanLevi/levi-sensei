/**
 * Levi-Sensei English & STEM Platform
 * Elementary Mathematics (算数) Type Definitions & Curriculum Metadata
 * Based strictly on MEXT Course of Study for Elementary Mathematics (Grades 1-6)
 */

export type MathGrade = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';

export type MathLanguageMode = 'JA' | 'EN';

export type MathDomain = 
  | 'ALL'
  | 'NUMBERS_CALC'             // A: 数と計算 (Numbers and Calculations)
  | 'QUANTITIES_MEASUREMENT'   // B: 量と測定 (Quantities and Measurements)
  | 'GEOMETRIC_FIGURES'        // C: 図形 (Geometrical Figures)
  | 'MATHEMATICAL_RELATIONS';  // D: 数量関係 (Mathematical Relations)

export interface MathGradeMeta {
  grade: MathGrade;
  numericGrade: number;
  labelJa: string;
  labelEn: string;
  color: string;
  accentColor: string;
  badge: string;
  summaryJa: string;
  summaryEn: string;
}

export const MATH_GRADES: Record<MathGrade, MathGradeMeta> = {
  G1: {
    grade: 'G1',
    numericGrade: 1,
    labelJa: '小学1年生',
    labelEn: 'Grade 1',
    color: 'from-pink-500 to-rose-600',
    accentColor: 'rose',
    badge: '小1',
    summaryJa: 'くり上がり・くり下がりの計算、100までの数、3つの数の計算、時計の読み方、かたち',
    summaryEn: 'Addition/subtraction within 20, numbers to 100, 3-number sums, clock time, basic shapes'
  },
  G2: {
    grade: 'G2',
    numericGrade: 2,
    labelJa: '小学2年生',
    labelEn: 'Grade 2',
    color: 'from-amber-500 to-orange-600',
    accentColor: 'amber',
    badge: '小2',
    summaryJa: 'かけ算九九と決まり、2けたの筆算、1000までの数、時計(5分刻み)、長さ(m/cm/mm)・かさ(L/dL/mL)',
    summaryEn: 'Ku-ku multiplication & rules, 2-digit column math, 5-min clocks, metric units, 2D shapes'
  },
  G3: {
    grade: 'G3',
    numericGrade: 3,
    labelJa: '小学3年生',
    labelEn: 'Grade 3',
    color: 'from-emerald-500 to-teal-600',
    accentColor: 'emerald',
    badge: '小3',
    summaryJa: 'わり算・あまり、小数・分数、□を使った式、重さ(g/kg/t)・距離、二等辺三角形・正三角形・円',
    summaryEn: 'Division & remainders, decimals/fractions, □ equations, weight/distance, triangles & circles'
  },
  G4: {
    grade: 'G4',
    numericGrade: 4,
    labelJa: '小学4年生',
    labelEn: 'Grade 4',
    color: 'from-sky-500 to-blue-600',
    accentColor: 'sky',
    badge: '小4',
    summaryJa: '2けたのわり算、四則混合、四捨五入、面積(長方形・正方形)、角度、直方体・立方体',
    summaryEn: '2-digit division, order of operations, rounding, area, angles, quadrilaterals & 3D boxes'
  },
  G5: {
    grade: 'G5',
    numericGrade: 5,
    labelJa: '小学5年生',
    labelEn: 'Grade 5',
    color: 'from-indigo-500 to-violet-600',
    accentColor: 'indigo',
    badge: '小5',
    summaryJa: '公約数・公倍数、通分・分数加減、小数乗除、面積・体積、内角の和、角柱・円柱、平均・割合(%)',
    summaryEn: 'GCD/LCM, fractions, decimal ×/÷, area & volume, polygon angles, prisms, average & %'
  },
  G6: {
    grade: 'G6',
    numericGrade: 6,
    labelJa: '小学6年生',
    labelEn: 'Grade 6',
    color: 'from-purple-500 to-fuchsia-600',
    accentColor: 'purple',
    badge: '小6',
    summaryJa: '分数の乗除、円の面積、速さ、文字と式(x)、比と比例・反比例、データの調べ方、対称性、場合の数',
    summaryEn: 'Fraction ×/÷, circle area, speed, x equations, ratio & proportion, data stats, symmetry'
  }
};

export interface MathDomainMeta {
  domain: MathDomain;
  mextLetter: string;
  nameJa: string;
  nameEn: string;
  descriptionJa: string;
  descriptionEn: string;
  iconName: string;
}

export const MATH_DOMAINS: Record<MathDomain, MathDomainMeta> = {
  ALL: {
    domain: 'ALL',
    mextLetter: '★',
    nameJa: '全領域ミックス',
    nameEn: 'All Domains Mixed',
    descriptionJa: '4領域すべてからバランスよく出題',
    descriptionEn: 'Balanced mix from all 4 curriculum domains',
    iconName: 'LayoutGrid'
  },
  NUMBERS_CALC: {
    domain: 'NUMBERS_CALC',
    mextLetter: 'A',
    nameJa: '数と計算',
    nameEn: 'Numbers & Calculations',
    descriptionJa: '整数の計算、小数、分数、四則計算のきまり',
    descriptionEn: 'Whole numbers, decimals, fractions, and calculation properties',
    iconName: 'Calculator'
  },
  QUANTITIES_MEASUREMENT: {
    domain: 'QUANTITIES_MEASUREMENT',
    mextLetter: 'B',
    nameJa: '量と測定',
    nameEn: 'Quantities & Measurements',
    descriptionJa: '単位換算、時間、面積、体積、速さ、メートル法',
    descriptionEn: 'Units, clock time, area, volume, speed, and metric system',
    iconName: 'Ruler'
  },
  GEOMETRIC_FIGURES: {
    domain: 'GEOMETRIC_FIGURES',
    mextLetter: 'C',
    nameJa: '図形',
    nameEn: 'Geometrical Figures',
    descriptionJa: '三角形・四角形、円、立体図形、合同、対称性',
    descriptionEn: 'Triangles, quadrilaterals, circles, 3D solids, congruence, symmetry',
    iconName: 'Shapes'
  },
  MATHEMATICAL_RELATIONS: {
    domain: 'MATHEMATICAL_RELATIONS',
    mextLetter: 'D',
    nameJa: '数量関係',
    nameEn: 'Mathematical Relations',
    descriptionJa: '文字や記号の式、比例・反比例、割合(%)、場合の数、平均',
    descriptionEn: 'Expressions with symbols/letters, proportion, percentages, combinations',
    iconName: 'TrendingUp'
  }
};

export interface MathGeneratorOptions {
  grade: MathGrade;
  domain?: MathDomain;
  topicId?: string;
  questionCount: number;
  timeLimitMs?: number;
  language?: MathLanguageMode;
}

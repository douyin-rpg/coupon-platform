/**
 * 银行卡号识别：BIN（前 6-8 位）匹配发卡行 + Luhn 校验
 * 数据源：public/data/bank-bins.json（1697 条 BIN / 275 家银行，含城商行、农商行、村镇银行）
 */
export interface BankInfo {
  code: string;
  name: string;
  short: string;
  type: string;
  cardType?: 'DC' | 'CC';
  cardLength?: number;
}

interface BankData {
  bins: Record<string, [string, string, number]>;
  banks: Record<string, { name: string; short: string; type: string }>;
}

let cache: BankData | null = null;
let loading: Promise<BankData> | null = null;

export async function loadBankData(): Promise<BankData> {
  if (cache) return cache;
  if (!loading) {
    loading = fetch('/data/bank-bins.json', { cache: 'force-cache' })
      .then((res) => res.json())
      .then((data: BankData) => {
        cache = data;
        return data;
      });
  }
  return loading;
}

const TYPE_ORDER = ['国有银行', '股份制银行', '城商行', '农商行', '村镇银行', '其他银行'];

/** 银行列表（按类型分组，供手动选择） */
export function listBanks(data: BankData): { type: string; banks: { code: string; name: string; short: string }[] }[] {
  const groups: Record<string, { code: string; name: string; short: string }[]> = {};
  Object.entries(data.banks).forEach(([code, bank]) => {
    groups[bank.type] = groups[bank.type] ?? [];
    groups[bank.type].push({ code, name: bank.name, short: bank.short });
  });
  return TYPE_ORDER.filter((type) => groups[type]?.length).map((type) => ({
    type,
    banks: groups[type].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
  }));
}

/** 输入卡号（纯数字）识别发卡行：优先匹配更长前缀 */
export function detectBank(cardNumber: string, data: BankData): BankInfo | null {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 3) return null;
  for (let len = Math.min(8, digits.length); len >= 3; len -= 1) {
    const prefix = digits.slice(0, len);
    const hit = data.bins[prefix];
    if (hit) {
      const [code, cardType] = hit;
      const bank = data.banks[code];
      if (!bank) continue;
      return { code, name: bank.name, short: bank.short, type: bank.type, cardType: cardType === 'CC' ? 'CC' : 'DC', cardLength: hit[2] };
    }
  }
  return null;
}

/** 按银行名反查（已绑定账户展示用） */
export function findBankByName(name: string | null | undefined, data: BankData): BankInfo | null {
  if (!name) return null;
  const hit = Object.entries(data.banks).find(([, bank]) => bank.name === name || bank.name.includes(name) || name.includes(bank.name));
  if (!hit) return null;
  return { code: hit[0], name: hit[1].name, short: hit[1].short, type: hit[1].type };
}

/** Luhn 校验 */
export function luhnValid(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** 每 4 位加空格 */
export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

const BANK_COLORS: Record<string, string> = {
  ICBC: '#C7000B', ABC: '#0F7B3D', BOC: '#B01F24', CCB: '#005BAC', COMM: '#004B8D',
  PSBC: '#007A33', CMB: '#C7000B', SPDB: '#0068B7', CITIC: '#D7000F', CEB: '#6C2C8F',
  CMBC: '#004B8D', CIB: '#1B5E20', GDB: '#C7000B', PAB: '#F57C00', HXB: '#C7000B',
  CZB: '#B01F24', BOB: '#005BAC', BOS: '#004B8D', NJCB: '#C7000B', HZCB: '#0F7B3D',
};

const FALLBACK_COLORS = ['#1966FF', '#0F7B3D', '#B01F24', '#005BAC', '#6C2C8F', '#007A33', '#C77700', '#0B7F8C'];

/** 银行品牌色 */
export function bankColor(code?: string | null, name?: string | null): string {
  if (code && BANK_COLORS[code]) return BANK_COLORS[code];
  const key = code || name || '';
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}


/** 前端展示统一掩码：仅保留前四位与后四位 */
export function maskCardNumber(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length <= 8) return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
  return `${digits.slice(0, 4)} **** **** ${digits.slice(-4)}`;
}

/** 若后端已返回掩码则直接规范化展示，否则补掩码 */
export function displayCardNumber(raw: string | null | undefined): string {
  if (!raw) return "—";
  if (raw.includes("*")) return raw.replace(/\s+/g, " ").trim();
  return maskCardNumber(raw);
}

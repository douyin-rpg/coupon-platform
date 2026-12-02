import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";
import { verifyAuth } from "@/lib/auth";
import bcrypt from "bcryptjs";

// 绑定收款账户
/** Luhn 校验（银联卡号校验位） */
function luhnValid(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, "");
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

export async function POST(request: NextRequest) {
  const userId = await verifyAuth(request);
  if (!userId) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const supabase = getSupabaseClient();

  // 检查是否已绑定
  const { data: user } = await supabase
    .from("users")
    .select("bank_bound, verify_status, payment_password_hash")
    .eq("id", userId)
    .single();

  if (!user) {
    return NextResponse.json({ error: "用户不存在" }, { status: 404 });
  }

  if (user.bank_bound) {
    return NextResponse.json({ error: "已绑定收款账户，不可自行更改，如需修改请联系客服" }, { status: 400 });
  }

  if (user.verify_status !== "verified") {
    return NextResponse.json({ error: "请先完成实名认证" }, { status: 400 });
  }

  const body = await request.json();
  const { bank_account_name, bank_card_number, bank_name, payment_password } = body;

  if (!bank_account_name || !bank_card_number || !bank_name) {
    return NextResponse.json({ error: "请填写完整的收款账户信息" }, { status: 400 });
  }

  // 验证支付密码
  if (!payment_password) {
    return NextResponse.json({ error: "请输入支付密码" }, { status: 400 });
  }

  if (!user.payment_password_hash) {
    return NextResponse.json({ error: "请先设置支付密码" }, { status: 400 });
  }

  const validPassword = await bcrypt.compare(payment_password, user.payment_password_hash);
  if (!validPassword) {
    return NextResponse.json({ error: "支付密码错误" }, { status: 400 });
  }

  // 校验银行卡号（16-19 位数字 + Luhn 校验）
  if (!/^\d{16,19}$/.test(bank_card_number)) {
    return NextResponse.json({ error: "银行卡号格式不正确" }, { status: 400 });
  }
  if (!luhnValid(bank_card_number)) {
    return NextResponse.json({ error: "银行卡号校验未通过，请核对后重试" }, { status: 400 });
  }

  // 校验持卡人姓名与开户行
  if (!/^[\u4e00-\u9fa5A-Za-z·\s]{2,20}$/.test(String(bank_account_name).trim())) {
    return NextResponse.json({ error: "持卡人姓名格式不正确" }, { status: 400 });
  }
  if (String(bank_name).trim().length < 2 || String(bank_name).trim().length > 50) {
    return NextResponse.json({ error: "开户银行名称不正确" }, { status: 400 });
  }

  const { error } = await supabase
    .from("users")
    .update({
      bank_account_name,
      bank_card_number,
      bank_name,
      bank_bound: true,
    })
    .eq("id", userId);

  if (error) {
    return NextResponse.json({ error: "绑定失败，请重试" }, { status: 500 });
  }

  return NextResponse.json({ success: true, message: "收款账户绑定成功" });
}

// 获取收款账户信息
export async function GET(request: NextRequest) {
  const userId = await verifyAuth(request);
  if (!userId) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const supabase = getSupabaseClient();
  const { data: user } = await supabase
    .from("users")
    .select("bank_bound, bank_account_name, bank_card_number, bank_name, verify_status")
    .eq("id", userId)
    .single();

  if (!user) {
    return NextResponse.json({ error: "用户不存在" }, { status: 404 });
  }

  return NextResponse.json({
    bankBound: user.bank_bound || false,
    bankAccountName: user.bank_account_name,
    bankCardNumber: user.bank_card_number
      ? user.bank_card_number.slice(0, 4) + " **** **** " + user.bank_card_number.slice(-4)
      : null,
    bankName: user.bank_name,
    isVerified: user.verify_status === "verified",
  });
}

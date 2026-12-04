import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";
import { verifyAdminAuth } from "@/lib/auth";
import { resolvePrivateUrl } from "@/lib/private-storage";

// 获取所有用户列表
export async function GET(request: NextRequest) {
	try {
		const isAdmin = await verifyAdminAuth(request);
		if (!isAdmin) {
			return NextResponse.json({ error: "未授权" }, { status: 401 });
		}

		const supabase = getSupabaseClient();
		const { searchParams } = request.nextUrl;
		const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
		const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") || "50")));
		const sortParam = searchParams.get("sort") || "created_at";
		const sort = ["created_at", "balance", "last_login_at", "credit_score"].includes(sortParam) ? sortParam : "created_at";
		const order = searchParams.get("order") === "asc" ? "asc" : "desc";
		const search = (searchParams.get("search") || "").trim().slice(0, 50);
		const from = (page - 1) * pageSize;
		let query = supabase
			.from("users")
			.select("id, username, real_name, balance, verify_status, bank_bound, bank_account_name, bank_card_number, bank_name, payment_password_set, credit_score, login_frozen, funds_frozen, register_ip, last_login_ip, last_login_at, is_online, created_at, password_hash, payment_password_hash, id_card, id_card_name, id_card_front, id_card_back", { count: "exact" });
		if (search) {
			query = query.ilike("username", `%${search}%`);
		}
		const { data: users, error, count } = await query
			.order(sort, { ascending: order === "asc" })
			.range(from, from + pageSize - 1);

		if (error) {
			return NextResponse.json({ error: "获取用户列表失败" }, { status: 500 });
		}

		// 返回用户列表，密码字段转为布尔值（不暴露哈希），在线状态基于 last_login_at 判断
		const now = new Date();
		const safeUsers = (users || []).map((u: Record<string, unknown>) => {
			const lastLoginAt = u.last_login_at ? new Date(u.last_login_at as string) : null;
			// 10分钟内有活动视为在线
			const isOnline = lastLoginAt ? (now.getTime() - lastLoginAt.getTime()) < 10 * 60 * 1000 : false;
			return {
				...u,
				is_online: isOnline,
				has_password: !!u.password_hash,
				has_payment_password: !!(u.payment_password_hash || u.payment_password_set),
				password_hash: undefined,
				payment_password_hash: undefined,
			};
		});

		// 身份证照片：数据库里存的是私有 bucket key，这里换成临时签名 URL（12 小时）
		const usersWithIdCardUrls = await Promise.all(
			safeUsers.map(async (u) => {
				const raw = u as Record<string, unknown>;
				const frontKey = typeof raw.id_card_front === "string" ? raw.id_card_front : "";
				const backKey = typeof raw.id_card_back === "string" ? raw.id_card_back : "";
				return {
					...u,
					id_card_front_url: frontKey ? await resolvePrivateUrl(frontKey, 12 * 60 * 60) : null,
					id_card_back_url: backKey ? await resolvePrivateUrl(backKey, 12 * 60 * 60) : null,
				};
			}),
		);

		return NextResponse.json({ users: usersWithIdCardUrls, total: count || 0, page, pageSize, sort, order, search });
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : "获取用户列表失败";
		return NextResponse.json({ error: message }, { status: 500 });
	}
}

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";
import { resolvePrivateUrl } from "@/lib/private-storage";
import { verifyAdminAuth, invalidateUserAuthCache } from "@/lib/auth";
import bcrypt from "bcryptjs";

// 获取单个用户详情
export async function GET(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> }
) {
	try {
		const isAdmin = await verifyAdminAuth(request);
		if (!isAdmin) {
			return NextResponse.json({ error: "未授权" }, { status: 401 });
		}

		const { id } = await params;
		const supabase = getSupabaseClient();
		const { data: user, error } = await supabase
			.from("users")
			.select("id, username, real_name, balance, verify_status, verify_rejected_reason, id_card_name, id_card, id_card_front, id_card_back, bank_bound, bank_account_name, bank_card_number, bank_name, payment_password_set, credit_score, last_login_at, created_at")
			.eq("id", id)
			.single();

		if (error || !user) {
			return NextResponse.json({ error: "用户不存在" }, { status: 404 });
		}

		// 基于 last_login_at 判断在线状态（10分钟内视为在线）
		const now = new Date();
		const lastLoginAt = user.last_login_at ? new Date(user.last_login_at) : null;
		const isOnline = lastLoginAt ? (now.getTime() - lastLoginAt.getTime()) < 10 * 60 * 1000 : false;

		// 身份证照片：私有 bucket → 短期签名 URL（替换原始 key，避免 key 暴露）
		const idCardFront = user.id_card_front ? await resolvePrivateUrl(user.id_card_front as string, 12 * 60 * 60) : null;
		const idCardBack = user.id_card_back ? await resolvePrivateUrl(user.id_card_back as string, 12 * 60 * 60) : null;

		return NextResponse.json({
			user: {
				...user,
				id_card_front: idCardFront,
				id_card_back: idCardBack,
				is_online: isOnline,
			},
		});
	} catch {
		return NextResponse.json({ error: "服务器错误" }, { status: 500 });
	}
}

// 管理员操作用户
export async function PATCH(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> }
) {
	try {
		const isAdmin = await verifyAdminAuth(request);
		if (!isAdmin) {
			return NextResponse.json({ error: "未授权" }, { status: 401 });
		}

		const { id } = await params;
		const body = await request.json();
		const { action, note } = body;

		const supabase = getSupabaseClient();

		// 获取用户当前信息
		const { data: user, error: userError } = await supabase
			.from("users")
			.select("id, balance, verify_status, bank_name")
			.eq("id", id)
			.single();

		if (userError || !user) {
			return NextResponse.json({ error: "用户不存在" }, { status: 404 });
		}

		if (action === "reset_login_password") {
			const new_password = body.newPassword || body.new_password;
			if (!new_password || new_password.length < 6) {
				return NextResponse.json({ error: "密码至少6位" }, { status: 400 });
			}
			const hashed = await bcrypt.hash(new_password, 10);
			const { error } = await supabase
				.from("users")
				.update({ password_hash: hashed })
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "重置失败" }, { status: 500 });
			}
			return NextResponse.json({ success: true, message: "登录密码已重置" });
		}

		if (action === "reset_payment_password") {
			const new_password = body.newPaymentPassword || body.new_password;
			if (!new_password || new_password.length < 6) {
				return NextResponse.json({ error: "密码至少6位" }, { status: 400 });
			}
			const hashed = await bcrypt.hash(new_password, 10);
			const { error } = await supabase
				.from("users")
				.update({ payment_password_hash: hashed, payment_password_set: true })
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "重置失败" }, { status: 500 });
			}
			return NextResponse.json({ success: true, message: "支付密码已重置" });
		}

		if (action === "add_balance") {
			const { amount, recharge_type } = body;
			const addAmount = parseFloat(amount);
			if (isNaN(addAmount) || addAmount <= 0) {
				return NextResponse.json({ error: "金额必须大于0" }, { status: 400 });
			}
			const newBalance = (parseFloat(user.balance) + addAmount).toFixed(2);
			const { error } = await supabase
				.from("users")
				.update({ balance: newBalance })
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "充值失败" }, { status: 500 });
			}
			const txnNo = `TXN` + new Date().toISOString().slice(0,10).replace(/-/g,"") + "-" + Math.random().toString(36).substring(2, 8).toUpperCase();
			// 记录交易明细
			const { error: txnError } = await supabase.from("transaction_logs").insert({
				user_id: id,
				type: "admin_deposit",
				amount: addAmount,
				balance_after: parseFloat(newBalance),
				description: recharge_type ? `充值(${recharge_type}) ${addAmount.toFixed(2)}元` : `充值 ${addAmount.toFixed(2)}元`,
				transaction_no: txnNo,
				reference_type: recharge_type || "admin",
			});
			if (txnError) {
				console.error("交易记录插入失败:", txnError);
			}
			return NextResponse.json({ success: true, message: `已充值 ${addAmount} 元`, newBalance });
		}

		if (action === "deduct_balance") {
			const { amount } = body;
			const deductAmount = parseFloat(amount);
			if (isNaN(deductAmount) || deductAmount <= 0) {
				return NextResponse.json({ error: "金额必须大于0" }, { status: 400 });
			}
			const currentBalance = parseFloat(user.balance);
			if (deductAmount > currentBalance) {
				return NextResponse.json({ error: "余额不足，无法扣款" }, { status: 400 });
			}
			const newBalance = (currentBalance - deductAmount).toFixed(2);
			const { error } = await supabase
				.from("users")
				.update({ balance: newBalance })
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "扣款失败" }, { status: 500 });
			}
			// 记录交易明细
			const { error: txnError } = await supabase.from("transaction_logs").insert({
				user_id: id,
				type: "admin_deduct",
				amount: -deductAmount,
				balance_after: parseFloat(newBalance),
				description: note || `扣款 ${deductAmount.toFixed(2)}元`,
				transaction_no: `TXN` + new Date().toISOString().slice(0,10).replace(/-/g,"") + "-" + Math.random().toString(36).substring(2, 8).toUpperCase(),
				reference_type: "admin",
			});
			if (txnError) {
				console.error("交易记录插入失败:", txnError);
			}
			return NextResponse.json({ success: true, message: `已扣款 ${deductAmount} 元`, newBalance });
		}

		// 管理员修改用户实名信息
		if (action === "update_verify") {
			const { id_card_name, id_card } = body;
			const updateData: Record<string, unknown> = {};
			if (id_card_name !== undefined) updateData.id_card_name = id_card_name;
			if (id_card !== undefined) updateData.id_card = id_card;
			const { error } = await supabase
				.from("users")
				.update(updateData)
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "修改失败" }, { status: 500 });
			}
			return NextResponse.json({ success: true, message: "实名信息已修改" });
		}

		// 管理员删除用户实名信息
		if (action === "delete_verify") {
			const { error } = await supabase
				.from("users")
				.update({
					verify_status: "unverified",
					id_card_name: null,
					id_card: null,
					id_card_front: null,
					id_card_back: null,
					verify_rejected_reason: null,
				})
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "删除失败" }, { status: 500 });
			}
			return NextResponse.json({ success: true, message: "实名信息已删除" });
		}

		// 管理员修改用户收款账户
		if (action === "update_bank") {
			const { bank_account_name, bank_card_number, bank_name } = body;
			const updateData: Record<string, unknown> = {};
			if (bank_account_name !== undefined) updateData.bank_account_name = bank_account_name;
			if (bank_card_number !== undefined) {
				updateData.bank_card_number = bank_card_number;
				
			}
			if (bank_name !== undefined) updateData.bank_name = bank_name;
			if (bank_account_name || bank_card_number || bank_name) {
				updateData.bank_bound = true;
			}
			const { error } = await supabase
				.from("users")
				.update(updateData)
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "修改失败" }, { status: 500 });
			}
			return NextResponse.json({ success: true, message: "收款账户已修改" });
		}

		// 管理员删除用户收款账户
		if (action === "delete_bank") {
			const { error } = await supabase
				.from("users")
				.update({
					bank_bound: false,
					bank_account_name: null,
					bank_card_number: null,
					bank_name: null,
				})
				.eq("id", id);
			if (error) {
				return NextResponse.json({ error: "删除失败" }, { status: 500 });
			}
			return NextResponse.json({ success: true, message: "收款账户已删除" });
		}

		// 管理员修改信用分
			if (action === "update_credit_score") {
				const { credit_score } = body;
				const score = parseInt(credit_score);
				if (isNaN(score) || score < 0 || score > 1000) {
					return NextResponse.json({ error: "信用分范围0-1000" }, { status: 400 });
				}
				const { error } = await supabase
					.from("users")
					.update({ credit_score: score })
					.eq("id", id);
				if (error) {
					return NextResponse.json({ error: "修改失败" }, { status: 500 });
				}
				return NextResponse.json({ success: true, message: `信用分已更新为 ${score}` });
			}

			// 冻结/解冻登录
			if (action === "toggle_login_freeze") {
				const { login_frozen } = body;
				const { error } = await supabase
					.from("users")
					.update({ login_frozen: !!login_frozen })
					.eq("id", id);
				if (!error) invalidateUserAuthCache(id);
				if (error) {
					return NextResponse.json({ error: "操作失败" }, { status: 500 });
				}
				return NextResponse.json({ success: true, message: login_frozen ? "已冻结登录" : "已解冻登录" });
			}

			// 冻结/解冻资金
			if (action === "toggle_funds_freeze") {
				const { funds_frozen } = body;
				const { error } = await supabase
					.from("users")
					.update({ funds_frozen: !!funds_frozen })
					.eq("id", id);
				if (error) {
					return NextResponse.json({ error: "操作失败" }, { status: 500 });
				}
				return NextResponse.json({ success: true, message: funds_frozen ? "已冻结资金" : "已解冻资金" });
			}

			return NextResponse.json({ error: "未知操作" }, { status: 400 });
	} catch {
		return NextResponse.json({ error: "服务器错误" }, { status: 500 });
	}
}

// 删除用户（连同订单、资金、客服等关联数据）
export async function DELETE(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> }
) {
	try {
		const isAdmin = await verifyAdminAuth(request);
		if (!isAdmin) {
			return NextResponse.json({ error: "未授权" }, { status: 401 });
		}

		const { id } = await params;
		const body = await request.json().catch(() => ({}));
		const confirmUsername = typeof body?.confirmUsername === "string" ? body.confirmUsername.trim() : "";

		const supabase = getSupabaseClient();
		const { data: user, error: userError } = await supabase
			.from("users")
			.select("id, username, role, id_card_front, id_card_back")
			.eq("id", id)
			.single();

		if (userError || !user) {
			return NextResponse.json({ error: "用户不存在" }, { status: 404 });
		}
		if (user.role === "admin") {
			return NextResponse.json({ error: "不能删除管理员账号" }, { status: 400 });
		}
		if (confirmUsername !== user.username) {
			return NextResponse.json({ error: "请输入正确的用户名以确认删除" }, { status: 400 });
		}

		// 按依赖顺序删除关联数据（表不存在时忽略，避免历史库差异导致失败）
		const tables = [
			"chat_conversations",
			"redemption_requests",
			"user_coupons",
			"withdrawals",
			"transaction_logs",
			"cart_items",
			"addresses",
			"red_packets",
		];
		for (const table of tables) {
			const { error } = await supabase.from(table).delete().eq("user_id", id);
			if (error && !/does not exist|relation/i.test(error.message)) {
				return NextResponse.json({ error: `删除 ${table} 失败：${error.message}` }, { status: 500 });
			}
		}

		// 注册码使用记录解除关联
		await supabase.from("registration_codes").update({ used_by: null }).eq("used_by", id);

		// 清理头像配置
		await supabase.from("system_settings").delete().eq("key", `user_avatar:${id}`);

		// 尽力清理对象存储里的证件照/头像（失败不影响数据删除）
		try {
			const { getSupabaseAdminClient } = await import("@/storage/database/supabase-client");
			const admin = getSupabaseAdminClient();
			const removeValue = async (value: unknown, defaultBucket: string) => {
				if (typeof value !== "string" || !value.trim()) return;
				const raw = value.trim();
				const urlMatch = raw.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/);
				if (urlMatch) {
					const bucket = urlMatch[1];
					const path = decodeURIComponent(urlMatch[2]);
					await admin.storage.from(bucket).remove([path]);
				} else if (raw.startsWith("id-card/")) {
					await admin.storage.from("uploads-private").remove([raw]);
				} else {
					void defaultBucket;
				}
			};
			await removeValue(user.id_card_front, "uploads-private");
			await removeValue(user.id_card_back, "uploads-private");
			const { data: files } = await admin.storage.from("uploads").list(`avatars/${id}`);
			if (files && files.length > 0) {
				await admin.storage.from("uploads").remove(files.map((f) => `avatars/${id}/${f.name}`));
			}
		} catch {
			// 存储清理失败不阻塞
		}

		const { error: deleteError } = await supabase.from("users").delete().eq("id", id);
		if (deleteError) {
			return NextResponse.json({ error: `删除用户失败：${deleteError.message}` }, { status: 500 });
		}

		return NextResponse.json({ success: true, message: "用户已删除" });
	} catch (err) {
		const message = err instanceof Error ? err.message : "删除用户失败";
		return NextResponse.json({ error: message }, { status: 500 });
	}
}


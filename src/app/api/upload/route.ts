import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { uploadPrivateFile } from "@/lib/private-storage";

/**
 * 用户上传（实名身份证 / 聊天图片 / 头像等敏感文件）
 * - 存入私有 bucket `uploads-private`
 * - 响应同时返回 storage key（入库用）与 1 小时签名 URL（预览用）
 * - 数据库只应保存 key，展示时由服务端换取签名 URL
 */
export async function POST(request: NextRequest) {
  const userId = await verifyAuth(request);
  if (!userId) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const purposeRaw = String(formData.get("purpose") || "chat");
    const purpose = ["id-card", "chat", "avatar"].includes(purposeRaw) ? purposeRaw : "chat";

    if (!file) {
      return NextResponse.json({ error: "请选择文件" }, { status: 400 });
    }

    // 限制文件大小 5MB
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "文件大小不能超过5MB" }, { status: 400 });
    }

    // 限制文件类型
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: "仅支持JPG/PNG/WEBP格式" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const allowedExts = ["jpg", "jpeg", "png", "webp"];
    if (!allowedExts.includes(ext)) {
      return NextResponse.json({ error: "不支持的文件格式" }, { status: 400 });
    }

    const key = `${purpose}/${userId}/${Date.now()}.${ext}`;
    const { key: storageKey, signedUrl } = await uploadPrivateFile(buffer, file.type, key);

    return NextResponse.json({ success: true, key: storageKey, url: signedUrl });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "上传失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

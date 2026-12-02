import { NextRequest, NextResponse } from 'next/server';
import { S3Storage } from 'coze-coding-dev-sdk';
import { verifyAdminAuth } from '@/lib/auth';

// 注意：该路由当前在全仓库无任何调用方（属遗留/死路由）。这里保留但收紧为“仅管理员可调用”，
// 避免匿名用户为任意对象生成预签名 URL；若确认无业务需要，可直接删除本目录。
// key 只允许受控目录前缀，且拒绝路径穿越，防止越权读取其它私有对象。

/** 允许生成预签名 URL 的 key 前缀白名单（如需支持其它业务目录，在此处显式扩展） */
const ALLOWED_KEY_PREFIXES = ['uploads/', 'admin/'];

const KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/;
const MAX_KEY_LENGTH = 512;

function isValidObjectKey(key: string): boolean {
  if (!key || key.length > MAX_KEY_LENGTH) return false;
  // 拒绝路径穿越与任意协议/绝对路径
  if (key.includes('..') || key.includes('\\') || key.startsWith('/')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(key)) return false; // 形如 http: / file: 等
  if (key.includes('//')) return false;
  if (!KEY_PATTERN.test(key)) return false;
  return ALLOWED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function getStorage(): S3Storage {
  if (!process.env.COZE_BUCKET_ENDPOINT_URL || !process.env.COZE_BUCKET_NAME) {
    throw new Error('[file-url] 缺少 COZE_BUCKET_ENDPOINT_URL / COZE_BUCKET_NAME 配置');
  }
  return new S3Storage({
    endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
    accessKey: '',
    secretKey: '',
    bucketName: process.env.COZE_BUCKET_NAME,
    region: 'cn-beijing',
  });
}

export async function GET(request: NextRequest) {
  try {
    // 仅管理员可生成对象存储预签名 URL
    const isAdmin = await verifyAdminAuth(request);
    if (!isAdmin) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const key = request.nextUrl.searchParams.get('key') || '';
    if (!key) {
      return NextResponse.json({ error: '缺少key参数' }, { status: 400 });
    }
    if (!isValidObjectKey(key)) {
      return NextResponse.json({ error: '非法的key参数' }, { status: 400 });
    }

    const url = await getStorage().generatePresignedUrl({
      key,
      expireTime: 300, // 缩短为 5 分钟有效
    });
    return NextResponse.json({ url });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '生成URL失败';
    console.error('[file-url] 生成预签名 URL 失败:', message);
    return NextResponse.json({ error: '生成URL失败' }, { status: 500 });
  }
}

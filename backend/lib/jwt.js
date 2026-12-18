const jwt = require('jsonwebtoken');

// 安全审计发现（2026-12-15）：此前 JWT_SECRET 未配置时静默使用硬编码弱密钥，源码泄露即可伪造管理员 token。
// 现在：生产启动（NODE_ENV=production）没配 JWT_SECRET 直接拒绝启动；开发环境用兜底值但大声警告。
const DEFAULT_SECRET = 'rtfdgfdrewtycgd';
const secret = process.env.JWT_SECRET || DEFAULT_SECRET;
if (secret === DEFAULT_SECRET) {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('[安全] 生产环境必须在 .env 配置 JWT_SECRET，拒绝使用默认弱密钥启动');
    }
    console.warn('[安全警告] 未配置 JWT_SECRET，正在使用代码内置的默认弱密钥——仅限本地开发，部署前务必在 .env 配置');
}

// 生成 token
// name  登录名（payload.id，兼容旧逻辑）
// uid   users.id（新逻辑统一用 uid 定位用户）
// role  0 普通用户 / 1 管理员
exports.generateToken = function (name, uid = 0, role = 0) {
    let payload = { id: name, uid: uid, role: role, time: new Date() };// 生成 token 时的时间戳
    let token = jwt.sign(payload, secret, { expiresIn: 60 * 60 * 24 * 30 }); // 30天过期
    return token;
};

// 解码/验证 token
exports.verifyToken = function (e) {
    try {
        return jwt.verify(e, secret);
    } catch (error) {
        return null;
    }
};

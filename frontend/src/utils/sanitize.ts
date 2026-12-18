/**
 * 富文本消毒：凡是「用户提交的 HTML」要进 v-html 的地方，必须先过这里。
 * DOMPurify 保留排版标签（p/h1-h6/img/a/table/code 等），剥掉 <script>、onerror 等事件处理器。
 * 背景：2026-12-15 安全测试发现笔记详情页 v-html 直渲染原始内容，
 * 攻击者绕过编辑器走接口提交 <img onerror=...> 可在他人浏览器执行（存储型 XSS）。
 */
import DOMPurify from 'dompurify'

export const sanitizeHtml = (html: string): string => DOMPurify.sanitize(html || '')

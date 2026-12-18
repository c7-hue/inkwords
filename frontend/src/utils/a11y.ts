/**
 * 无障碍辅助：组件库 yk-avatar 渲染的 <img> 没有 alt 透传能力（源码只绑 src）。
 * 头像旁边就是作者昵称，属于 WCAG 定义的「装饰性图片」，规范做法是给空 alt="" 让读屏器跳过。
 * 此指令把挂载容器内所有缺 alt 的 img 标为装饰图（a11y 扫描发现的问题，2026-12-16）。
 */
import type { Directive } from 'vue'

const mark = (el: HTMLElement) => {
  el.querySelectorAll('img:not([alt])').forEach((img) => img.setAttribute('alt', ''))
}

export const vEmptyAlt: Directive<HTMLElement> = {
  mounted: mark,
  updated: mark,
}

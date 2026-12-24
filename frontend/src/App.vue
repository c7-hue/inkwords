<template>
  <div class="app">
    <main class="app__main">
      <router-view></router-view>
    </main>
    <footer class="site-footer">
      <p v-if="!isSitePage">墨语 · 基于Vue3与大语言模型的图文内容创作与分享平台</p>
      <p class="site-footer__beian">
        <a href="https://beian.miit.gov.cn" target="_blank" rel="noopener">苏ICP备2026078874号</a>
        <span> · </span>
        <a href="https://beian.mps.gov.cn/#/query/webSearch?code=32050602014783" target="_blank" rel="noopener">
          <img class="site-footer__badge" :src="beianImg" alt="公安备案图标">苏公网安备32050602014783号
        </a>
      </p>
    </footer>
    <GlobalAIAssistant v-if="!isSitePage"/>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import GlobalAIAssistant from './components/ai/GlobalAIAssistant.vue';
import beianImg from './assets/beian.png'

const route = useRoute()
// 官网五页与登录/注册页：不显示社区页脚和 AI 助手（官网有自己的视觉体系与页脚）
// 但备案标示属合规要求(QQ 互联等平台审核必查页脚备案号),全站所有页面统一展示
const sitePaths = ['/', '/features', '/explore', '/help', '/about', '/login', '/register']
const isSitePage = computed(() => sitePaths.includes(route.path))
</script>

<style lang="less" scoped>
// 整页纵向弹性布局：内容不满一屏时页脚也贴在底部，而不是悬在页面中间
.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app__main {
  flex: 1;
}

.site-footer {
  padding: 24px 16px 32px;
  text-align: center;
  font-size: 15px;
  color: #6f6f6f; /* 2026-12-17 a11y 修复：#999 对比度 2.63:1 不达标，提到 4.9:1 */
  border-top: 1px solid #eee;

  p { margin: 6px 0; }

  a {
    color: inherit;
    text-decoration: none;

    &:hover { color: #333; }
  }
}

.site-footer__beian {
  font-size: 13px;
  color: #888;
}

.site-footer__badge {
  height: 14px;
  vertical-align: -2px;
  margin-right: 3px;
}
</style>

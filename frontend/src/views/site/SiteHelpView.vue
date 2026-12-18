<template>
  <!-- 官网·帮助中心（Figma 23 画板）：FAQ 手风琴，第一条默认展开 -->
  <div class="site-help">
    <SiteHeader />

    <section class="site-help__body">
      <h1 class="site-help__title">常见问题</h1>
      <p class="site-help__sub">找不到答案？欢迎到社区里向创作者提问</p>

      <div class="site-help__list">
        <div v-for="(f, i) in faqs" :key="i"
          class="faq" :class="{ 'faq--open': openIdx === i }" @click="toggle(i)">
          <div class="faq__head">
            <span class="faq__q-badge" :class="{ 'faq__q-badge--open': openIdx === i }">Q{{ i + 1 }}</span>
            <span class="faq__question">{{ f.q }}</span>
            <span class="faq__toggle">{{ openIdx === i ? '收起 ↑' : '展开 →' }}</span>
          </div>
          <div class="faq__answer" v-if="openIdx === i">{{ f.a }}</div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import SiteHeader from '../../components/site/SiteHeader.vue'

// 回答文案按真实系统能力撰写（富文本编辑器、左侧「发布笔记」入口、版本历史等）
const faqs = [
  {
    q: '如何开始创作第一篇笔记？',
    a: '登录后点击左侧「发布笔记」进入编辑器，富文本排版所见即所得，也可以让 AI 帮你起个头。',
  },
  {
    q: 'AI 创作助手怎么使用？',
    a: '编辑器右侧就是 AI 面板：生成标题、智能续写、润色改写都能用，写好的内容一键回填进笔记。',
  },
  {
    q: '发布的笔记可以修改吗？',
    a: '可以。「我的笔记」里随时编辑，每次修改自动保存版本历史，随时可以回滚到旧版本。',
  },
  {
    q: '如何管理我上传的图片？',
    a: '「图片管理」里集中查看你上传的所有图片，写笔记时随传随用。',
  },
  {
    q: '账号安全与隐私有保障吗？',
    a: '密码加密存储；私密笔记仅自己可见；公开笔记需审核通过后才会出现在社区。',
  },
]

const openIdx = ref(0)
const toggle = (i: number) => {
  openIdx.value = openIdx.value === i ? -1 : i
}
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-sub: #6b707a;

.site-help {
  background: #f8f9fc;
  min-height: 100vh;

  &__body {
    padding: 48px 0 60px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  &__title {
    margin: 0 0 12px;
    font-size: 42px;
    font-weight: 700;
    color: @site-ink;
  }

  &__sub {
    margin: 0 0 41px;
    font-size: 18px;
    color: @site-sub;
  }

  &__list {
    width: 1080px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
}

.faq {
  background: #fff;
  border-radius: 16px;
  padding: 0 32px;
  height: 72px;
  box-sizing: border-box;
  cursor: pointer;

  &--open {
    height: auto;
    padding: 28px 32px;
  }

  &__head {
    height: 72px;
    display: flex;
    align-items: center;
    gap: 16px;
  }

  &--open &__head { height: auto; }

  &__q-badge {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #e9eeff;
    color: @site-blue;
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;

    &--open {
      width: 36px;
      height: 36px;
      background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
      color: #fff;
      font-size: 15px;
    }
  }

  &__question {
    font-size: 18px;
    font-weight: 700;
    color: @site-ink;
    flex: 1;
  }

  &--open &__question { font-size: 20px; }

  &__toggle {
    font-size: 15px;
    font-weight: 500;
    color: @site-blue;
  }

  &__answer {
    margin: 16px 0 0 52px;
    font-size: 16px;
    color: @site-sub;
    line-height: 24px;
  }
}
</style>

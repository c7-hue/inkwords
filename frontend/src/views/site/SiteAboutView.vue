<template>
  <!-- 官网·关于我们（Figma 24 画板）：简介卡 + 技术栈卡 + 真数据条 -->
  <div class="site-about">
    <SiteHeader />

    <section class="site-about__body">
      <h1 class="site-about__title">关于墨语</h1>
      <p class="site-about__sub">让每一个人都能轻松记录与分享生活</p>

      <!-- 简介卡（左侧品牌竖条） -->
      <div class="about-card about-card--intro">
        <div class="about-card__bar"></div>
        <div class="about-card__block">
          <div class="about-card__head">项目简介</div>
          <p class="about-card__text">墨语是一个基于 Vue 3 与大语言模型的图文内容创作与分享平台，</p>
          <p class="about-card__text">融合 AI 辅助创作与社区互动，帮助创作者高效产出优质内容。</p>
          <p class="about-card__text">这是开发者独立设计并实现的个人项目，正在持续迭代完善中。</p>
        </div>
      </div>

      <!-- 技术栈卡 -->
      <div class="about-card">
        <div class="about-card__block">
          <div class="about-card__head">技术栈</div>
          <div class="about-card__tags">
            <span v-for="t in techs" :key="t" class="about-card__tag">{{ t }}</span>
          </div>
        </div>
      </div>

      <!-- 数据条：siteStats 真数据，千分位 -->
      <div class="stats-bar">
        <div class="stats-bar__shine stats-bar__shine--1"></div>
        <div class="stats-bar__shine stats-bar__shine--2"></div>
        <div class="stats-bar__item" v-for="s in statItems" :key="s.label">
          <div class="stats-bar__num">{{ s.value }}</div>
          <div class="stats-bar__label">{{ s.label }}</div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import SiteHeader from '../../components/site/SiteHeader.vue'
import { siteStatsApi } from '../../api/community'

const techs = ['Vue 3', 'Node.js', 'Express', 'MySQL', '大语言模型', 'RAG 检索增强']

const stats = ref({ note_count: 0, creator_count: 0, visit_daily: 0 })

// 千分位格式化（visit_daily 后端返回字符串，先转数字）
const fmt = (v: any) => Number(v || 0).toLocaleString('en-US')

const statItems = computed(() => [
  { value: fmt(stats.value.note_count), label: '篇笔记' },
  { value: fmt(stats.value.creator_count), label: '位创作者' },
  { value: fmt(stats.value.visit_daily), label: '日均访问（次）' },
])

onMounted(async () => {
  try {
    const res: any = await siteStatsApi()
    if (res && res.code === 200 && res.data) {
      stats.value = res.data
    }
  } catch (e) {
    // 静默失败：显示 0
  }
})
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-sub: #6b707a;

.site-about {
  background: #f8f9fc;
  min-height: 100vh;

  &__body {
    padding: 68px 0 60px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  &__title {
    margin: 0 0 16px;
    font-size: 42px;
    font-weight: 700;
    color: @site-ink;
  }

  &__sub {
    margin: 0 0 57px;
    font-size: 18px;
    color: @site-sub;
  }
}

.about-card {
  width: 1080px;
  background: #fff;
  border-radius: 20px;
  margin-bottom: 32px;
  position: relative;
  box-sizing: border-box;

  &--intro { height: 200px; }

  &:not(&--intro) { height: 140px; }

  &__bar {
    position: absolute;
    left: 0;
    top: 0;
    width: 6px;
    height: 100%;
    border-radius: 3px;
    background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
  }

  &__block { padding: 28px 32px; }

  &__head {
    font-size: 20px;
    font-weight: 700;
    color: @site-ink;
    margin-bottom: 16px;
  }

  &__text {
    margin: 0 0 11px;
    font-size: 16px;
    color: @site-sub;
  }

  &__tags {
    margin-top: 4px;
    display: flex;
    gap: 16px;
  }

  &__tag {
    height: 36px;
    padding: 0 24px;
    border-radius: 18px;
    background: #e9eeff;
    color: @site-blue;
    font-size: 15px;
    font-weight: 500;
    display: flex;
    align-items: center;
  }
}

/* 数据条 1080x140 渐变紫 */
.stats-bar {
  width: 1080px;
  height: 140px;
  border-radius: 20px;
  background: linear-gradient(90deg, #3b4dd9 0%, #7359d9 100%);
  display: flex;
  align-items: center;
  justify-content: space-around;
  position: relative;
  overflow: hidden;

  &__shine {
    position: absolute;
    border-radius: 50%;
    background: #fff;

    &--1 { width: 180px; height: 180px; right: -50px; top: -50px; opacity: 0.12; }
    &--2 { width: 100px; height: 100px; left: 60px; bottom: -60px; opacity: 0.08; }
  }

  &__item {
    width: 200px;
    text-align: center;
    z-index: 1;
  }

  &__num {
    font-size: 38px;
    font-weight: 700;
    color: #fff;
    line-height: 44px;
  }

  &__label {
    margin-top: 8px;
    font-size: 15px;
    color: rgba(255, 255, 255, 0.72);
  }
}
</style>

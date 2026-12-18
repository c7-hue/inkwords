<template>
  <!-- 官网·产品功能（Figma 21 画板）：主推智能续写卡 + 5 功能卡 + CTA 卡 -->
  <div class="site-features">
    <SiteHeader />

    <section class="site-features__body">
      <h1 class="site-features__title">AI 加持的创作工具箱</h1>
      <p class="site-features__sub">六大智能功能，覆盖创作全流程</p>

      <div class="site-features__grid">
        <!-- 主推卡 -->
        <div class="hero-card">
          <div class="hero-card__shine hero-card__shine--1"></div>
          <div class="hero-card__shine hero-card__shine--2"></div>
          <div class="hero-card__icon">续</div>
          <div class="hero-card__title">智能续写</div>
          <p class="hero-card__desc">AI 顺着你的思路往下写，</p>
          <p class="hero-card__desc">卡文时给你灵感火花，</p>
          <p class="hero-card__desc">让创作一气呵成。</p>
          <div class="hero-card__badge">最受欢迎的功能</div>
        </div>

        <!-- 功能卡 -->
        <div v-for="f in features" :key="f.name" class="feat-card">
          <div class="feat-card__icon" :style="{ background: f.bg }">{{ f.icon }}</div>
          <div class="feat-card__texts">
            <div class="feat-card__name">{{ f.name }}</div>
            <div class="feat-card__desc">{{ f.desc }}</div>
          </div>
        </div>

        <!-- CTA 卡 -->
        <div class="cta-card" @click="goStart">
          <div class="cta-card__shine"></div>
          <div class="cta-card__title">开始免费创作</div>
          <div class="cta-card__desc">注册即可解锁全部功能 →</div>
        </div>
      </div>

      <p class="site-features__tip">以上功能，注册即可全部免费使用</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import SiteHeader from '../../components/site/SiteHeader.vue'
import { isAuthenticated } from '../../utils/auth'

const router = useRouter()

// 五张功能卡（图标圆渐变色与 Figma 一致）
const features = [
  { icon: '润', name: '润色改写', desc: '一键优化表达，让文字更出彩', bg: 'linear-gradient(90deg, #806be5 0%, #a899f5 100%)' },
  { icon: '题', name: '生成标题', desc: '自动生成多个吸睛标题任你挑', bg: 'linear-gradient(90deg, #d8f4ec 0%, #a8e6d5 100%)' },
  { icon: '要', name: '生成摘要', desc: '长文一键提炼要点更高效', bg: 'linear-gradient(90deg, #ffaa1a 0%, #ffcc66 100%)' },
  { icon: '图', name: '配图建议', desc: '智能推荐配图，图文相得益彰', bg: 'linear-gradient(90deg, #ffe9e2 0%, #ffc9b8 100%)' },
  { icon: '话', name: '话题推荐', desc: '发现热门话题，笔记被更多人看', bg: 'linear-gradient(90deg, #fff5d6 0%, #ffe7a3 100%)' },
]

const goStart = () => {
  router.push(isAuthenticated() ? '/feed' : '/register')
}
</script>

<style lang="less" scoped>
@site-ink: #1E2025;
@site-sub: #6b707a;

.site-features {
  background: #f8f9fc;
  min-height: 100vh;

  &__body {
    padding: 68px 0 40px;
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
    margin: 0 0 51px;
    font-size: 18px;
    color: @site-sub;
  }

  /* 主推卡 400 + 两列功能卡 400，间距 32，总宽 1264 */
  &__grid {
    display: grid;
    grid-template-columns: 400px 400px 400px;
    grid-template-rows: 150px 150px 150px;
    gap: 25px 32px;
  }

  &__tip {
    margin: 30px 0 0;
    font-size: 17px;
    color: @site-sub;
  }
}

/* 主推卡：占第 1 列三行 */
.hero-card {
  grid-row: 1 / 4;
  height: 500px;
  border-radius: 24px;
  background: linear-gradient(90deg, #3b4dd9 0%, #7359d9 100%);
  padding: 40px 32px;
  box-sizing: border-box;
  position: relative;
  overflow: hidden;

  &__shine {
    position: absolute;
    border-radius: 50%;
    background: #fff;

    &--1 { width: 200px; height: 200px; right: -100px; top: -60px; opacity: 0.1; }
    &--2 { width: 120px; height: 120px; right: -20px; bottom: 20px; opacity: 0.08; }
  }

  &__icon {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.18);
    color: #fff;
    font-size: 28px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__title {
    margin: 28px 0 18px;
    font-size: 28px;
    font-weight: 700;
    color: #fff;
  }

  &__desc {
    margin: 0 0 11px;
    font-size: 16px;
    color: rgba(255, 255, 255, 0.78);
  }

  &__badge {
    margin-top: 159px;
    width: 148px;
    height: 32px;
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.15);
    color: #fff;
    font-size: 14px;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
  }
}

/* 功能卡 400x150 */
.feat-card {
  background: #fff;
  border-radius: 20px;
  padding: 22px 24px;
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  gap: 12px;

  &__icon {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    color: #fff;
    font-size: 20px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__name {
    margin-top: 10px;
    font-size: 18px;
    font-weight: 700;
    color: @site-ink;
  }

  &__desc {
    margin-top: 9px;
    font-size: 14px;
    color: @site-sub;
  }
}

/* CTA 卡 */
.cta-card {
  border-radius: 20px;
  background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
  padding: 40px 32px;
  box-sizing: border-box;
  position: relative;
  overflow: hidden;
  cursor: pointer;

  &:hover { opacity: 0.94; }

  &__shine {
    position: absolute;
    width: 140px;
    height: 140px;
    border-radius: 50%;
    background: #fff;
    opacity: 0.12;
    right: -60px;
    top: -40px;
  }

  &__title {
    font-size: 20px;
    font-weight: 700;
    color: #fff;
  }

  &__desc {
    margin-top: 14px;
    font-size: 15px;
    color: rgba(255, 255, 255, 0.85);
  }
}
</style>

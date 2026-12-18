<template>
  <!-- 官网首页（Figma 00 画板）：hero + 大地渐变 + 三张真数据笔记卡 -->
  <div class="site-home">
    <SiteHeader />

    <section class="site-home__hero">
      <!-- 底部大地椭圆 + 光泽（绝对定位装饰） -->
      <div class="site-home__ground"></div>
      <div class="site-home__shine site-home__shine--1"></div>
      <div class="site-home__shine site-home__shine--2"></div>

      <!-- chips 容器 -->
      <div class="site-home__chips">
        <span class="site-home__chip site-home__chip--on">图文创作</span>
        <span class="site-home__chip">AI 辅助</span>
        <span class="site-home__chip">社区分享</span>
      </div>

      <h1 class="site-home__title">用 <span class="site-home__title-ai">AI</span> 记录<br />你的每一种生活</h1>
      <p class="site-home__sub">墨语 · 基于大语言模型的图文内容创作与分享平台</p>
      <p class="site-home__sub">智能续写 · 润色改写 · 生成标题 · 话题推荐，让创作更简单</p>

      <button class="site-home__cta" @click="goStart">开始创作 →</button>

      <!-- 真数据笔记卡（热度前 3） -->
      <div class="site-home__cards" v-if="notes.length > 0">
        <div v-for="(n, i) in notes" :key="n.id" class="note-card"
          :class="{ 'note-card--mid': i === 1 }" @click="openNote(n)">
          <div class="note-card__cover" :style="coverStyle(n)"></div>
          <div class="note-card__title">{{ n.title }}</div>
          <div class="note-card__abstract">{{ n.introduce || '这篇笔记还没有摘要' }}</div>
          <div class="note-card__foot">
            <img v-if="n.avatar" class="note-card__avatar" :src="fileUrl(n.avatar)" :alt="n.nickname" />
            <span v-else class="note-card__avatar note-card__avatar--ph"></span>
            <span class="note-card__author">{{ n.nickname }}</span>
            <span class="note-card__praise">❤ {{ n.praise_count }}</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import SiteHeader from '../../components/site/SiteHeader.vue'
import { siteFeaturedApi } from '../../api/community'
import { isAuthenticated } from '../../utils/auth'
import { fileUrl } from '../../utils/env'

const router = useRouter()
const notes = ref<any[]>([])

// CTA：未登录去注册，已登录直接进社区
const goStart = () => {
  router.push(isAuthenticated() ? '/feed' : '/register')
}

// 点卡片看笔记：未登录先去登录页（带回跳）
const openNote = (n: any) => {
  const target = `/note?id=${n.id}`
  router.push(isAuthenticated() ? target : `/login?redirect=${encodeURIComponent(target)}`)
}

const coverStyle = (n: any) => {
  if (n.cover) {
    // 库里存裸文件名，过 fileUrl 拼成可访问地址（全 URL 原样透传）
    return { backgroundImage: `url(${fileUrl(n.cover)})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  }
  // 无封面：设计稿同款渐变占位
  return { background: 'linear-gradient(90deg, #dee6ff 0%, #bccbff 100%)' }
}

onMounted(async () => {
  try {
    const res: any = await siteFeaturedApi({ limit: 3 })
    if (res && res.code === 200 && res.data && Array.isArray(res.data.list)) {
      notes.value = res.data.list.slice(0, 3)
    }
  } catch (e) {
    // 官网静默失败：卡片区直接不显示
  }
})
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-sub: #6b707a;

.site-home {
  background: #f8f9fc;
  min-height: 100vh;

  &__hero {
    position: relative;
    overflow: hidden;
    min-height: 828px;
    padding-top: 74px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  /* 大地椭圆：2400x700，底部露出（设计稿 #4a61eb → #8c6be5） */
  &__ground {
    position: absolute;
    bottom: -540px;
    left: 50%;
    transform: translateX(-50%);
    width: 2400px;
    height: 700px;
    border-radius: 50%;
    background: linear-gradient(90deg, #4a61eb 0%, #8c6be5 100%);
  }

  &__shine {
    position: absolute;
    border-radius: 50%;
    background: #fff;

    &--1 { width: 180px; height: 180px; right: 40px; top: 508px; opacity: 0.12; }
    &--2 { width: 120px; height: 120px; left: 60px; bottom: -60px; opacity: 0.1; }
  }

  &__chips {
    display: flex;
    align-items: center;
    width: 424px;
    height: 52px;
    border-radius: 26px;
    background: #fff;
    padding: 6px 8px;
    box-sizing: border-box;
    z-index: 1;
  }

  &__chip {
    width: 132px;
    height: 40px;
    line-height: 40px;
    text-align: center;
    font-size: 15px;
    color: @site-sub;
    border-radius: 20px;

    &--on {
      background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
      color: #fff;
      font-weight: 700;
    }
  }

  &__title {
    margin: 34px 0 16px;
    font-size: 58px;
    font-weight: 700;
    line-height: 1.21;
    color: @site-ink;
    text-align: center;
    z-index: 1;
  }

  &__title-ai { color: @site-blue; }

  &__sub {
    margin: 0 0 13px;
    font-size: 18px;
    color: @site-sub;
    z-index: 1;
  }

  &__cta {
    margin-top: 18px;
    width: 160px;
    height: 52px;
    border: none;
    border-radius: 26px;
    background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
    color: #fff;
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
    z-index: 1;

    &:hover { opacity: 0.92; }
  }

  &__cards {
    display: flex;
    gap: 40px;
    margin-top: 38px;
    z-index: 1;
    padding-bottom: 48px;
  }
}

/* 笔记卡 300x340 r20（中间一张上浮 14px 还原设计稿错落感） */
.note-card {
  width: 300px;
  height: 340px;
  background: #fff;
  border-radius: 20px;
  padding: 16px;
  box-sizing: border-box;
  cursor: pointer;
  box-shadow: 0 8px 30px rgba(43, 90, 237, 0.10);
  transition: transform 0.2s ease;

  &--mid { transform: translateY(-14px); }
  &:hover { transform: translateY(-4px); }
  &--mid:hover { transform: translateY(-18px); }

  &__cover {
    width: 268px;
    height: 150px;
    border-radius: 12px;
  }

  &__title {
    margin-top: 14px;
    font-size: 18px;
    font-weight: 700;
    color: @site-ink;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__abstract {
    margin-top: 9px;
    font-size: 14px;
    color: @site-sub;
    line-height: 20px;
    height: 40px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  &__foot {
    margin-top: 14px;
    display: flex;
    align-items: center;
  }

  &__avatar {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    object-fit: cover;

    &--ph { background: linear-gradient(90deg, #a9c2ff 0%, #d3e1ff 100%); }
  }

  &__author {
    margin-left: 8px;
    font-size: 14px;
    font-weight: 500;
    color: @site-ink;
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__praise {
    font-size: 14px;
    font-weight: 600;
    color: @site-blue;
  }
}

// 2026-12-17 移动端适配（修 C-01 横向溢出）：chips 收缩、卡片单列、标题降字号
@media (max-width: 768px) {
  .site-home {
    &__hero { min-height: auto; padding-bottom: 24px; }
    &__chips { width: calc(100% - 32px); }
    &__chip { flex: 1; width: auto; padding: 0 8px; font-size: 13px; }
    &__title { font-size: 30px; margin: 24px 16px 12px; }
    &__sub { font-size: 15px; padding: 0 16px; text-align: center; }
    &__cta { width: 132px; height: 44px; font-size: 16px; border-radius: 22px; }
    &__cards { flex-direction: column; align-items: center; gap: 20px; }
  }

  .note-card {
    width: calc(100vw - 32px);
    max-width: 340px;
    height: auto;
    &--mid { transform: none; }
    &--mid:hover { transform: translateY(-4px); }
    &__cover { width: 100%; }
  }
}
</style>

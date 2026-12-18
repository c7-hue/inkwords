<template>
  <!-- 官网·社区精选（Figma 22 画板）：featured 大卡 + 侧卡 + 三笔记卡，全真数据 -->
  <div class="site-explore">
    <SiteHeader />

    <section class="site-explore__body">
      <h1 class="site-explore__title">看看大家都在写什么</h1>
      <p class="site-explore__sub">真实笔记，来自墨语社区的创作者</p>

      <div class="site-explore__wrap" v-if="notes.length > 0">
        <div class="site-explore__row1">
          <!-- featured 大卡：热度第 1 -->
          <div v-if="featured" class="big-card" @click="openNote(featured)">
            <div class="big-card__cover" :style="coverStyle(featured, 0)">
              <span class="big-card__badge">本周热门</span>
            </div>
            <div class="big-card__shine"></div>
            <div class="big-card__info">
              <div class="big-card__title">{{ featured.title }}</div>
              <div class="big-card__author">
                <img v-if="featured.avatar" class="big-card__avatar" :src="fileUrl(featured.avatar)" :alt="featured.nickname" />
                <span v-else class="big-card__avatar big-card__avatar--ph"></span>
                <span class="big-card__name">{{ featured.nickname }}</span>
              </div>
              <div class="big-card__praise">❤ {{ featured.praise_count }}</div>
              <div class="big-card__abstract">{{ featured.introduce || '这篇笔记还没有摘要' }}</div>
            </div>
          </div>

          <!-- 侧卡：热度第 2 -->
          <div v-if="side" class="side-card" @click="openNote(side)">
            <div class="side-card__cover" :style="coverStyle(side, 1)"></div>
            <div class="side-card__title">{{ side.title }}</div>
            <div class="side-card__foot">
              <img v-if="side.avatar" class="side-card__avatar" :src="fileUrl(side.avatar)" :alt="side.nickname" />
              <span v-else class="side-card__avatar side-card__avatar--ph"></span>
              <span class="side-card__name">{{ side.nickname }}</span>
              <span class="side-card__praise">❤ {{ side.praise_count }}</span>
            </div>
          </div>
        </div>

        <!-- 三笔记卡：热度第 3~5 -->
        <div class="site-explore__row2">
          <div v-for="(n, i) in rest" :key="n.id" class="mini-card" @click="openNote(n)">
            <div class="mini-card__cover" :style="coverStyle(n, i + 2)"></div>
            <div class="mini-card__title">{{ n.title }}</div>
            <div class="mini-card__foot">
              <img v-if="n.avatar" class="mini-card__avatar" :src="fileUrl(n.avatar)" :alt="n.nickname" />
              <span v-else class="mini-card__avatar mini-card__avatar--ph"></span>
              <span class="mini-card__name">{{ n.nickname }}</span>
              <span class="mini-card__praise">❤ {{ n.praise_count }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import SiteHeader from '../../components/site/SiteHeader.vue'
import { siteFeaturedApi } from '../../api/community'
import { isAuthenticated } from '../../utils/auth'
import { fileUrl } from '../../utils/env'

const router = useRouter()
const notes = ref<any[]>([])

const featured = computed(() => notes.value[0])
const side = computed(() => notes.value[1])
const rest = computed(() => notes.value.slice(2, 5))

const openNote = (n: any) => {
  const target = `/note?id=${n.id}`
  router.push(isAuthenticated() ? target : `/login?redirect=${encodeURIComponent(target)}`)
}

// 无封面占位渐变：按卡片序轮换设计稿三色
const placeholders = [
  'linear-gradient(90deg, #dee6ff 0%, #bccbff 100%)',
  'linear-gradient(90deg, #ffe9e2 0%, #ffc9b8 100%)',
  'linear-gradient(90deg, #d8f4ec 0%, #a8e6d5 100%)',
]
const coverStyle = (n: any, idx: number) => {
  if (n.cover) {
    return { backgroundImage: `url(${fileUrl(n.cover)})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  }
  return { background: placeholders[idx % placeholders.length] }
}

onMounted(async () => {
  try {
    const res: any = await siteFeaturedApi({ limit: 5 })
    if (res && res.code === 200 && res.data && Array.isArray(res.data.list)) {
      notes.value = res.data.list.slice(0, 5)
    }
  } catch (e) {
    // 官网静默失败
  }
})
</script>

<style lang="less" scoped>
@site-blue: #2B5AED;
@site-ink: #1E2025;
@site-sub: #6b707a;

.site-explore {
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
    margin: 0 0 31px;
    font-size: 18px;
    color: @site-sub;
  }

  &__wrap { width: 1200px; }

  &__row1 {
    display: flex;
    gap: 32px;
  }

  &__row2 {
    margin-top: 30px;
    display: flex;
    justify-content: space-between;
  }
}

/* featured 大卡 750x300 */
.big-card {
  width: 750px;
  height: 300px;
  background: #fff;
  border-radius: 20px;
  padding: 16px;
  box-sizing: border-box;
  display: flex;
  gap: 20px;
  cursor: pointer;
  position: relative;
  overflow: hidden;

  &__cover {
    position: relative;
    width: 360px;
    height: 268px;
    border-radius: 12px;
    flex-shrink: 0;
  }

  &__badge {
    position: absolute;
    top: 12px;
    left: 12px;
    width: 96px;
    height: 28px;
    border-radius: 14px;
    background: linear-gradient(90deg, #ff6b4d 0%, #ff9e33 100%);
    color: #fff;
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__shine {
    position: absolute;
    width: 160px;
    height: 160px;
    border-radius: 50%;
    background: rgba(43, 90, 237, 0.06);
    right: 20px;
    top: -50px;
  }

  &__info { padding-top: 24px; }

  &__title {
    font-size: 22px;
    font-weight: 700;
    color: @site-ink;
    max-width: 338px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__author {
    margin-top: 20px;
    display: flex;
    align-items: center;
  }

  &__avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    object-fit: cover;

    &--ph { background: linear-gradient(90deg, #a9c2ff 0%, #d3e1ff 100%); }
  }

  &__name {
    margin-left: 8px;
    font-size: 15px;
    font-weight: 500;
    color: @site-ink;
  }

  &__praise {
    margin-top: 16px;
    font-size: 16px;
    font-weight: 700;
    color: @site-blue;
  }

  &__abstract {
    margin-top: 23px;
    font-size: 15px;
    color: @site-sub;
    line-height: 24px;
    max-width: 338px;
    height: 72px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
  }
}

/* 侧卡 418x300 */
.side-card {
  width: 418px;
  height: 300px;
  background: #fff;
  border-radius: 20px;
  padding: 16px;
  box-sizing: border-box;
  cursor: pointer;

  &__cover {
    width: 386px;
    height: 160px;
    border-radius: 12px;
  }

  &__title {
    margin-top: 20px;
    font-size: 17px;
    font-weight: 700;
    color: @site-ink;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__foot {
    margin-top: 38px;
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

  &__name {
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

/* 笔记卡 300x300 */
.mini-card {
  width: 300px;
  height: 300px;
  background: #fff;
  border-radius: 20px;
  padding: 16px;
  box-sizing: border-box;
  cursor: pointer;

  &__cover {
    width: 268px;
    height: 130px;
    border-radius: 12px;
  }

  &__title {
    margin-top: 16px;
    font-size: 17px;
    font-weight: 700;
    color: @site-ink;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__foot {
    margin-top: 72px;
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

  &__name {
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
</style>

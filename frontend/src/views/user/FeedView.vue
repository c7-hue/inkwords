<template>
  <!-- v-empty-alt：把组件库头像渲染的无 alt 装饰图补上空 alt（无障碍修复，见 utils/a11y.ts） -->
  <div class="feed" v-empty-alt>
    <!-- 通栏白底顶栏（Figma 02 画板）：tab + 搜索 + 发布 + 头像
         2026-12-15 张总验收：顶部话题 chips 栏删除，标签改到文章内可点击 -->
    <div class="feed__bar">
      <div class="feed__bar-row">
        <div class="feed__tabs">
          <span class="tab" :class="{ active: tab === 'recommend' }" @click="switchTab('recommend')">推荐</span>
          <span class="tab" :class="{ active: tab === 'follow' }" @click="switchTab('follow')">关注</span>
          <span v-if="activeLabel" class="tab feed__label-tab">
            #{{ activeLabel }}
            <i class="feed__label-x" @click.stop="clearLabel">×</i>
          </span>
        </div>
        <div class="feed__bar-right">
          <input v-model="searchInput" class="feed__search" placeholder="🔍  搜索笔记 / 作者"
            @keyup.enter="doSearch" />
          <button class="feed__publish" @click="router.push('/noteedit')">＋ 发布</button>
          <img v-if="myAvatar" class="feed__avatar" :src="imgSrc(myAvatar)" alt="我"
            @click="router.push('/profile')" />
          <span v-else class="feed__avatar feed__avatar--ph" @click="router.push('/profile')"></span>
        </div>
      </div>
    </div>

    <!-- 竖版笔记卡：瀑布流（封面按图片真实比例高低错落）
         2026-12-15 第九轮：手动分栏（flex 列 + 轮转分配）。CSS columns 加载更多时
         浏览器重新平衡列高、所有卡片瞬间换位，张总实测"往下滑突然变了"——
         手动分栏下老卡片列归属不变原地不动，新卡片只往各列尾部追加 -->
    <div class="feed__list">
      <div class="feed__col" v-for="(col, ci) in columns" :key="ci">
        <div class="note-card" v-for="item in col" :key="item.id" @click="goNote(item.id)">
          <div class="note-card__cover" :style="coverStyle(item)">
            <img v-if="item.cover" :src="imgSrc(item.cover)" :alt="item.title" />
            <template v-else>
              <span class="note-card__shine note-card__shine--1"></span>
              <span class="note-card__shine note-card__shine--2"></span>
            </template>
          </div>
          <p class="note-card__title">{{ item.title }}</p>
          <div class="note-card__author-row">
            <yk-avatar :size="22" :img-url="item.avatar ? imgSrc(item.avatar) : undefined"
              @click.stop="goProfile(item.author_id)" style="cursor:pointer">
              {{ (item.nickname || '友')[0] }}
            </yk-avatar>
            <span class="note-card__author" @click.stop="goProfile(item.author_id)">
              {{ item.nickname || '用户' + item.author_id }} · {{ momentRel(item.moment) }}
            </span>
            <span class="note-card__praise">
              <PraiseHeart :praised="!!item.praised" :count="item.praise_count" @toggle="togglePraise(item)" />
            </span>
          </div>
          <!-- 文章标签：点击按该标签筛选（文章内加 tag，看文章可点 tag） -->
          <div class="note-card__tags" v-if="tagList(item).length">
            <span class="note-card__tag" v-for="t in tagList(item)" :key="t"
              @click.stop="goLabel(t)">#{{ t }}</span>
          </div>
          <p class="note-card__intro">{{ item.introduce || '这篇笔记还没有摘要' }}</p>
        </div>
      </div>
    </div>

    <div class="empty" v-show="list.length === 0 && !loading">
      <yk-empty :description="tab === 'follow' ? '还没有关注的人发布笔记' : '暂无笔记'" type="secondary"></yk-empty>
    </div>

    <!-- 滚动加载哨兵：滚到底部自动加载下一页（瀑布流不用分页器） -->
    <div ref="sentinelRef" class="feed__sentinel" v-show="list.length > 0">
      <span v-if="loading">正在加载…</span>
      <span v-else-if="list.length >= total" class="feed__end">— 到底啦 —</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { feedApi, praiseApi } from '../../api/community'
import PraiseHeart from '../../components/article/PraiseHeart.vue'
import { fileUrl } from '../../utils/env'
import { momentRel } from '../../utils/moment'
import { useUserStore } from '../../store/user'
import { vEmptyAlt } from '../../utils/a11y'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const tab = ref<string>('recommend')
// 标签筛选参数保留：来源 = 详情页/卡片上的 tag 点击（URL query 带 label）
const activeLabel = ref<string>('')
const searchInput = ref<string>('')
const searchTerm = ref<string>('')
const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 12 // 瀑布流每次滚动加载 12 条
const loading = ref(false)
// 滚动加载：哨兵元素 + 观察器
const sentinelRef = ref<HTMLElement>()
let observer: IntersectionObserver | null = null

// 手动分栏：列数跟窗口宽度走（与原 CSS columns 断点一致）；
// 列表是纯尾部追加，老卡片 index 不变 → 列归属不变，加载更多时已有卡片原地不动
const colCount = ref(4)
const calcCols = () => {
  const w = window.innerWidth
  colCount.value = w > 1200 ? 4 : w > 900 ? 3 : w > 560 ? 2 : 1
}
const columns = computed(() => {
  const n = colCount.value
  const cols: any[][] = Array.from({ length: n }, () => [])
  list.value.forEach((item, i) => { cols[i % n]?.push(item) })
  return cols
})

const imgSrc = (url: string) => fileUrl(url)
const myAvatar = computed(() => (userStore as any).avatar || '')

// append=true 时把新一页追加到列表尾（滚动加载），否则整表替换（切页签/搜索/筛选）
const getData = (append = false) => {
  loading.value = true
  feedApi({ tab: tab.value, pageSize, nowPage: nowPage.value, searchTerm: searchTerm.value, label: activeLabel.value }).then((res: any) => {
    if (res && res.code === 200) {
      const rows = res.data.list || []
      list.value = append ? [...list.value, ...rows] : rows
      total.value = res.data.total || 0
    }
  }).finally(() => { loading.value = false })
}

const switchTab = (t: string) => {
  tab.value = t
  nowPage.value = 1
  getData()
}

// 卡片上的标签（label 字段是逗号/顿号分隔字符串）
const tagList = (item: any): string[] => {
  if (!item.label) return []
  const arr = Array.isArray(item.label) ? item.label : String(item.label).split(/[,，、]/).map((s: string) => s.trim())
  return arr.filter(Boolean).slice(0, 3)
}

// 点卡片上的 tag：按该标签筛选（不用跳页，就地筛选）
const goLabel = (lb: string) => {
  activeLabel.value = lb
  nowPage.value = 1
  getData()
}

// 点赞/取消点赞：后端 toggle 后返回最新状态与总数（与 praise 表实时对齐）
const togglePraise = (item: any) => {
  praiseApi({ articleId: item.id }).then((res: any) => {
    if (res.code === 200) {
      item.praised = res.data.praised
      item.praise_count = res.data.count
    }
  })
}

// 清掉标签筛选
const clearLabel = () => {
  activeLabel.value = ''
  nowPage.value = 1
  getData()
}

// 回车触发搜索
const doSearch = () => {
  searchTerm.value = searchInput.value.trim()
  nowPage.value = 1
  getData()
}

const goNote = (id: number) => router.push({ path: '/note', query: { id } })
const goProfile = (uid: number) => router.push({ path: '/profile', query: { uid } })

// 无封面：设计稿同款渐变占位（三色轮换）+ 高度轮换制造瀑布流错落感
const placeholders = [
  'linear-gradient(90deg, #ffe9e2 0%, #ffc9b8 100%)',
  'linear-gradient(90deg, #dee6ff 0%, #bccbff 100%)',
  'linear-gradient(90deg, #d8f4ec 0%, #a8e6d5 100%)',
]
// 无封面卡的比例轮换（4:3 / 3:4 / 1:1），有封面的按图片真实比例
// 按笔记 id 轮换（id 稳定，分列/刷新后同一张卡占位样式不变）
const phRatios = ['4 / 3', '3 / 4', '1 / 1', '4 / 3', '3 / 4', '1 / 1']
const coverStyle = (item: any) => {
  if (item.cover) return {}
  const k = Math.abs(Number(item.id) || 0)
  return { background: placeholders[k % placeholders.length], aspectRatio: phRatios[k % phRatios.length] }
}

onMounted(() => {
  // 从详情页点 tag 带 ?label=xx 进来：直接按该标签筛选
  const lb = route.query.label
  if (typeof lb === 'string' && lb) activeLabel.value = lb
  calcCols()
  window.addEventListener('resize', calcCols)
  getData()
  // 哨兵进入视口（提前 200px）且还有下一页 → 自动追加加载
  observer = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting && !loading.value && list.value.length > 0 && list.value.length < total.value) {
      nowPage.value += 1
      getData(true)
    }
  }, { rootMargin: '200px' })
  if (sentinelRef.value) observer.observe(sentinelRef.value)
})

onUnmounted(() => { observer?.disconnect(); window.removeEventListener('resize', calcCols) })

// 已在 feed 页时再点 tag 跳转：query 变化要重新筛选
watch(() => route.query.label, (lb) => {
  if (typeof lb === 'string' && lb && lb !== activeLabel.value) {
    activeLabel.value = lb
    nowPage.value = 1
    getData()
  }
})
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.feed {
  width: 100%;

  /* 通栏白底顶栏：顶到视口顶，底边 1px 8% 墨色线 */
  &__bar {
    margin: -24px 0 24px;
    background: #fff;
    border-bottom: 1px solid rgba(30, 32, 37, 0.08);
    /* 2026-12-15 张总验收（图1）：上下对称留白，搜索框/发布钮/头像垂直居中、下面有距离 */
    padding: 14px 24px;
  }

  &__bar-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    height: 40px;
    gap: 16px; /* 2026-12-15 张总验收（图1）：窄窗口下 tab 与搜索框之间保底间距 */
  }

  &__tabs {
    display: flex;
    gap: 46px;
    height: 100%;
    flex-shrink: 0; /* 2026-12-15 图1：tabs 不许被右侧挤压（否则「推荐」逐字竖排） */
  }

  &__bar-right {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  &__label-tab {
    color: @moyu-blue;
    font-weight: 700;
    font-size: 17px;
    gap: 4px;
  }

  &__label-x {
    font-style: normal;
    font-size: 16px;
    line-height: 1;
    padding: 2px;
    border-radius: 50%;

    &:hover { color: #1e2025; }
  }

  &__search {
    width: 300px;
    min-width: 120px; /* 2026-12-15 图1：窄窗口时搜索框让位收缩，不挤 tab */
    height: 40px;
    border: none;
    outline: none;
    border-radius: 999px;
    background: #f0f2f5;
    padding: 0 24px;
    font-size: 15px;
    color: #1e2025;

    &::placeholder { color: rgba(30, 32, 37, 0.48); }
    &:focus { box-shadow: 0 0 0 2px fade(@moyu-blue, 25%); }
  }

  &__publish {
    width: 84px;
    height: 40px;
    flex-shrink: 0; /* 窄窗口不被压缩变形 */
    border: none;
    border-radius: 999px;
    background: linear-gradient(90deg, #2B5AED 0%, #4A7BFF 100%);
    color: #fff;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;

    &:hover { opacity: 0.92; }
  }

  &__avatar {
    width: 40px;
    height: 40px;
    flex-shrink: 0; /* 窄窗口不被压缩变形 */
    border-radius: 50%;
    object-fit: cover;
    cursor: pointer;

    &--ph { background: rgba(43, 90, 237, 0.24); }
  }

  // 2026-12-17 移动端适配（修 C-02 横向溢出）：顶栏收缩，搜索框弹性占满，头像隐藏
  @media (max-width: 768px) {
    &__bar { padding: 10px 12px; }
    // tab 一行、搜索+发布一行：28px 的挤兑用换行解决（实测 403→375 内）
    &__bar-row { gap: 8px; flex-wrap: wrap; height: auto; }
    &__bar-right { flex: 1 1 100%; gap: 8px; justify-content: flex-end; }
    &__search { flex: 1 1 auto; width: auto; min-width: 0; padding: 0 14px; height: 34px; font-size: 13px; }
    &__publish { width: auto; padding: 0 14px; height: 34px; font-size: 13px; }
    &__avatar { display: none; }
  }

  /* 瀑布流：手动分栏（列数由 JS 按窗口宽度算），加载更多时已有卡片不动 */
  &__list {
    display: flex;
    gap: 20px;
    align-items: flex-start;
  }

  &__col {
    flex: 1;
    min-width: 0; /* flex 子项默认 min-width:auto，不压会撑爆窄列 */
    display: flex;
    flex-direction: column;
  }
}

/* tab：18px，选中蓝 Bold + 3px 下划线 */
.tab {
  position: relative;
  font-size: 20px;
  color: rgba(30, 32, 37, 0.64); /* 2026-12-17 a11y 修复：0.48 只有 3.03:1，提到 4.9:1（WCAG AA ≥4.5:1） */
  cursor: pointer;
  height: 100%;
  display: inline-flex;
  align-items: center;
  white-space: nowrap; /* 2026-12-15 图1：中文任意字间断行，窄屏也不许「推荐」竖排 */

  &:hover { color: #1e2025; }

  &.active {
    color: @moyu-blue;
    font-weight: 700;

    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      /* 2026-12-15 图1：bar 底部留白后，下划线向下探 14px 仍贴栏底线，不悬空 */
      bottom: -14px;
      height: 3px;
      border-radius: 2px;
      background: @moyu-blue;
    }
  }
}

/* 竖版笔记卡（瀑布流项）：封面按图片真实比例，标题最多两行 */
/* 2026-12-15 第十一轮②：入场渐入（新挂载的卡片 fade+上浮，列内按序错落 45ms）；
   hover 整卡上浮+阴影加深，封面图缓慢放大（小红书同款呼吸感） */
@keyframes card-in {
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: none; }
}

.feed__col .note-card {
  animation: card-in 0.38s ease backwards;

  .stagger(@i) when (@i > 1) {
    .stagger(@i - 1);
    &:nth-child(@{i}) { animation-delay: unit((@i - 1) * 45, ms); }
  }
  .stagger(10); /* 每列前 10 张依次入场，再往后的不延迟 */
}

.note-card {
  position: relative;
  margin-bottom: 20px;
  background: #fff;
  border-radius: 12px;
  padding: 10px;
  cursor: pointer;
  transition: box-shadow 0.22s ease, transform 0.22s ease;

  &:hover {
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
    transform: translateY(-4px);
  }

  /* 2026-12-15 张总验收（第十轮图3）：鼠标悬浮时整卡罩一层透明灰；
     pointer-events:none 不挡卡片跳转/爱心/标签/作者的点击 */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 12px;
    background: rgba(30, 32, 37, 0.08);
    opacity: 0;
    transition: opacity 0.18s ease;
    pointer-events: none;
  }

  &:hover::after { opacity: 1; }

  &__cover {
    position: relative;
    width: 100%;
    border-radius: 8px;
    overflow: hidden;

    img {
      width: 100%;
      height: auto; /* 瀑布流关键：图片按真实比例撑高度，卡片自然错落 */
      max-height: 420px; /* 超长竖图截断，避免一柱擎天 */
      object-fit: cover;
      display: block;
      transition: transform 0.45s ease; /* hover 时封面缓慢放大（overflow:hidden 收边） */
    }
  }

  &:hover &__cover img { transform: scale(1.05); }

  /* 无封面占位上的两团光泽（设计稿同款） */
  &__shine {
    position: absolute;
    border-radius: 50%;
    background: #fff;

    &--1 { width: 30%; padding-top: 30%; right: -8%; top: -40%; opacity: 0.15; }
    &--2 { width: 15%; padding-top: 15%; right: 10%; bottom: -30%; opacity: 0.1; }
  }

  &__title {
    margin: 10px 0 0;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.45;
    color: #1e2025;
    /* 两行截断（四列窄卡单行放不下完整标题） */
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    min-height: calc(1.45em * 2);
  }

  &__author-row {
    margin-top: 10px;
    display: flex;
    align-items: center;
  }

  &__author {
    margin-left: 6px;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.64);
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;

    &:hover { color: #1e2025; }
  }

  &__praise {
    font-size: 14px;
    font-weight: 700;
    flex-shrink: 0;
  }

  /* 卡片上的文章标签：可点击筛选 */
  &__tags {
    margin-top: 8px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__tag {
    height: 22px;
    display: inline-flex;
    align-items: center;
    padding: 0 10px;
    border-radius: 999px;
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
    font-size: 14px;
    cursor: pointer;

    &:hover { background: fade(@moyu-blue, 16%); }
  }

  &__intro {
    margin: 8px 0 4px;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.64); /* a11y 修复：对比度达标 */
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.empty {
  height: 360px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.feed__sentinel {
  display: flex;
  justify-content: center;
  padding: @space-m 0;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.64); /* a11y 修复：对比度达标 */
}
</style>

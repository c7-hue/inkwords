<template>
  <div class="profile-view">
    <!-- 顶部 banner：用户可自定义背景图，未设置时用渐变占位 -->
    <div class="profile-view__banner">
      <img v-if="info.banner" class="profile-view__banner-img" :src="imgSrc(info.banner)" alt="主页背景" />
      <button v-if="!isSelf" class="profile-view__back" @click="goFeed">← 返回社区</button>
      <button v-if="isSelf" class="profile-view__banner-btn" :disabled="bannerUploading" @click="pickBanner">
        {{ bannerUploading ? '上传中…' : (info.banner ? '更换背景' : '＋ 设置背景') }}
      </button>
      <input ref="bannerInput" type="file" accept="image/*" style="display:none" @change="onBannerFile" />
    </div>

    <!-- 信息卡：与 banner 交叠 -->
    <div class="profile-view__card">
      <div class="profile-view__id">
        <div class="avatar-ring">
          <yk-avatar :size="92" :img-url="info.avatar ? imgSrc(info.avatar) : undefined">
            {{ (info.nickname || '友')[0] }}
          </yk-avatar>
        </div>
        <div class="id-main">
          <p class="nick">{{ info.nickname || info.name }}</p>
          <p class="bio">{{ info.bio || '这个人很懒，什么都没留下' }}</p>
          <!-- 顺序固定：笔记/粉丝/关注/获赞（e2e 按位置断言）；后三项可点开明细 -->
          <div class="profile-view__stats">
            <div class="stat"><b>{{ info.note_count || 0 }}</b> <span>笔记</span></div>
            <div class="stat stat--click" title="看看谁关注了我" @click="openStat('follower')"><b>{{ info.follower_count || 0 }}</b> <span>粉丝</span></div>
            <div class="stat stat--click" title="看看我关注了谁" @click="openStat('following')"><b>{{ info.following_count || 0 }}</b> <span>关注</span></div>
            <div class="stat stat--praise stat--click" title="看看谁赞/收藏了我的笔记" @click="openStat('praise')"><b>{{ info.praise_total || 0 }}</b> <span>获赞</span></div>
          </div>
        </div>
        <div class="id-actions">
          <template v-if="isSelf">
            <button class="p-action p-action--plain" @click="goSettings">编辑资料</button>
            <button class="p-action p-action--gear" aria-label="设置" @click="goSettings">⚙</button>
          </template>
          <template v-else>
            <button class="p-action p-action--follow" :class="{ 'is-on': info.following }" @click="toggleFollow">
              <span aria-hidden="true">{{ info.following ? '✓ ' : '＋ ' }}</span>{{ info.following ? '已关注' : '关注' }}
            </button>
            <button class="p-action p-action--plain" @click="goDm">发私信</button>
          </template>
        </div>
      </div>
    </div>

    <!-- 页签：笔记/收藏/赞过/私密（私密仅自己可见） -->
    <div class="profile-view__tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: tab === t.key }"
        @click="switchTab(t.key)"
      >{{ t.label }}</button>
    </div>

    <!-- 合集横条（2026-12-15 张总验收：参考小红书/抖音，笔记上方小长方形合集卡，点击筛选该合集笔记） -->
    <div class="profile-view__subsets" v-if="tab === 'notes' && subsets.length">
      <div class="subset-chip" v-for="(s, idx) in subsets" :key="s.id"
        :class="{ 'subset-chip--on': activeSubset === s.id }" @click="toggleSubset(s.id)">
        <div class="subset-chip__cover" :style="subsetCoverStyle(s, idx)">
          <img v-if="s.covers && s.covers[0]" :src="imgSrc(s.covers[0])" alt="" />
        </div>
        <div class="subset-chip__meta">
          <p class="subset-chip__name">{{ s.name }}</p>
          <p class="subset-chip__count">{{ s.value }} 篇笔记</p>
        </div>
      </div>
    </div>
    <p class="profile-view__subset-tip" v-if="tab === 'notes' && activeSubset">
      正在看「{{ subsets.find((s) => s.id === activeSubset)?.name }}」合集，再点一次合集卡返回全部笔记
    </p>

    <!-- 笔记卡网格 -->
    <div class="profile-view__grid" v-if="list.length">
      <div class="p-card" v-for="(n, idx) in list" :key="n.id" @click="goNote(n.id)">
        <div class="p-card__cover" :style="coverStyle(n, idx)">
          <img v-if="n.cover" :src="imgSrc(n.cover)" alt="" />
          <span v-if="n.top" class="p-card__top">📌 置顶</span>
          <button
            v-if="isSelf && tab === 'notes'"
            class="p-card__pin"
            @click.stop="toggleTop(n)"
          >{{ n.top ? '取消置顶' : '置顶' }}</button>
        </div>
        <p class="p-card__title">{{ n.title }}</p>
        <div class="p-card__foot">
          <span class="time">{{ momentRel(n.moment) }}</span>
          <span class="praise">
            <PraiseHeart :praised="!!n.praised" :count="n.praise_count || 0" @toggle="togglePraise(n)" />
          </span>
        </div>
      </div>
    </div>

    <div class="empty" v-else>
      <yk-empty :description="emptyText" type="secondary"></yk-empty>
    </div>

    <!-- 统计明细弹窗：粉丝 / 关注 / 获赞与收藏 -->
    <yk-modal v-model="statShow" :title="statTitle">
      <div class="stat-list" v-show="statList.length">
        <!-- 粉丝/关注：用户行，点人跳对方主页 -->
        <template v-if="statType !== 'praise'">
          <div class="stat-person" v-for="u in statList" :key="u.id" @click="goUser(u.id)">
            <yk-avatar :size="36" :img-url="u.avatar ? imgSrc(u.avatar) : undefined">
              {{ (u.nickname || u.name || '友')[0] }}
            </yk-avatar>
            <div class="stat-person__main">
              <p class="stat-person__nick">{{ u.nickname || u.name }}</p>
              <p class="stat-person__bio">{{ u.bio || '这个人很懒，什么都没留下' }}</p>
            </div>
            <span class="stat-person__time">{{ momentRel(u.moment) }}</span>
          </div>
        </template>
        <!-- 获赞明细：谁、赞/收藏了哪篇，点行跳笔记 -->
        <template v-else>
          <div class="stat-person" v-for="r in statList" :key="r.type + r.id" @click="goNote(r.article_id)">
            <yk-avatar :size="36" :img-url="r.avatar ? imgSrc(r.avatar) : undefined">
              {{ (r.nickname || r.name || '友')[0] }}
            </yk-avatar>
            <div class="stat-person__main">
              <p class="stat-person__nick">
                {{ r.nickname || r.name }}
                <span class="stat-person__action">{{ r.type === 'fav' ? '收藏了' : '赞了' }}你的笔记</span>
              </p>
              <p class="stat-person__bio">《{{ r.title }}》</p>
            </div>
            <span class="stat-person__time">{{ momentRel(r.moment) }}</span>
          </div>
        </template>
      </div>
      <div class="stat-empty" v-show="!statList.length && !statLoading">
        <yk-empty :description="statEmptyText" type="secondary"></yk-empty>
      </div>
      <p class="stat-loading" v-show="statLoading">加载中…</p>
    </yk-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { userProfileApi, userProfileTabApi, noteTopApi, followApi, followListApi, praiseReceivedApi, praiseApi } from '../../api/community'
import PraiseHeart from '../../components/article/PraiseHeart.vue'
import { uploadFileApi, updateUserInfoApi, subsetApi } from '../../api'
import { useUserStore } from '../../store/user'
import { fileUrl } from '../../utils/env'
import { momentRel } from '../../utils/moment'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const uid = computed(() => Number(route.query.uid || userStore.id || 0))
const info = ref<any>({})
const notes = ref<any[]>([])
const tab = ref('notes')
const tabList = ref<any[]>([])
const isSelf = computed(() => Number(info.value.id) === Number(userStore.id))

const imgSrc = (url: string) => fileUrl(url)

const tabs = computed(() => isSelf.value
  ? [
      { key: 'notes', label: '笔记' },
      { key: 'fav', label: '收藏' },
      { key: 'praised', label: '赞过' },
      { key: 'private', label: '私密' },
    ]
  : [
      { key: 'notes', label: '笔记' },
      { key: 'fav', label: '收藏' },
      { key: 'praised', label: '赞过' },
    ])

const list = computed(() => {
  const arr = tab.value === 'notes' ? notes.value : tabList.value
  // 合集横条选中时：笔记网格只显示该合集内的公开笔记
  if (tab.value === 'notes' && activeSubset.value) {
    return arr.filter((n) => Number(n.subset_id) === Number(activeSubset.value))
  }
  return arr
})

// ==================== 合集横条（笔记页签上方，小红书/抖音同款） ====================
const subsets = ref<any[]>([])
const activeSubset = ref(0)

const loadSubsets = () => {
  if (!uid.value) return
  subsetApi({ classify: 0, uid: uid.value }).then((res: any) => {
    if (res && res.code === 200) subsets.value = res.data.list || []
  }).catch(() => {})
}

const toggleSubset = (id: number) => {
  activeSubset.value = activeSubset.value === id ? 0 : id
}

// 合集卡封面：无图用与笔记卡同款渐变占位
const subsetCoverStyle = (s: any, idx: number) => {
  if (s.covers && s.covers[0]) return {}
  return { background: placeholders[idx % placeholders.length] }
}

const emptyText = computed(() => {
  if (tab.value === 'notes' && activeSubset.value) return '该合集还没有公开笔记'
  return ({
    notes: '还没有公开的笔记',
    fav: '还没有收藏的笔记',
    praised: '还没有赞过的笔记',
    private: '还没有私密笔记',
  } as Record<string, string>)[tab.value]
})

// 无封面：与信息流同款渐变占位（三色轮换）
const placeholders = [
  'linear-gradient(90deg, #ffe9e2 0%, #ffc9b8 100%)',
  'linear-gradient(90deg, #dee6ff 0%, #bccbff 100%)',
  'linear-gradient(90deg, #d8f4ec 0%, #a8e6d5 100%)',
]
const coverStyle = (item: any, idx: number) => {
  if (item.cover) return {}
  return { background: placeholders[idx % placeholders.length] }
}

const getData = () => {
  if (!uid.value) return
  userProfileApi({ uid: uid.value }).then((res: any) => {
    if (res && res.code === 200) {
      // 资料在 data.user，各项计数在 data 顶层，拍平到一起给模板读
      const { user, notes: list, ...counts } = res.data
      info.value = { ...(user || {}), ...counts }
      notes.value = list || []
    } else {
      YkMessage({ message: res.message || '用户不存在', type: 'error' })
    }
  }).catch(() => {})
}

const loadTab = () => {
  // 2026-12-15 张总验收：个人主页不要分页器——一次多拉（50 条）代替翻页
  userProfileTabApi({ uid: uid.value, tab: tab.value, pageSize: 50, nowPage: 1 }).then((res: any) => {
    if (res && res.code === 200) {
      tabList.value = res.data.list || []
    } else {
      YkMessage({ message: res.message || '获取列表失败', type: 'error' })
    }
  }).catch(() => {})
}

const switchTab = (key: string) => {
  if (tab.value === key) return
  tab.value = key
  if (key !== 'notes') loadTab()
}

const toggleFollow = () => {
  followApi({ followingId: info.value.id }).then((res: any) => {
    if (res && res.code === 200) {
      info.value.following = res.data.following
      info.value.follower_count = Math.max(0, (info.value.follower_count || 0) + (res.data.following ? 1 : -1))
      YkMessage({ message: res.data.following ? '关注成功' : '已取消关注', type: 'success' })
    }
  })
}

const toggleTop = (n: any) => {
  noteTopApi({ articleId: n.id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: res.data.top ? '已置顶' : '已取消置顶', type: 'success' })
      getData()
    } else {
      YkMessage({ message: res.message || '操作失败', type: 'error' })
    }
  })
}

// 点赞/取消点赞：后端 toggle 返回最新状态与总数（与 praise 表实时对齐）
const togglePraise = (n: any) => {
  praiseApi({ articleId: n.id }).then((res: any) => {
    if (res && res.code === 200) {
      n.praised = res.data.praised
      n.praise_count = res.data.count
    }
  })
}

const goSettings = () => router.push('/settings')
const goDm = () => router.push({ path: '/messages', query: { tab: 'dm', uid: info.value.id } })
const goNote = (id: number) => router.push({ path: '/note', query: { id } })
const goFeed = () => router.push('/feed')
const goUser = (id: number) => {
  statShow.value = false
  if (Number(id) === Number(uid.value)) return
  router.push({ path: '/profile', query: { uid: id } })
}

// ==================== 主页背景自定义（仅本人） ====================
const bannerInput = ref<HTMLInputElement | null>(null)
const bannerUploading = ref(false)

const pickBanner = () => bannerInput.value?.click()

const onBannerFile = (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files && input.files[0]
  input.value = ''
  if (!file) return
  const fd = new FormData()
  fd.append('file', file)
  bannerUploading.value = true
  uploadFileApi(fd).then((res: any) => {
    if (!(res && res.code === 200)) {
      YkMessage({ message: (res && res.message) || '图片上传失败', type: 'error' })
      return null
    }
    return updateUserInfoApi({ banner: res.data.url })
  }).then((res: any) => {
    bannerUploading.value = false
    if (!res) return
    if (res.code === 200) {
      YkMessage({ message: '主页背景已更新', type: 'success' })
      getData()
    } else {
      YkMessage({ message: res.message || '背景保存失败', type: 'error' })
    }
  }).catch(() => { bannerUploading.value = false })
}

// ==================== 统计明细弹窗（粉丝/关注/获赞） ====================
type StatType = 'follower' | 'following' | 'praise'
const statShow = ref(false)
const statType = ref<StatType>('follower')
const statList = ref<any[]>([])
const statLoading = ref(false)

const statTitle = computed(() => ({
  follower: isSelf.value ? '关注我的' : 'TA 的粉丝',
  following: isSelf.value ? '我关注的' : 'TA 关注的',
  praise: '获赞与收藏明细',
} as Record<StatType, string>)[statType.value])

const statEmptyText = computed(() => ({
  follower: '还没有粉丝',
  following: '还没有关注任何人',
  praise: '还没有收到赞和收藏',
} as Record<StatType, string>)[statType.value])

const openStat = (type: StatType) => {
  statType.value = type
  statShow.value = true
  statLoading.value = true
  statList.value = []
  const finish = (list: any[]) => {
    statList.value = list
    statLoading.value = false
  }
  const fail = (res: any) => {
    finish([])
    YkMessage({ message: (res && res.message) || '获取列表失败', type: 'error' })
  }
  if (type === 'praise') {
    praiseReceivedApi({ uid: uid.value, pageSize: 50, nowPage: 1 })
      .then((res: any) => (res && res.code === 200 ? finish(res.data.list || []) : fail(res)))
      .catch(fail)
  } else {
    followListApi({ uid: uid.value, type, pageSize: 50, nowPage: 1 })
      .then((res: any) => (res && res.code === 200 ? finish(res.data.list || []) : fail(res)))
      .catch(fail)
  }
}

onMounted(() => {
  getData()
  loadSubsets()
})
watch(uid, () => {
  tab.value = 'notes'
  tabList.value = []
  activeSubset.value = 0
  subsets.value = []
  getData()
  loadSubsets()
})
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.profile-view {
  width: 100%;

  /* 顶部 banner：260 高，QQ音乐式——下半部渐变融入页面底色，与资料区连成一片 */
  &__banner {
    position: relative;
    height: 260px;
    border-radius: @radius-m @radius-m 0 0;
    overflow: hidden;
    background: linear-gradient(120deg, #dee6ff 0%, #bccbff 45%, #a8e6d5 100%);

    /* 渐变融合层：上半透图，下半过渡到页面底色（CSS 原生渐变，变量直接插值，暗色主题自适应） */
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, transparent 30%, @bg-color-m 100%);
      pointer-events: none;
    }
  }

  /* 自定义背景图：铺满 banner，中心裁切 */
  &__banner-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  /* 更换/设置背景钮：右上角白胶囊（右下会被上探的资料卡盖住），本人可见 */
  &__banner-btn {
    position: absolute;
    right: 16px;
    top: 16px;
    z-index: 2;
    height: 32px;
    padding: 0 16px;
    border: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.9);
    color: rgba(30, 32, 37, 0.64);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;

    &:hover {
      background: #fff;
      color: #1e2025;
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }

  /* 返回社区胶囊（他人主页左上角） */
  &__back {
    position: absolute;
    top: 16px;
    left: 16px;
    height: 36px;
    padding: 0 18px;
    border: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.9);
    color: rgba(30, 32, 37, 0.45);
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;

    &:hover {
      background: #fff;
    }
  }

  /* 资料区：去白卡，直接叠在 banner 渐变融合区上（QQ音乐式一体感） */
  &__card {
    position: relative;
    z-index: 1;
    margin: -128px 24px 0;
    padding: 0 32px 24px;
    background: transparent;
  }

  &__id {
    display: flex;
    align-items: flex-end;
    gap: 24px;
  }

  /* 数据组：数字上标签下，组间距 100 */
  &__stats {
    display: flex;
    gap: 100px;
    margin-top: 12px;
  }

  /* 页签行 */
  &__tabs {
    display: flex;
    gap: 50px;
    align-items: flex-end;
    height: 56px;
    padding: 0 32px;
    margin-top: 20px;
    background: @bg-color-l;
    border-radius: @radius-m;
  }

  /* 合集横条：横向滚动的小长方形合集卡（小红书/抖音同款） */
  &__subsets {
    display: flex;
    gap: 12px;
    margin-top: 16px;
    padding: 4px 2px;
    overflow-x: auto;
  }

  &__subset-tip {
    margin: 10px 4px 0;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  /* 三列瀑布流（2026-12-15 张总验收：主页也要瀑布流；columns 布局天然免疫窄窗口网格溢出）
     卡片高度不一（封面有无/标题长短）时按列自动填低处 */
  &__grid {
    columns: 3;
    column-gap: 24px;
    margin-top: 20px;

    /* 窄屏回落：2 列 → 单列 */
    @media (max-width: 1200px) { columns: 2; }
    @media (max-width: 640px) { columns: 1; }
  }
}

.avatar-ring {
  flex-shrink: 0;
  margin-top: -46px;
  border: 4px solid @bg-color-m; /* 资料区已去白卡，描边色跟页面底色走才融合 */
  border-radius: 50%;
  line-height: 0;
}

.id-main {
  flex: 1;
  min-width: 0;
  padding-top: 16px;
}

.nick {
  font-size: 24px;
  font-weight: 700;
}

.bio {
  font-size: 15px;
  color: rgba(30, 32, 37, 0.64);
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 8px;
  border-radius: @radius-s;

  b {
    font-size: 22px;
    font-weight: 700;
    color: @font-color-l;
  }

  span {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  &--praise b {
    color: @moyu-blue;
  }

  /* 可点的统计项：粉丝/关注/获赞，hover 浅蓝底 */
  &--click {
    cursor: pointer;
    transition: background 0.15s ease;

    &:hover {
      background: fade(@moyu-blue, 8%);
    }
  }
}

.id-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  padding-top: 16px;
}

.p-action {
  height: 36px;
  padding: 0 20px;
  border: none;
  border-radius: @radius-s;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  /* 蓝 8% 底蓝字（编辑资料/发私信） */
  &--plain {
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
  }

  /* 渐变蓝关注钮 */
  &--follow {
    background: linear-gradient(135deg, #4a86ff 0%, @moyu-blue 100%);
    color: #fff;
  }

  /* 已关注：退成蓝 8% 底 */
  &--follow.is-on {
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
  }

  &--gear {
    width: 36px;
    padding: 0;
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
  }
}

.tab {
  position: relative;
  height: 56px;
  padding: 0;
  border: none;
  background: none;
  font-size: 17px;
  color: rgba(30, 32, 37, 0.64);
  cursor: pointer;

  &.active {
    color: @moyu-blue;
    font-weight: 700;

    &::after {
      content: '';
      position: absolute;
      left: 50%;
      bottom: 0;
      transform: translateX(-50%);
      width: 24px;
      height: 3px;
      border-radius: 2px;
      background: @moyu-blue;
    }
  }
}

/* 2026-12-15 第十一轮②：与信息流笔记卡同款——入场渐入、hover 上浮+阴影加深、封面缓放 */
@keyframes p-card-in {
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: none; }
}

.p-card {
  /* 瀑布流关键：卡片不跨列截断；columns 布局没有行 gap，用 margin-bottom 当行距 */
  break-inside: avoid;
  position: relative;
  margin-bottom: 24px;
  padding: 12px;
  background: @bg-color-l;
  border-radius: @radius-m;
  cursor: pointer;
  transition: box-shadow 0.22s ease, transform 0.22s ease;
  animation: p-card-in 0.38s ease backwards;

  &:hover {
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.12);
    transform: translateY(-4px);
  }

  /* 2026-12-15 张总验收（第十轮图3）：与信息流笔记卡同款——悬浮时整卡罩一层透明灰；
     pointer-events:none 不挡卡片跳转/置顶钮/爱心的点击 */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: @radius-m;
    background: rgba(30, 32, 37, 0.08);
    opacity: 0;
    transition: opacity 0.18s ease;
    pointer-events: none;
  }

  &:hover::after {
    opacity: 1;
  }

  /* 封面：无图时渐变块保持 416:170 横幅；有图时按图片真实比例撑高度，卡片自然错落（瀑布流关键） */
  &__cover {
    position: relative;
    aspect-ratio: 416 / 170;
    border-radius: @radius-s;
    overflow: hidden;

    &:has(img) {
      aspect-ratio: auto;
    }

    img {
      width: 100%;
      height: auto;
      max-height: 420px; /* 超长竖图截断，避免一柱擎天 */
      object-fit: cover;
      display: block;
      transition: transform 0.45s ease; /* hover 时封面缓慢放大 */
    }
  }

  &:hover &__cover img { transform: scale(1.05); }

  /* 置顶角标：蓝底白字胶囊 */
  &__top {
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border-radius: 999px;
    background: @moyu-blue;
    color: #fff;
    font-size: 13px;
    font-weight: 700;
  }

  /* 置顶操作钮：自己视角 hover 封面上浮现 */
  &__pin {
    position: absolute;
    top: 10px;
    right: 10px;
    height: 26px;
    padding: 0 12px;
    border: none;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
    font-size: 13px;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  &:hover &__pin {
    opacity: 1;
  }

  &__title {
    font-size: 17px;
    font-weight: 700;
    margin-top: 10px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 6px;

    .time {
      font-size: 14px;
      color: rgba(30, 32, 37, 0.48);
    }

    .praise {
      font-size: 14px;
      font-weight: 700;
    }
  }
}

/* 合集小长方形卡：左封面缩略 + 右名字/篇数，选中蓝边蓝底 */
.subset-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  height: 72px;
  padding: 8px 16px 8px 8px;
  background: @bg-color-l;
  border: 2px solid transparent;
  border-radius: @radius-m;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover {
    border-color: fade(@moyu-blue, 35%);
  }

  &--on {
    border-color: @moyu-blue;
    background: fade(@moyu-blue, 6%);
  }

  &__cover {
    width: 56px;
    height: 56px;
    border-radius: @radius-s;
    overflow: hidden;
    flex-shrink: 0;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  &__meta {
    min-width: 0;
  }

  &__name {
    font-size: 16px;
    font-weight: 700;
    color: @font-color-l;
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__count {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 4px;
  }
}

.empty {
  height: 240px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ==================== 统计明细弹窗 ==================== */
.stat-list {
  max-height: 400px;
  overflow-y: auto;
}

.stat-person {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  border-radius: @radius-s;
  cursor: pointer;

  &:hover {
    background: #f7f8fa;
  }

  & + & {
    border-top: 1px solid rgba(30, 32, 37, 0.06);
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__nick {
    font-size: 16px;
    font-weight: 700;
    color: #1e2025;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__action {
    margin-left: 6px;
    font-size: 14px;
    font-weight: 400;
    color: @moyu-blue;
  }

  &__bio {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__time {
    flex-shrink: 0;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.4);
  }
}

.stat-empty {
  height: 160px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stat-loading {
  padding: 40px 0;
  text-align: center;
  font-size: 15px;
  color: rgba(30, 32, 37, 0.48);
}
</style>

<template>
  <div class="messages">
    <!-- 页签卡（Figma 04）：全部/评论/点赞/私信 + 未读徽标 + 全部已读 -->
    <div class="messages__tabs">
      <span v-for="t in tabs" :key="t.key" class="msg-tab" :class="{ active: tab === t.key }" @click="switchTab(t.key)">
        {{ t.name }}
        <em v-if="t.key === 'dm' && unread.dm > 0" class="msg-tab__badge">{{ unread.dm }}</em>
        <em v-else-if="t.key === 'comment' && unread.comment > 0" class="msg-tab__badge">{{ unread.comment }}</em>
        <em v-else-if="t.key === 'praise' && unread.praise > 0" class="msg-tab__badge">{{ unread.praise }}</em>
      </span>
      <span v-if="tab !== 'dm'" class="messages__readall" @click="readAll">✓ 全部已读</span>
    </div>

    <!-- 通知列表（全部/评论/点赞页签）：按 今天/昨天/更早 分组 -->
    <div v-if="tab !== 'dm'" class="messages__list">
      <template v-for="group in noticeGroups" :key="group.name">
        <p class="group-head">{{ group.name }}</p>
        <div v-for="n in group.list" :key="n.id" class="msg-row" @click="openNotice(n)">
          <span class="msg-row__dot" v-if="!n.is_read"></span>
          <yk-avatar :size="44" :img-url="n.actor_avatar ? imgSrc(n.actor_avatar) : undefined">
            {{ (n.actor_nickname || '友')[0] }}
          </yk-avatar>
          <div class="msg-row__main">
            <p class="msg-row__title" :class="{ unread: !n.is_read }">{{ rowTitle(n) }}</p>
            <p class="msg-row__quote" v-if="n.content">“{{ n.content }}”</p>
          </div>
          <span class="msg-row__time">{{ rowTime(n.moment, group.name) }}</span>
          <div class="msg-row__cover" v-if="n.article_id">
            <img v-if="n.article_cover" :src="imgSrc(n.article_cover)" alt="封面" />
          </div>
        </div>
      </template>

      <div class="empty" v-show="notices.length === 0 && !loading">
        <yk-empty description="还没有消息，去社区逛逛吧" type="secondary"></yk-empty>
      </div>

      <div class="pagination" v-show="noticeTotal / pageSize > 1">
        <yk-pagination :total="noticeTotal" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
      </div>
    </div>

    <!-- 私信页签（Figma 10）：左会话列表 + 右聊天窗 -->
    <div v-else class="dm-view">
      <div class="dm-view__conv">
        <p class="dm-view__conv__title">私信</p>
        <div class="conv-item" v-for="c in convs" :key="c.uid" :class="{ active: current && current.uid === c.uid }" @click="openChat(c)">
          <yk-avatar :size="40" :img-url="c.avatar ? imgSrc(c.avatar) : undefined">{{ (c.nickname || '友')[0] }}</yk-avatar>
          <div class="conv-item__main">
            <div class="conv-item__row">
              <span class="conv-item__name">{{ c.nickname }}</span>
              <span class="conv-item__time">{{ convTime(c.last.moment) }}</span>
            </div>
            <div class="conv-item__row">
              <p class="conv-item__last">{{ c.last.content }}</p>
              <span class="badge" v-show="c.unread > 0">{{ c.unread }}</span>
            </div>
          </div>
        </div>
        <div class="empty" v-show="convs.length === 0">
          <yk-empty description="还没有私信，去笔记评论区认识朋友吧" type="secondary"></yk-empty>
        </div>
      </div>

      <div class="dm-view__chat" v-if="current">
        <div class="dm-view__chat__head">{{ current.nickname }}</div>
        <div class="dm-view__chat__body" ref="chatBodyRef">
          <div
            class="bubble-row"
            v-for="m in chatList"
            :key="m.id"
            :class="{ mine: String(m.user_id) === String(userStore.id) }"
          >
            <yk-avatar v-if="String(m.user_id) !== String(userStore.id)" :size="32"
              :img-url="current.avatar ? imgSrc(current.avatar) : undefined">
              {{ (current.nickname || '友')[0] }}
            </yk-avatar>
            <div class="bubble-wrap">
              <div class="bubble">{{ m.content }}</div>
              <span class="bubble-time">{{ m.moment }}</span>
            </div>
          </div>
        </div>
        <div class="dm-view__chat__foot">
          <input v-model="inputText" class="dm-input" placeholder="输入私信内容（100字以内）" maxlength="100" @keyup.enter="send" />
          <button class="dm-send" @click="send" :disabled="!inputText.trim()">发送</button>
        </div>
      </div>
      <div class="dm-view__chat dm-view__chat--empty" v-else>
        <yk-empty description="选择一个会话开始聊天" type="secondary"></yk-empty>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import {
  dmConversationsApi, dmChatApi, dmSendApi,
  noticeListApi, noticeUnreadApi, noticeReadApi, noticeReadAllApi
} from '../../api/community'
import { useUserStore } from '../../store/user'
import { fileUrl } from '../../utils/env'
import { momentRel, pad2 } from '../../utils/moment'

const userStore = useUserStore()
const route = useRoute()
const router = useRouter()

const tabs = [
  { key: 'all', name: '全部' },
  { key: 'comment', name: '评论' },
  { key: 'praise', name: '点赞' },
  { key: 'dm', name: '私信' },
]

const tab = ref<string>(typeof route.query.tab === 'string' && tabs.some(t => t.key === route.query.tab) ? String(route.query.tab) : 'all')
const unread = ref<any>({ comment: 0, praise: 0, follow: 0, dm: 0, total: 0 })

// ==================== 通知列表 ====================

const notices = ref<any[]>([])
const noticeTotal = ref(0)
const nowPage = ref(1)
const pageSize = 20
const loading = ref(false)

const imgSrc = (url: string) => fileUrl(url)

// 页签 → 接口 tab 参数
const tabParam = computed(() => (tab.value === 'all' ? '' : tab.value))

const getUnread = () => {
  noticeUnreadApi({}).then((res: any) => {
    if (res && res.code === 200) unread.value = res.data
  }).catch(() => {})
}

const getNotices = () => {
  loading.value = true
  noticeListApi({ tab: tabParam.value, pageSize, nowPage: nowPage.value }).then((res: any) => {
    if (res && res.code === 200) {
      notices.value = res.data.list || []
      noticeTotal.value = res.data.total || 0
    }
  }).finally(() => { loading.value = false })
}

// 今天/昨天/更早 分组（保持时间倒序）
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const noticeGroups = computed(() => {
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86400000)
  const gToday = { name: '今天', list: [] as any[] }
  const gYesterday = { name: '昨天', list: [] as any[] }
  const gEarlier = { name: '更早', list: [] as any[] }
  for (const n of notices.value) {
    const d = new Date(n.moment)
    if (sameDay(d, today)) gToday.list.push(n)
    else if (sameDay(d, yesterday)) gYesterday.list.push(n)
    else gEarlier.list.push(n)
  }
  const groups = [gToday, gYesterday, gEarlier]
  return groups.filter(g => g.list.length > 0)
})

// 行标题：行为者（等 N 人）+ 动作 + 笔记名
const rowTitle = (n: any) => {
  const who = n.actor_nickname || '用户' + n.actor_id
  const people = n.cnt > 1 ? ` 等 ${n.cnt} 人` : ''
  const book = n.article_title ? ` 《${n.article_title}》` : ''
  switch (n.type) {
    case 'praise': return `${who}${people} 赞了你的笔记${book}`
    case 'collect': return `${who}${people} 收藏了你的笔记${book}`
    case 'comment': return `${who} 评论了你的笔记${book}`
    case 'reply': return `${who} 回复了你的评论`
    case 'follow': return `${who} 关注了你`
    default: return `${who} 有新动态`
  }
}

// 行内时间：今天组用相对时间，昨天组「昨天 HH:mm」，更早组相对/绝对
const rowTime = (m: string, group: string) => {
  const d = new Date(m)
  if (group === '今天') return momentRel(d)
  if (group === '昨天') return `昨天 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  return momentRel(d)
}

// 点击通知：标记已读并跳转（关注→对方主页，其余→笔记详情）
const openNotice = (n: any) => {
  if (!n.is_read) {
    n.is_read = 1
    noticeReadApi({ id: n.id }).then(() => getUnread()).catch(() => {})
  }
  if (n.type === 'follow') {
    router.push({ path: '/profile', query: { uid: n.actor_id } })
  } else if (n.article_id) {
    router.push({ path: '/note', query: { id: n.article_id } })
  }
}

const readAll = () => {
  noticeReadAllApi({ tab: tabParam.value }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已全部标为已读', type: 'success' })
      getNotices()
      getUnread()
    }
  })
}

const changePage = (e: number) => {
  nowPage.value = e
  getNotices()
}

// ==================== 私信（会话 + 聊天窗） ====================

const convs = ref<any[]>([])
const current = ref<any>(null)
const chatList = ref<any[]>([])
const inputText = ref('')
const chatBodyRef = ref<HTMLElement | null>(null)

const getConvs = () => {
  dmConversationsApi({}).then((res: any) => {
    if (res && res.code === 200) convs.value = res.data.list || []
  })
}

const openChat = (c: any) => {
  current.value = c
  dmChatApi({ uid: c.uid }).then((res: any) => {
    if (res && res.code === 200) {
      chatList.value = res.data.list || []
      c.unread = 0
      getUnread()
      scrollBottom()
    }
  })
}

// 会话行时间：今天显示时刻，其余相对时间
const convTime = (m: string) => {
  const d = new Date(m)
  return sameDay(d, new Date()) ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}` : momentRel(d)
}

const scrollBottom = () => {
  nextTick(() => {
    if (chatBodyRef.value) chatBodyRef.value.scrollTop = chatBodyRef.value.scrollHeight
  })
}

const send = () => {
  const text = inputText.value.trim()
  if (!text || !current.value) return
  dmSendApi({ toId: current.value.uid, content: text }).then((res: any) => {
    if (res && res.code === 200) {
      inputText.value = ''
      openChat(current.value) // 重拉聊天记录
      getConvs()
    } else {
      YkMessage({ message: res.message || '发送失败', type: 'error' })
    }
  })
}

// ==================== 页签切换 ====================

const switchTab = (t: string) => {
  tab.value = t
  nowPage.value = 1
  // 张总 2026-12-15 验收要求：点进评论/点赞页签即视为已读，静默标记并消徽标
  // 「全部」页签不自动清（点全部≠看完每一类）；私信要进具体会话才算已读
  if (t !== 'dm') {
    if ((t === 'comment' || t === 'praise') && unread.value[t] > 0) {
      noticeReadAllApi({ tab: t }).then(() => {
        getNotices()
        getUnread()
      }).catch(() => { getNotices() })
    } else {
      getNotices()
    }
  }
  router.replace({ query: t === 'all' ? {} : { tab: t } })
}

onMounted(() => {
  getUnread()
  getNotices()
  getConvs() // 预取会话（切到私信页签即用）
  // 支持 /messages?tab=dm&uid=N 从外部直接打开某个会话
  if (tab.value === 'dm' && route.query.uid) {
    const uid = Number(route.query.uid)
    dmConversationsApi({}).then((res: any) => {
      const found = (res?.data?.list || []).find((c: any) => Number(c.uid) === uid)
      if (found) openChat(found)
    })
  }
})
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;
@ink: #1e2025;

.messages {
  width: 100%;

  /* 页签卡：白底 r12 高 64 */
  &__tabs {
    background: #fff;
    border-radius: 12px;
    height: 64px;
    padding: 0 32px;
    display: flex;
    align-items: center;
    gap: 50px;
    margin-bottom: 16px;
  }

  &__readall {
    margin-left: auto;
    font-size: 14px;
    color: fade(@ink, 48%);
    cursor: pointer;

    &:hover { color: @moyu-blue; }
  }

  /* 通知列表卡 */
  &__list {
    background: #fff;
    border-radius: 12px;
    padding: 20px 24px;
    min-height: 480px;
  }
}

/* 页签：15px，选中蓝 Bold + 3px 下划线；徽标蓝底白字 */
.msg-tab {
  position: relative;
  height: 100%;
  display: inline-flex;
  align-items: center;
  font-size: 17px;
  color: fade(@ink, 64%);
  cursor: pointer;

  &:hover { color: @ink; }

  &.active {
    color: @moyu-blue;
    font-weight: 700;

    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3px;
      border-radius: 2px;
      background: @moyu-blue;
    }
  }

  &__badge {
    font-style: normal;
    margin-left: 6px;
    min-width: 20px;
    height: 16px;
    line-height: 16px;
    padding: 0 5px;
    border-radius: 999px;
    background: @moyu-blue;
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    text-align: center;
  }
}

/* 组头：12 Bold 墨45% */
.group-head {
  font-size: 14px;
  font-weight: 700;
  color: fade(@ink, 45%);
  margin: 4px 0 12px;

  &:not(:first-child) { margin-top: 20px; }
}

/* 通知行：72 高，未读点+头像+标题引用+时间+封面 */
.msg-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 72px;
  padding: 12px 0 12px 16px;
  cursor: pointer;
  border-bottom: 1px solid #e5e7ec;

  &:last-of-type { border-bottom: none; }
  &:hover { background: fade(@moyu-blue, 4%); }

  &__dot {
    position: absolute;
    left: 0;
    top: 50%;
    transform: translateY(-50%);
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: @moyu-blue;
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-size: 16px;
    color: @ink;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &.unread { font-weight: 700; }
  }

  &__quote {
    margin-top: 6px;
    font-size: 14px;
    color: fade(@ink, 55%);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__time {
    width: 120px;
    flex-shrink: 0;
    text-align: right;
    font-size: 13px;
    color: fade(@ink, 45%);
  }

  &__cover {
    width: 44px;
    height: 56px;
    border-radius: 6px;
    background: #e5e7ec;
    overflow: hidden;
    flex-shrink: 0;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }
}

/* ==================== 私信双栏（10 画板） ==================== */

.dm-view {
  width: 100%;
  display: grid;
  grid-template-columns: 360px 1fr;
  gap: 16px;
  min-height: 600px;

  &__conv {
    background: #fff;
    border-radius: 12px;
    padding: 24px 12px;
    max-height: 720px;
    overflow-y: auto;

    &__title {
      font-size: 18px;
      font-weight: 700;
      color: @ink;
      margin: 0 12px 16px;
    }
  }

  &__chat {
    background: #fff;
    border-radius: 12px;
    display: flex;
    flex-direction: column;

    &--empty {
      align-items: center;
      justify-content: center;
    }

    &__head {
      padding: 20px 24px 14px;
      font-size: 16px;
      font-weight: 700;
      color: @ink;
      border-bottom: 1px solid #e5e7ec;
    }

    &__body {
      flex: 1;
      padding: 18px 24px;
      overflow-y: auto;
      max-height: 500px;
    }

    &__foot {
      padding: 14px 24px;
      border-top: 1px solid #e5e7ec;
      display: flex;
      gap: 16px;
      align-items: center;
    }
  }
}

/* 会话行：选中底 #f0f2f5 r10 */
.conv-item {
  display: flex;
  gap: 12px;
  padding: 14px 12px;
  border-radius: 10px;
  cursor: pointer;

  &:hover,
  &.active {
    background: #f0f2f5;
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  &__name {
    font-size: 15px;
    font-weight: 700;
    color: @ink;
  }

  &__time {
    font-size: 12px;
    color: fade(@ink, 45%);
    flex-shrink: 0;
  }

  &__last {
    font-size: 14px;
    color: fade(@ink, 48%);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    margin-top: 5px;
  }
}

/* 未读徽标：红圆白字 */
.badge {
  min-width: 16px;
  height: 16px;
  line-height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #ff5252;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  flex-shrink: 0;
}

/* 气泡：对方 #f0f2f5 带头像；自己蓝底白字右对齐 */
.bubble-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 16px;

  &.mine {
    justify-content: flex-end;

    .bubble {
      background: @moyu-blue;
      color: #fff;
    }

    .bubble-time { text-align: right; }
  }
}

.bubble-wrap {
  display: flex;
  flex-direction: column;
  max-width: 70%;
}

.bubble {
  padding: 11px 16px;
  border-radius: 12px;
  background: #f0f2f5;
  font-size: 15px;
  color: @ink;
  word-break: break-word;
  width: fit-content;
}

.bubble-time {
  font-size: 13px;
  color: fade(@ink, 45%);
  margin-top: 4px;
}

/* 输入框：r24 #f0f2f5 高 48；发送钮 100×36 r18 蓝 */
.dm-input {
  flex: 1;
  height: 48px;
  border: none;
  outline: none;
  border-radius: 24px;
  background: #f0f2f5;
  padding: 0 24px;
  font-size: 15px;
  color: @ink;

  &::placeholder { color: fade(@ink, 48%); }
  &:focus { box-shadow: 0 0 0 2px fade(@moyu-blue, 25%); }
}

.dm-send {
  width: 100px;
  height: 36px;
  border: none;
  border-radius: 18px;
  background: @moyu-blue;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  &:hover { opacity: 0.92; }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
}

.empty {
  height: 320px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: @space-m 0;
}
</style>

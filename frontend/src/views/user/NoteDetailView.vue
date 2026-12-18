<template>
  <div class="note-page">
    <button class="back-btn" @click="router.back()">← 返回</button>

    <div class="note-cols" v-if="note">
      <!-- 内容卡（左） -->
      <div class="note-detail">
        <!-- 作者可见的状态提示 -->
        <div class="audit-banner" v-if="note.is_owner && !isFullyPublic">
          <span v-if="note.audit_status === 0">⏳ 该笔记正在等待管理员审核，审核通过前仅自己可见</span>
          <span v-else-if="note.audit_status === 2">❌ 该笔记未通过审核：{{ note.audit_reason || '未填写理由' }}（修改后重新发布即可再次提交）</span>
          <span v-else-if="note.visibility === 0">🔒 该笔记仅自己可见</span>
          <span v-else-if="note.state === 0">⏸️ 该笔记已下架</span>
        </div>

        <!-- 封面 -->
        <div class="note-cover" v-if="note.cover">
          <img :src="imgSrc(note.cover)" alt="" />
        </div>

        <!-- 作者信息条 -->
        <div class="author-bar">
          <yk-space dir="horizontal" :size="12" align="center">
            <yk-avatar :size="40" :img-url="note.avatar ? imgSrc(note.avatar) : undefined" @click="goProfile(note.author_id)">
              {{ authorName[0] }}
            </yk-avatar>
            <yk-space dir="vertical" :size="0">
              <span class="author-name" @click="goProfile(note.author_id)">{{ authorName }}</span>
              <span class="author-time">{{ note.moment }} · {{ note.views }} 次浏览</span>
            </yk-space>
          </yk-space>
          <yk-space dir="horizontal" :size="12" align="center">
            <yk-button
              v-if="!note.is_owner"
              :type="note.following ? 'secondary' : 'primary'"
              size="s"
              @click="toggleFollow"
            >{{ note.following ? '已关注' : '关注' }}</yk-button>
            <!-- 2026-12-15 张总验收：导出PDF 仅作者本人可见，别人的文章不给导出 -->
            <yk-button v-if="note.is_owner" size="s" type="outline" :disabled="exporting" @click="exportPdf">{{ exporting ? '导出中...' : '导出PDF' }}</yk-button>
            <yk-button v-if="note.is_owner" size="s" @click="router.push({ path: '/noteedit', query: { id: note.id } })">编辑</yk-button>
          </yk-space>
        </div>

        <!-- 标题与正文 -->
        <h1 class="note-title">{{ note.title }}</h1>
        <div class="note-labels" v-if="note.label && note.label.length">
          <span class="topic" v-for="lb in note.label" :key="lb" @click="backWithLabel(lb)"># {{ lb }}</span>
        </div>
        <!-- 正文是用户提交的 HTML，必须消毒后再渲染（防存储型 XSS） -->
        <div class="note-content" v-html="safeContent"></div>

        <!-- 互动条 -->
        <div class="action-bar">
          <yk-space dir="horizontal" :size="32" align="center">
            <span class="action" :class="{ on: note.praised }">
              <PraiseHeart :praised="!!note.praised" :count="note.praise_count" @toggle="togglePraise" />
            </span>
            <span class="action" :class="{ on: note.faved }" @click="toggleFav">{{ note.faved ? '⭐ 已收藏' : '☆ 收藏' }}</span>
            <span class="action">💬 {{ commentTotal }}</span>
          </yk-space>
        </div>

        <!-- 评论区 -->
        <div class="comments">
          <p class="comments__title">评论（{{ commentTotal }}）</p>
          <div class="comment-item" v-for="c in commentList" :key="c.id">
            <div class="comment-main">
              <yk-avatar v-if="c.avatar" :size="28" :img-url="imgSrc(c.avatar)"></yk-avatar>
              <yk-avatar v-else :size="28">{{ (c.user_name || '友')[0] }}</yk-avatar>
              <div class="comment-body">
                <span class="comment-user">{{ c.user_name || '用户' }}</span>
                <p class="comment-text">{{ c.content }}</p>
                <span class="comment-time">{{ c.moment }}</span>
                <yk-text type="primary" style="cursor: pointer;" @click="openReply(c)">回复</yk-text>
              </div>
            </div>
            <!-- 楼中楼 -->
            <div class="reply-item" v-for="r in c.replies" :key="r.id">
              <yk-avatar v-if="r.avatar" :size="24" :img-url="imgSrc(r.avatar)"></yk-avatar>
              <yk-avatar v-else :size="24">{{ (r.user_name || '友')[0] }}</yk-avatar>
              <div class="comment-body">
                <span class="comment-user">{{ r.user_name || '用户' }}</span>
                <p class="comment-text">{{ r.content }}</p>
                <span class="comment-time">{{ r.moment }}</span>
              </div>
            </div>
            <!-- 回复输入框（Enter 直接回复） -->
            <div class="reply-box" v-if="replyTarget && replyTarget.id === c.id">
              <yk-input v-model="replyText" :placeholder="`回复 ${c.user_name || '该评论'}：`" style="flex:1" @keydown.enter="submitReply"></yk-input>
              <yk-button size="s" type="primary" @click="submitReply">回复</yk-button>
              <yk-button size="s" type="secondary" @click="closeReply">取消</yk-button>
            </div>
          </div>
          <div class="empty" v-show="commentList.length === 0">
            <yk-empty description="还没有评论，来抢沙发" type="secondary"></yk-empty>
          </div>

          <!-- 发评论（Enter 发表，Ctrl/Shift+Enter 换行） -->
          <div class="comment-input">
            <yk-text-area v-model="commentText" placeholder="说点什么吧（100字以内）" :max-length="100" @keydown="onCommentKeydown"></yk-text-area>
            <p class="comment-input__hint">Enter 发表 · Ctrl / Shift + Enter 换行</p>
            <yk-button type="primary" @click="submitComment" :disabled="!commentText.trim()">发表评论</yk-button>
          </div>
        </div>
      </div>

      <!-- 作者卡（右，吸附） -->
      <aside class="author-card">
        <div class="author-card__head" @click="goProfile(note.author_id)">
          <yk-avatar :size="64" :img-url="note.avatar ? imgSrc(note.avatar) : undefined">
            {{ authorName[0] }}
          </yk-avatar>
          <p class="author-card__name">{{ authorName }}</p>
          <p class="author-card__bio">{{ authorInfo.bio || '这个人很懒，什么都没留下' }}</p>
        </div>
        <div class="author-card__stats">
          <div class="stat"><b>{{ authorInfo.note_count || 0 }}</b> 笔记</div>
          <div class="stat"><b>{{ authorInfo.follower_count || 0 }}</b> 粉丝</div>
        </div>
        <div class="author-card__ops" v-if="!note.is_owner">
          <button class="ac-btn ac-btn--follow" :class="{ 'is-on': note.following }" @click="toggleFollow">
            <span aria-hidden="true">{{ note.following ? '✓ ' : '＋ ' }}</span>{{ note.following ? '已关注' : '关注' }}
          </button>
          <button class="ac-btn ac-btn--dm" @click="goDm">发私信</button>
        </div>
        <div class="author-card__ops" v-else>
          <button class="ac-btn ac-btn--dm" @click="goProfile(note.author_id)">查看我的主页</button>
        </div>
      </aside>
    </div>

    <div class="empty" v-else style="height:400px;display:flex;align-items:center;justify-content:center;">
      <yk-empty description="加载中..." type="secondary"></yk-empty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { noteApi, praiseApi, favApi, followApi, commentListApi, commentPostApi, userProfileApi } from '../../api/community'
import PraiseHeart from '../../components/article/PraiseHeart.vue'
import { fileUrl } from '../../utils/env'
import { exportNotePdf } from '../../utils/exportPdf'
import { sanitizeHtml } from '../../utils/sanitize'

const route = useRoute()
const router = useRouter()

const note = ref<any>(null)
const safeContent = computed(() => sanitizeHtml(note.value?.content || ''))
const authorInfo = ref<any>({})
const commentList = ref<any[]>([])
const commentTotal = ref(0)
const commentText = ref('')
const replyTarget = ref<any>(null)
const replyText = ref('')

const noteId = Number(route.query.id)

const authorName = computed(() => (note.value?.nickname || '用户' + note.value?.author_id))
const isFullyPublic = computed(() =>
  note.value && note.value.visibility === 1 && note.value.audit_status === 1 && note.value.state === 1
)

const imgSrc = (url: string) => fileUrl(url)

const getData = () => {
  noteApi({ id: noteId }).then((res: any) => {
    if (res && res.code === 200) {
      note.value = res.data
      getAuthor(res.data.author_id)
    } else {
      YkMessage({ message: res.message || '笔记不可见', type: 'error' })
    }
  })
  getComments()
}

// 右侧作者卡：简介与笔记/粉丝数来自公开主页接口
const getAuthor = (uid: number) => {
  if (!uid) return
  userProfileApi({ uid }).then((res: any) => {
    if (res && res.code === 200) {
      const { user, ...counts } = res.data
      authorInfo.value = { ...(user || {}), ...counts }
    }
  }).catch(() => {})
}

const getComments = () => {
  commentListApi({ articleId: noteId }).then((res: any) => {
    if (res && res.code === 200) {
      commentList.value = res.data.list || []
      commentTotal.value = res.data.total || 0
    }
  })
}

const togglePraise = () => {
  praiseApi({ articleId: noteId }).then((res: any) => {
    if (res && res.code === 200) {
      note.value.praised = res.data.praised
      note.value.praise_count = res.data.count
    }
  })
}

const toggleFav = () => {
  favApi({ articleId: noteId }).then((res: any) => {
    if (res && res.code === 200) {
      note.value.faved = res.data.faved
      YkMessage({ message: res.data.faved ? '已收藏' : '已取消收藏', type: 'success' })
    }
  })
}

const toggleFollow = () => {
  followApi({ followingId: note.value.author_id }).then((res: any) => {
    if (res && res.code === 200) {
      note.value.following = res.data.following
      YkMessage({ message: res.data.following ? '关注成功' : '已取消关注', type: 'success' })
    }
  })
}

const submitComment = () => {
  const text = commentText.value.trim()
  if (!text) return
  commentPostApi({ articleId: noteId, content: text }).then((res: any) => {
    if (res && res.code === 200) {
      commentText.value = ''
      commentTotal.value = res.data.count
      getComments()
      YkMessage({ message: '评论成功', type: 'success' })
    } else {
      YkMessage({ message: res.message || '评论失败', type: 'error' })
    }
  })
}

// 张总 2026-12-15 验收要求：裸 Enter 直接发表评论；Ctrl+Enter / Shift+Enter 保持换行
const onCommentKeydown = (e: KeyboardEvent) => {
  if (e.key !== 'Enter' || e.ctrlKey || e.shiftKey || e.isComposing) return
  e.preventDefault()
  submitComment()
}

const openReply = (c: any) => {
  replyTarget.value = c
  replyText.value = ''
}

const closeReply = () => {
  replyTarget.value = null
  replyText.value = ''
}

const submitReply = () => {
  const text = replyText.value.trim()
  if (!text || !replyTarget.value) return
  commentPostApi({ articleId: noteId, parentId: replyTarget.value.id, content: text }).then((res: any) => {
    if (res && res.code === 200) {
      closeReply()
      getComments()
      YkMessage({ message: '回复成功', type: 'success' })
    } else {
      YkMessage({ message: res.message || '回复失败', type: 'error' })
    }
  })
}

const goProfile = (uid: number) => router.push({ path: '/profile', query: { uid } })
const goDm = () => router.push({ path: '/messages', query: { tab: 'dm', uid: note.value.author_id } })
const backWithLabel = (lb: string) => router.push({ path: '/feed', query: { label: lb } })

const exporting = ref(false)
const exportPdf = async () => {
  if (!note.value || exporting.value) return
  const el = document.querySelector('.note-content') as HTMLElement | null
  if (!el) return
  exporting.value = true
  try {
    await exportNotePdf(el, {
      title: note.value.title || '笔记',
      author: authorName.value,
      date: note.value.moment || '',
      labels: note.value.label,
    })
    YkMessage({ message: '已导出 PDF，可下载后自行发布到其他平台', type: 'success' })
  } catch {
    YkMessage({ message: '导出失败，请重试', type: 'error' })
  } finally {
    exporting.value = false
  }
}

onMounted(() => {
  if (!noteId) {
    YkMessage({ message: '缺少笔记id', type: 'error' })
    return
  }
  getData()
})
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.note-page {
  width: 100%;
}

/* 左上返回 */
.back-btn {
  height: 36px;
  padding: 0 18px;
  margin-bottom: 16px;
  border: none;
  border-radius: 999px;
  background: @bg-color-l;
  color: rgba(30, 32, 37, 0.64);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

/* 双栏：内容卡 + 作者卡 */
.note-cols {
  display: flex;
  gap: 24px;
  align-items: flex-start;
}

.note-detail {
  flex: 1;
  min-width: 0;
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: @space-xl;
}

/* 作者卡：吸附顶部 */
.author-card {
  width: 320px;
  flex-shrink: 0;
  position: sticky;
  top: 24px;
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: 28px 24px;
  text-align: center;

  &__head {
    cursor: pointer;
  }

  &__name {
    font-size: 18px;
    font-weight: 700;
    margin-top: 12px;
  }

  &__bio {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 6px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  &__stats {
    display: flex;
    justify-content: center;
    gap: 48px;
    margin-top: 16px;

    .stat {
      font-size: 14px;
      color: rgba(30, 32, 37, 0.48);

      b {
        font-size: 20px;
        color: @font-color-l;
        margin-right: 2px;
      }
    }
  }

  &__ops {
    display: flex;
    gap: 10px;
    justify-content: center;
    margin-top: 20px;
  }
}

.ac-btn {
  height: 36px;
  padding: 0 20px;
  border: none;
  border-radius: @radius-s;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  &--follow {
    background: linear-gradient(135deg, #4a86ff 0%, @moyu-blue 100%);
    color: #fff;
  }

  &--follow.is-on {
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
  }

  &--dm {
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
  }
}

.audit-banner {
  background: #fff7e6;
  border: 1px solid #ffd591;
  color: #ad6800;
  padding: 10px 16px;
  border-radius: @radius-s;
  font-size: 15px;
  margin-bottom: @space-l;
}

/* 封面大图 */
.note-cover {
  border-radius: @radius-s;
  overflow: hidden;
  margin-bottom: @space-l;

  img {
    width: 100%;
    max-height: 420px;
    object-fit: cover;
    display: block;
  }
}

.author-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: @space-l;
}

.author-name {
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.author-time {
  font-size: 14px;
  color: @font-color-s;
}

.note-title {
  font-size: 28px;
  font-weight: 700;
  margin-bottom: @space-m;
}

/* 话题胶囊 */
.note-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: @space-l;

  .topic {
    height: 26px;
    display: inline-flex;
    align-items: center;
    padding: 0 12px;
    border-radius: 999px;
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
    font-size: 14px;
    cursor: pointer;
  }
}

.note-content {
  font-size: 17px;
  line-height: 1.9;
  min-height: 120px;
  word-break: break-word;

  :deep(img) {
    max-width: 100%;
    border-radius: @radius-s;
  }

  :deep(p) {
    margin: 0.6em 0;
  }
}

.action-bar {
  border-top: 1px solid @bg-color-m;
  margin-top: @space-xl;
  padding-top: @space-l;
}

.action {
  font-size: 17px;
  color: @font-color-s;
  cursor: pointer;

  &:hover {
    color: @font-color-l;
  }

  &.on {
    color: @moyu-blue;
    font-weight: 600;
  }
}

.comments {
  margin-top: @space-xl;

  &__title {
    font-size: 18px;
    font-weight: 600;
    margin-bottom: @space-l;
  }
}

.comment-item {
  padding: @space-m 0;
  border-bottom: 1px solid @bg-color-m;
}

.comment-main,
.reply-item {
  display: flex;
  gap: 10px;
}

.reply-item {
  margin-left: 38px;
  margin-top: @space-m;
  padding-top: @space-m;
  border-top: 1px dashed @bg-color-m;
}

.comment-body {
  flex: 1;

  .comment-user {
    font-size: 15px;
    font-weight: 600;
    color: @font-color-s;
  }

  .comment-text {
    font-size: 16px;
    margin: 4px 0;
  }

  .comment-time {
    font-size: 14px;
    color: @font-color-ss;
    margin-right: 12px;
  }
}

.reply-box {
  display: flex;
  gap: 8px;
  margin: @space-m 0 0 38px;
}

.comment-input {
  margin-top: @space-l;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-end;
}

.comment-input__hint {
  margin: 0;
  align-self: flex-start;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.4);
}
</style>

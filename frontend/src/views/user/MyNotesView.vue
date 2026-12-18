<template>
  <div class="my-notes">
    <!-- 筛选 chips + 新建钮 -->
    <div class="my-notes__bar">
      <div class="chips">
        <button
          v-for="c in chips"
          :key="c.label"
          class="chip"
          :class="{ active: audit === c.value }"
          @click="switchChip(c)"
        >{{ c.label }}</button>
      </div>
      <button class="create-btn" @click="router.push('/noteedit')">＋ 新建笔记</button>
    </div>

    <!-- 列表卡 -->
    <div class="my-notes__card">
      <div class="thead">
        <span class="col-main">笔记标题</span>
        <span class="col-status">状态</span>
        <span class="col-data">数据</span>
        <span class="col-time">发布时间</span>
        <span class="col-ops">操作</span>
      </div>

      <div class="note-row" v-for="(n, idx) in list" :key="n.id">
        <div class="col-main">
          <div class="thumb" :style="coverStyle(n, idx)" @click="goNote(n.id)">
            <img v-if="n.cover" :src="imgSrc(n.cover)" alt="" />
          </div>
          <div class="note-row__main" @click="goNote(n.id)">
            <p class="note-row__title">{{ n.title }}</p>
            <p class="note-row__intro">{{ n.introduce || '（还没有简介）' }}</p>
          </div>
        </div>
        <div class="col-status">
          <span class="status-pill" :class="statusClass(n)">{{ statusText(n) }}</span>
          <span v-if="n.visibility === 0" class="status-pill status-pill--private">私密</span>
          <p class="note-row__reason" v-if="n.audit_status === 2">原因：{{ n.audit_reason || '未填写' }}</p>
        </div>
        <div class="col-data">阅读 {{ n.views || 0 }} · 赞 {{ n.praise_count || 0 }} · 藏 {{ n.fav_count || 0 }}</div>
        <div class="col-time">{{ momentDay(n.moment) }}</div>
        <div class="col-ops">
          <button class="op op--edit" @click="router.push({ path: '/noteedit', query: { id: n.id } })">
            {{ n.audit_status === 2 ? '编辑重发' : '编辑' }}
          </button>
          <button class="op" @click="toggleVis(n)">{{ n.visibility === 1 ? '设为私密' : '设为公开' }}</button>
          <yk-popconfirm content="确定删除这篇笔记吗？" @confirm="removeNote(n.id)">
            <button class="op op--danger">删除</button>
          </yk-popconfirm>
        </div>
      </div>

      <div class="empty" v-show="list.length === 0">
        <yk-empty :description="audit === '' ? '还没有笔记，点右上角开始创作' : '该状态下还没有笔记'" type="secondary"></yk-empty>
      </div>

      <div class="pagination" v-show="total / pageSize > 1">
        <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { myNotesApi, updateNoteApi, deleteNoteApi } from '../../api/community'
import { fileUrl } from '../../utils/env'

const route = useRoute()
const router = useRouter()

const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 10
// 支持 ?audit=0/1/2 直达（草稿箱页的 chips 跳过来时带上选中态）
const initAudit = ['0', '1', '2'].includes(String(route.query.audit)) ? Number(route.query.audit) as number : ''
const audit = ref<number | ''>(initAudit)

// 设计稿五个筛选：草稿有独立「我的草稿」页，chip 点击直接跳过去
const chips: { label: string, value: number | '' }[] = [
  { label: '全部', value: '' },
  { label: '已发布', value: 1 },
  { label: '审核中', value: 0 },
  { label: '草稿', value: -1 as number | '' },
  { label: '已驳回', value: 2 },
]

const imgSrc = (url: string) => fileUrl(url)

const getData = () => {
  const params: any = { pageSize, nowPage: nowPage.value }
  if (audit.value !== '') params.audit = audit.value
  myNotesApi(params).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const switchChip = (c: { label: string, value: number | '' }) => {
  if (c.value === -1) {
    router.push('/drafts')
    return
  }
  if (audit.value === c.value) return
  audit.value = c.value
  nowPage.value = 1
  getData()
}

// 状态胶囊：已发布 / 审核中 / 已驳回
const statusText = (n: any) => (n.audit_status === 1 ? '已发布' : (n.audit_status === 2 ? '已驳回' : '审核中'))
const statusClass = (n: any) => ({
  'status-pill--pub': n.audit_status === 1,
  'status-pill--wait': n.audit_status === 0,
  'status-pill--rej': n.audit_status === 2,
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

// 2026-12-11 格式
const momentDay = (d: string) => {
  const t = new Date(d)
  if (isNaN(t.getTime())) return d || ''
  const p = (v: number) => String(v).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`
}

const toggleVis = (n: any) => {
  const next = n.visibility === 1 ? 0 : 1
  updateNoteApi({ articleId: n.id, value: { visibility: next } }).then((res: any) => {
    if (res && res.code === 200) {
      n.visibility = next
      YkMessage({ message: next === 1 ? '已设为公开（如需重新审核会自动进入待审）' : '已设为仅自己可见', type: 'success' })
    } else {
      YkMessage({ message: res.message || '操作失败', type: 'error' })
    }
  })
}

const removeNote = (id: number) => {
  deleteNoteApi({ articleId: id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '删除成功', type: 'success' })
      getData()
    } else {
      YkMessage({ message: res.message || '删除失败', type: 'error' })
    }
  })
}

const changePage = (e: number) => {
  nowPage.value = e
  getData()
}

const goNote = (id: number) => router.push({ path: '/note', query: { id } })

onMounted(getData)
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.my-notes {
  width: 100%;

  /* chips + 新建钮一行 */
  &__bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
  }

  /* 列表卡 */
  &__card {
    padding: 8px 24px 16px;
    background: @bg-color-l;
    border-radius: @radius-m;
  }
}

.chips {
  display: flex;
  gap: 12px;
}

.chip {
  height: 30px;
  padding: 0 18px;
  border: none;
  border-radius: 999px;
  background: #f0f2f5;
  color: rgba(30, 32, 37, 0.72);
  font-size: 15px;
  cursor: pointer;
  /* 2026-12-15 张总验收（第十轮图2）：chips 加鼠标悬浮特效，与数据页平台页签同款——
     轻微上浮；未选中项字变蓝、底色淡蓝 */
  transition: color 0.18s ease, background 0.18s ease, transform 0.18s ease;

  &:hover {
    transform: translateY(-2px);
  }

  &:not(.active):hover {
    color: @moyu-blue;
    background: fade(@moyu-blue, 10%);
  }

  &.active {
    background: @moyu-blue;
    color: #fff;
    font-weight: 700;
  }
}

.create-btn {
  width: 144px;
  height: 40px;
  border: none;
  border-radius: @radius-s;
  background: linear-gradient(90deg, @moyu-blue 0%, #4a7bff 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

/* 表头 */
.thead {
  display: flex;
  align-items: center;
  height: 44px;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
}

.col-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 20px;
}

.col-status {
  width: 130px;
  flex-shrink: 0;
}

.col-data {
  width: 170px;
  flex-shrink: 0;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.72);
  white-space: nowrap;
}

.col-time {
  width: 100px;
  flex-shrink: 0;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
  white-space: nowrap;
}

.col-ops {
  width: 56px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.note-row {
  display: flex;
  align-items: center;
  padding: 16px 0;
  border-top: 1px solid rgba(30, 32, 37, 0.08);

  &__main {
    flex: 1;
    min-width: 0;
    cursor: pointer;
  }

  &__title {
    font-size: 16px;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__intro {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__reason {
    font-size: 13px;
    color: rgba(250, 82, 71, 0.85);
    margin-top: 6px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 130px;
  }
}

/* 缩略图 140×92 */
.thumb {
  width: 140px;
  height: 92px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

/* 状态胶囊 */
.status-pill {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;

  &--pub {
    background: rgba(31, 180, 162, 0.12);
    color: #1fb4a2;
  }

  &--wait {
    background: rgba(245, 159, 10, 0.12);
    color: #f59f0a;
  }

  &--rej {
    background: rgba(250, 82, 71, 0.1);
    color: #fa5247;
  }

  &--private {
    margin-left: 6px;
    background: #f0f2f5;
    color: rgba(30, 32, 37, 0.64);
  }
}

/* 操作列文字钮 */
.op {
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.64);
  cursor: pointer;

  &--edit {
    color: @moyu-blue;
    font-weight: 700;
  }

  &--danger {
    color: #fa5247;
  }
}

.empty {
  height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: @space-m 0 0;
}
</style>

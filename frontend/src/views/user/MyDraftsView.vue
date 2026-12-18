<template>
  <div class="my-drafts">
    <!-- 筛选 chips（与我的笔记同组，跳过去自动选中） + 新建钮 -->
    <div class="my-drafts__bar">
      <div class="chips">
        <button
          v-for="c in chips"
          :key="c.label"
          class="chip"
          :class="{ active: c.label === '草稿' }"
          @click="goNotes(c)"
        >{{ c.label }}</button>
      </div>
      <button class="create-btn" @click="router.push('/noteedit')">＋ 新建笔记</button>
    </div>

    <!-- 列表卡 -->
    <div class="my-drafts__card">
      <div class="thead">
        <span class="col-main">笔记标题</span>
        <span class="col-status">状态</span>
        <span class="col-data">数据</span>
        <span class="col-time">发布时间</span>
        <span class="col-ops">操作</span>
      </div>

      <div class="note-row" v-for="(n, idx) in list" :key="n.id">
        <div class="col-main">
          <div class="thumb" :style="coverStyle(n, idx)" @click="goEdit(n.id)">
            <img v-if="n.cover" :src="imgSrc(n.cover)" alt="" />
          </div>
          <div class="note-row__main" @click="goEdit(n.id)">
            <p class="note-row__title">{{ n.title }}</p>
            <p class="note-row__meta">草稿 · 上次编辑于 {{ momentRel(n.moment) }}</p>
          </div>
        </div>
        <div class="col-status">
          <span class="status-pill">草稿</span>
        </div>
        <div class="col-data">—</div>
        <div class="col-time">未发布</div>
        <div class="col-ops">
          <button class="op op--edit" @click="goEdit(n.id)">继续编辑</button>
          <button class="op op--pub" @click="publish(n)">发布</button>
          <yk-popconfirm content="确定删除这篇草稿吗？" @confirm="removeNote(n.id)">
            <button class="op op--danger">删除</button>
          </yk-popconfirm>
        </div>
      </div>

      <div class="empty" v-show="list.length === 0">
        <yk-empty description="没有草稿，写笔记时点「存草稿」会出现在这里" type="secondary"></yk-empty>
      </div>

      <div class="pagination" v-show="total / pageSize > 1">
        <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { myNotesApi, updateNoteApi, deleteNoteApi } from '../../api/community'
import { fileUrl } from '../../utils/env'
import { momentRel } from '../../utils/moment'

const router = useRouter()

const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 10

const chips = [
  { label: '全部', audit: '' },
  { label: '已发布', audit: '1' },
  { label: '审核中', audit: '0' },
  { label: '草稿', audit: 'drafts' },
  { label: '已驳回', audit: '2' },
]

const imgSrc = (url: string) => fileUrl(url)

// 草稿列表：myNotes 的 filter=drafts（state=0，不进审核、不进信息流）
const getData = () => {
  myNotesApi({ pageSize, nowPage: nowPage.value, filter: 'drafts' }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

// 其他 chip 跳回「我的笔记」并带上选中态
const goNotes = (c: { label: string, audit: string }) => {
  if (c.audit === 'drafts') return
  router.push({ path: '/mynotes', query: c.audit === '' ? {} : { audit: c.audit } })
}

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

// 草稿发布：上架 + 保持原可见性（公开的会自动进入待审）
const publish = (n: any) => {
  updateNoteApi({ articleId: n.id, value: { state: 1 } }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: n.visibility === 1 ? '已发布，公开笔记需等待审核' : '已发布（仅自己可见）', type: 'success' })
      getData()
    } else {
      YkMessage({ message: res.message || '发布失败', type: 'error' })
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

const goEdit = (id: number) => router.push({ path: '/noteedit', query: { id } })

onMounted(getData)
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.my-drafts {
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
  color: rgba(30, 32, 37, 0.48);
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
  width: 64px;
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

  &__meta {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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

/* 草稿状态胶囊：灰底 */
.status-pill {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  background: #f0f2f5;
  color: rgba(30, 32, 37, 0.64);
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

  &--pub {
    color: @moyu-blue;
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

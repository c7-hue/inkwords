<template>
  <div class="subsets-view">
    <div class="subsets-head">
      <p class="subsets-title">我的合集</p>
      <button class="create-btn" @click="openCreate">＋ 新建合集</button>
    </div>

    <!-- 合集卡片网格 -->
    <div class="subsets-grid" v-if="list.length">
      <div class="subset-card" v-for="(s, idx) in list" :key="s.id" @click="openDetail(s)">
        <div class="covers">
          <div class="covers__main" :style="coverStyle(s.covers, 0, idx)">
            <img v-if="s.covers && s.covers[0]" :src="imgSrc(s.covers[0])" alt="" />
          </div>
          <div class="covers__side">
            <div class="covers__sub" :style="coverStyle(s.covers, 1, idx)">
              <img v-if="s.covers && s.covers[1]" :src="imgSrc(s.covers[1])" alt="" />
            </div>
            <div class="covers__sub" :style="coverStyle(s.covers, 2, idx)">
              <img v-if="s.covers && s.covers[2]" :src="imgSrc(s.covers[2])" alt="" />
            </div>
          </div>
        </div>
        <div class="subset-card__foot">
          <div class="subset-card__meta">
            <p class="subset-card__name">{{ s.name }}</p>
            <p class="subset-card__info">{{ s.value }} 篇笔记 · 更新于 {{ momentRel(s.latest || s.moment) }}</p>
          </div>
          <button class="op-edit" @click.stop="openEdit(s)">编辑</button>
        </div>
      </div>
    </div>
    <div class="subsets-card empty" v-else-if="loaded">
      <yk-empty description="还没有合集，点右上角「新建合集」开始归类笔记" type="secondary"></yk-empty>
    </div>

    <p class="subsets-tip">合集用于把笔记归类展示在个人主页，访客可按合集浏览</p>

    <!-- 新建合集 -->
    <yk-modal v-model="createShow" title="新建合集">
      <input class="dlg-input" v-model="createName" placeholder="合集名称（20 字以内）" maxlength="20" />
      <template #footer>
        <yk-space>
          <yk-button @click="createShow = false">取消</yk-button>
          <yk-button type="primary" @click="saveCreate">创建</yk-button>
        </yk-space>
      </template>
    </yk-modal>

    <!-- 编辑合集（改名 / 删除） -->
    <yk-modal v-model="editShow" title="编辑合集">
      <input class="dlg-input" v-model="editName" placeholder="合集名称（20 字以内）" maxlength="20" />
      <yk-popconfirm content="删除后组内笔记会回到未分类，确定删除这个合集吗？" @confirm="removeSubset">
        <button class="dlg-delete">删除此合集</button>
      </yk-popconfirm>
      <template #footer>
        <yk-space>
          <yk-button @click="editShow = false">取消</yk-button>
          <yk-button type="primary" @click="saveEdit">保存</yk-button>
        </yk-space>
      </template>
    </yk-modal>

    <!-- 合集详情：点卡片打开，列出组内笔记，点笔记跳详情页 -->
    <yk-modal v-model="detailShow" :title="detailSubset ? detailSubset.name : '合集'" size="m" :show-footer="false">
      <div class="detail-list" v-if="detailNotes.length">
        <div class="detail-item" v-for="n in detailNotes" :key="n.id" @click="goNote(n.id)">
          <div class="detail-item__cover" :style="n.cover ? {} : { background: placeholders[n.id % placeholders.length] }">
            <img v-if="n.cover" :src="imgSrc(n.cover)" alt="" />
          </div>
          <div class="detail-item__meta">
            <p class="detail-item__title">{{ n.title }}</p>
            <p class="detail-item__info">
              <span class="detail-item__state" :class="stateClass(n)">{{ stateText(n) }}</span>
              {{ momentRel(n.moment) }} · {{ n.praise }} 赞 · {{ n.comment }} 评论
            </p>
          </div>
        </div>
      </div>
      <yk-empty v-else-if="detailLoaded" description="合集里还没有笔记，发布笔记时选择这个合集即可归类" type="secondary"></yk-empty>
      <div class="detail-loading" v-else>加载中…</div>
    </yk-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { subsetApi, addSubsetApi, updateSubsetApi, deleteSubsetApi, articleApi } from '../api'
import { fileUrl } from '../utils/env'
import { momentRel } from '../utils/moment'

const router = useRouter()

// 笔记合集（classify=0）
const list = ref<any[]>([])
const loaded = ref(false)

const imgSrc = (url: string) => fileUrl(url)

// 无封面时的渐变占位（与笔记卡同款三色轮换）
const placeholders = [
  'linear-gradient(90deg, #dee6ff 0%, #bccbff 100%)',
  'linear-gradient(90deg, #ffe9e2 0%, #ffc9b8 100%)',
  'linear-gradient(90deg, #d8f4ec 0%, #a8e6d5 100%)',
]
const coverStyle = (covers: string[] | undefined, pos: number, seed: number) => {
  if (covers && covers[pos]) return {}
  return { background: placeholders[(seed + pos) % placeholders.length] }
}

const getData = () => {
  subsetApi({ classify: 0 }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      loaded.value = true
    }
  })
}

// ==================== 新建 ====================
const createShow = ref(false)
const createName = ref('')

const openCreate = () => {
  createName.value = ''
  createShow.value = true
}

const saveCreate = () => {
  const name = createName.value.trim()
  if (!name) {
    YkMessage({ message: '请输入合集名称', type: 'warning' })
    return
  }
  addSubsetApi({ value: { classify: 0, subset_name: name } }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已创建合集', type: 'success' })
      createShow.value = false
      getData()
    } else {
      YkMessage({ message: res.message || '创建失败', type: 'error' })
    }
  })
}

// ==================== 编辑 / 删除 ====================
const editShow = ref(false)
const editName = ref('')
const editing = ref<any>(null)

const openEdit = (s: any) => {
  editing.value = s
  editName.value = s.name
  editShow.value = true
}

const saveEdit = () => {
  const name = editName.value.trim()
  if (!name) {
    YkMessage({ message: '请输入合集名称', type: 'warning' })
    return
  }
  updateSubsetApi({ subsetId: editing.value.id, subsetName: name }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已保存', type: 'success' })
      editShow.value = false
      getData()
    } else {
      YkMessage({ message: res.message || '保存失败', type: 'error' })
    }
  })
}

const removeSubset = () => {
  deleteSubsetApi({ subsetId: editing.value.id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已删除', type: 'success' })
      editShow.value = false
      getData()
    } else {
      YkMessage({ message: res.message || '删除失败', type: 'error' })
    }
  })
}

// ==================== 合集详情（点卡片看组内笔记） ====================
const detailShow = ref(false)
const detailSubset = ref<any>(null)
const detailNotes = ref<any[]>([])
const detailLoaded = ref(false)

const openDetail = (s: any) => {
  detailSubset.value = s
  detailNotes.value = []
  detailLoaded.value = false
  detailShow.value = true
  articleApi({ subsetId: s.id, classify: 0, state: -1, pageSize: 50, nowPage: 1 }).then((res: any) => {
    if (res && res.code === 200) {
      detailNotes.value = res.data.result || []
    }
    detailLoaded.value = true
  })
}

const goNote = (id: number) => {
  detailShow.value = false
  router.push({ path: '/note', query: { id } })
}

// 笔记状态文案/颜色（与我的笔记页口径一致）
const stateText = (n: any) => {
  if (n.state === 0) return '草稿'
  if (n.visibility === 0) return '私密'
  if (n.audit_status === 0) return '待审核'
  if (n.audit_status === 2) return '已驳回'
  return '已发布'
}
const stateClass = (n: any) => {
  if (n.state === 0) return 'is-draft'
  if (n.visibility === 0) return 'is-private'
  if (n.audit_status === 0) return 'is-pending'
  if (n.audit_status === 2) return 'is-rejected'
  return 'is-published'
}

onMounted(getData)
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.subsets-view {
  width: 100%;
}

.subsets-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.subsets-title {
  font-size: 20px;
  font-weight: 700;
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

/* 卡片网格（设计稿 3 列 376x260） */
.subsets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 24px;
}

.subset-card {
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: 12px;
  cursor: pointer;
  transition: box-shadow 0.2s ease;

  &:hover {
    box-shadow: 0 4px 16px rgba(30, 32, 37, 0.08);
  }

  &__foot {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 14px;
  }

  &__name {
    font-size: 17px;
    font-weight: 700;
  }

  &__info {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 8px;
  }
}

/* 封面拼图：主图 + 右侧两张副图 */
.covers {
  display: flex;
  gap: 8px;
  height: 170px;

  &__main {
    flex: 1;
    min-width: 0;
    border-radius: 8px;
    overflow: hidden;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }

  &__side {
    width: 104px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__sub {
    flex: 1;
    border-radius: 6px;
    overflow: hidden;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }
}

.op-edit {
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
  font-weight: 700;
  color: @moyu-blue;
  cursor: pointer;
}

.subsets-card {
  background: @bg-color-l;
  border-radius: @radius-m;
}

.empty {
  height: 320px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.subsets-tip {
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
  margin-top: 24px;
}

/* 弹窗输入框 */
.dlg-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border: 1px solid rgba(30, 32, 37, 0.12);
  border-radius: @radius-s;
  font-size: 16px;
  outline: none;
  box-sizing: border-box;
  background: @bg-color-l;
  color: @font-color-l;

  &:focus {
    border-color: @moyu-blue;
  }
}

.dlg-delete {
  display: block;
  margin-top: 14px;
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
  color: #fa5247;
  cursor: pointer;
}

/* 合集详情弹窗：笔记行列表 */
.detail-list {
  max-height: 420px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px;
  border-radius: @radius-s;
  cursor: pointer;

  &:hover {
    background: rgba(30, 32, 37, 0.04);
  }

  &__cover {
    width: 72px;
    height: 54px;
    flex-shrink: 0;
    border-radius: 6px;
    overflow: hidden;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }

  &__meta {
    min-width: 0;
  }

  &__title {
    font-size: 16px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__info {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 6px;
  }

  &__state {
    display: inline-block;
    padding: 1px 8px;
    margin-right: 6px;
    border-radius: 999px;
    font-size: 13px;

    &.is-published { background: #e8f4ff; color: @moyu-blue; }
    &.is-pending { background: #fff3e0; color: #ed7b2f; }
    &.is-draft { background: rgba(30, 32, 37, 0.06); color: rgba(30, 32, 37, 0.56); }
    &.is-private { background: #f3e8ff; color: #7b3aed; }
    &.is-rejected { background: #ffece8; color: #fa5247; }
  }
}

.detail-loading {
  padding: 40px 0;
  text-align: center;
  font-size: 15px;
  color: rgba(30, 32, 37, 0.48);
}
</style>
